import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import {
  scriptStateLabels,
  scriptStateTones,
} from "../../features/studio-actions/merchantScriptDraft";
import {
  AVATAR_SESSION_LIMIT_MINUTES,
  SPOKEN_WARNING_MINUTES,
  estimateSpokenMinutes,
  joinParts,
  partLabel,
  splitParts,
} from "../../features/studio-actions/scriptParts";
import type { MerchantPreparation, ScriptGeneration } from "../../types";
import { StatusPill } from "../common";
import {
  readScriptDraft,
  writeScriptDraft,
  removeScriptDraft,
} from "../../features/studio-actions/scriptDraftStorage";

interface Fact {
  name: string;
  price_vnd: number;
  claims: string[];
}
const money = new Intl.NumberFormat("vi-VN");

// The Runtime leaves "<Phần này chưa soạn được: …>" where a part could not be written.
const isPlaceholder = (text: string) => /^\s*<Phần này chưa soạn được/.test(text);

const swap = (items: string[], a: number, b: number) => {
  const next = [...items];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

// Where the shop owner reads, edits and approves what KOL AI will say, part by part and in order.
export function MerchantScriptReview({
  tenantID,
  sessionID,
  preparation,
  runtimeActive,
  canOperate,
  busy,
  onCreate,
  onGenerate,
  onCancelGenerate,
  onResume,
  onSaveDrafts,
  onSubmit,
  onApprove,
  onBind,
}: {
  tenantID: string;
  sessionID: string;
  preparation: MerchantPreparation | null;
  runtimeActive: boolean;
  canOperate: boolean;
  busy: boolean;
  onCreate: () => Promise<void>;
  onGenerate: (
    hasPreparation: boolean,
    onProgress: (generation: ScriptGeneration) => void,
  ) => Promise<boolean>;
  onCancelGenerate: () => Promise<void>;
  onResume: (onProgress: (generation: ScriptGeneration) => void) => Promise<void>;
  onSaveDrafts: (
    drafts: Array<{ product_id: string; display_text: string; spoken_text?: string }>,
  ) => Promise<boolean>;
  onSubmit: (productIDs: string[]) => Promise<void>;
  onApprove: (productIDs: string[], versionIDs: Record<string, string>) => Promise<void>;
  onBind: () => Promise<void>;
}) {
  const [parts, setParts] = useState<Record<string, string[]>>({});
  const [facts, setFacts] = useState<Record<string, Fact>>({});
  const [progress, setProgress] = useState<ScriptGeneration | null>(null);
  // Bumped to re-read the parts from the preparation after a successful generation.
  const [syncTick, setSyncTick] = useState(0);
  // Parts the person already typed in are never overwritten by a refresh or a late answer.
  const touched = useRef(new Set<string>());
  // Text the person had before "AI soạn lại" restarted the script: if the AI fails, it comes back.
  const backup = useRef<Record<string, string[]> | null>(null);
  const scope = `${tenantID}:${sessionID}:${preparation?.id || ""}`;
  const productKey = preparation ? preparation.product_ids.join(",") : "";

  useEffect(() => {
    touched.current = new Set<string>();
    setParts({});
    setProgress(null);
    // Product facts belong to the products, not to one preparation: they stay across a restart.
  }, [scope]);

  // The backup belongs to the session, not to one preparation: restarting the script replaces the
  // preparation but must not lose the text the person had.
  useEffect(() => {
    backup.current = null;
  }, [tenantID, sessionID]);

  // After a reload, pick up a generation that is still running (progress and stop come back).
  useEffect(() => {
    if (!runtimeActive) return;
    void onResume(setProgress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantID, sessionID, runtimeActive]);

  useEffect(() => {
    if (!productKey) return;
    let live = true;
    const ids = productKey.split(",");
    void (async () => {
      const loaded: Record<string, Fact> = {};
      await Promise.all(
        ids.map(async (id) => {
          try {
            const product = await api.getProduct(tenantID, id);
            loaded[id] = {
              name: product.name,
              price_vnd: product.price_vnd,
              claims: (product.claims || [])
                .filter((claim) => claim.status === "approved")
                .map((claim) => claim.claim_text),
            };
          } catch {
            // keep going: the boxes still work, they just show a generic name
          }
        }),
      );
      if (live) setFacts(loaded);
    })();
    return () => {
      live = false;
    };
  }, [tenantID, productKey]);

  useEffect(() => {
    if (!preparation) return;
    setParts((current) => {
      const next: Record<string, string[]> = {};
      for (const id of preparation.product_ids) {
        const saved = preparation.items[id]?.current_version?.display_text || "";
        const draft =
          preparation.items[id]?.state !== "APPROVED" ? readScriptDraft(scope, id, saved) : null;
        const kept = backup.current?.[id];
        if (touched.current.has(id) && current[id] !== undefined) next[id] = current[id];
        else if (draft) {
          next[id] = draft;
          touched.current.add(id);
        } else if (kept?.length && splitParts(saved).length === 0) {
          next[id] = kept;
          touched.current.add(id);
        } else next[id] = splitParts(saved);
      }
      return next;
    });
  }, [preparation, scope, syncTick]);

  // The Runtime only writes parts for products that have no text yet. To replace existing text the
  // preparation is started over, so the new script is written for every product.
  const hasText = Object.values(parts).some((list) => joinParts(list) !== "");
  const generate = async () => {
    setProgress(null);
    touched.current = new Set<string>();
    backup.current = hasText ? parts : null;
    if (await onGenerate(Boolean(preparation) && !hasText, setProgress)) {
      // It worked: the new script replaces what was kept as a backup, also on screen.
      backup.current = null;
      touched.current = new Set<string>();
      setSyncTick((tick) => tick + 1);
    }
  };
  const generating = busy && progress?.status === "running";
  const progressLine = progress
    ? `Đang soạn kịch bản: ${progress.done ?? 0}/${progress.total ?? 0} sản phẩm xong…`
    : "Đang soạn kịch bản…";

  if (!preparation) {
    return (
      <section
        className="studio-content-summary merchant-script"
        aria-label="Soạn kịch bản cho KOL AI"
      >
        <strong>Kịch bản cho KOL AI</strong>
        <p>
          KOL AI nói theo kịch bản bạn đã duyệt. Khi trả lời bình luận, KOL AI chỉ dùng các câu
          thông tin sản phẩm bạn đã duyệt.
        </p>
        {runtimeActive ? (
          <>
            <p className="merchant-script-next" role="status">
              <b>Bước tiếp theo:</b> bấm “AI soạn kịch bản”. AI sẽ viết sẵn cả buổi live theo từng
              phần: mở đầu, giới thiệu từng sản phẩm, chuyển tiếp và lời kết. Bạn đọc lại, sửa theo
              ý mình rồi duyệt.
            </p>
            {busy && <p role="status">{progressLine}</p>}
            {generating && (
              <button
                type="button"
                className="studio-secondary-button"
                onClick={() => void onCancelGenerate()}
              >
                Dừng soạn
              </button>
            )}
            <div className="studio-step-footer">
              <button
                type="button"
                className="studio-primary-button"
                onClick={() => void generate()}
                disabled={!canOperate || busy}
              >
                AI soạn kịch bản
              </button>
              <button
                type="button"
                className="studio-secondary-button"
                onClick={() => void onCreate()}
                disabled={!canOperate || busy}
              >
                Tôi tự viết kịch bản
              </button>
            </div>
          </>
        ) : (
          <p className="merchant-script-next" role="status">
            <b>Bước tiếp theo:</b> chọn sản phẩm của phiên, rồi bấm “Bắt đầu chuẩn bị” ở cuối trang.
            Sau đó bạn sẽ soạn kịch bản ngay tại khung này.
          </p>
        )}
      </section>
    );
  }

  const productIDs = preparation.product_ids;
  const reviewable = productIDs.filter((id) => preparation.items[id]?.state === "REVIEWABLE");
  const approved = productIDs.filter((id) => preparation.items[id]?.state === "APPROVED");
  const versionIDs = Object.fromEntries(
    reviewable.map((id) => [id, preparation.items[id]?.current_version_id || ""]),
  );
  const textOf = (id: string) => joinParts(parts[id] || []);
  const draftBody = () =>
    productIDs.map((product_id) => ({
      product_id,
      // No spoken_text: the Runtime derives how it is read aloud (prices in words, sizes, units).
      display_text: textOf(product_id),
    }));
  const allApproved = approved.length === productIDs.length;
  const spokenMinutes = estimateSpokenMinutes(productIDs.map((id) => textOf(id)));
  const savedText = (id: string) =>
    joinParts(splitParts(preparation.items[id]?.current_version?.display_text || ""));
  // Text the owner changed that is not saved yet: approving now would approve something else.
  const dirty = productIDs.some(
    (id) => preparation.items[id]?.state !== "APPROVED" && textOf(id) !== savedText(id),
  );
  const empty = productIDs.filter((id) => !textOf(id));
  const openIDs = productIDs.filter((id) => preparation.items[id]?.state !== "APPROVED");
  const nextStep = allApproved
    ? "Kịch bản đã duyệt. Bấm “Dùng cho phiên phát” để KOL AI nói theo kịch bản này."
    : empty.length > 0
      ? "Có sản phẩm chưa có lời. Bấm “AI soạn kịch bản” hoặc tự viết vào ô bên dưới."
      : dirty
        ? "Bạn vừa sửa. Bấm “Kiểm tra” để lưu và kiểm tra lại."
        : reviewable.length === productIDs.length
          ? "Đã qua kiểm tra. Đọc lại một lượt rồi bấm “Duyệt”."
          : "Đọc từng phần bên dưới, sửa nếu muốn, rồi bấm “Kiểm tra”.";
  const check = async () => {
    // A failed save must not be followed by a check of the older saved text.
    const saved = await onSaveDrafts(draftBody().filter((d) => openIDs.includes(d.product_id)));
    if (saved) openIDs.forEach((id) => removeScriptDraft(scope, id));
    if (saved) await onSubmit(openIDs);
  };
  const edit = (id: string, change: (current: string[]) => string[]) => {
    touched.current.add(id);
    setParts((current) => {
      const changed = change(current[id]?.length ? current[id] : [""]);
      writeScriptDraft(
        scope,
        id,
        preparation.items[id]?.current_version?.display_text || "",
        changed,
      );
      return { ...current, [id]: changed };
    });
  };

  return (
    <section
      className="studio-content-summary merchant-script"
      aria-label="Soạn kịch bản cho KOL AI"
    >
      <strong>Kịch bản cho KOL AI</strong>
      <p className="merchant-script-next" role="status">
        <b>Bước tiếp theo:</b> {nextStep}
      </p>
      {spokenMinutes > 0 ? (
        <p
          className="merchant-script-length"
          role={spokenMinutes >= SPOKEN_WARNING_MINUTES ? "alert" : "status"}
        >
          Ước tính KOL AI nói khoảng <b>{spokenMinutes} phút</b>.
          {spokenMinutes >= SPOKEN_WARNING_MINUTES
            ? ` KOL AI chỉ phát được tối đa khoảng ${AVATAR_SESSION_LIMIT_MINUTES} phút kể từ lúc bấm “Bắt đầu chuẩn bị”, nên kịch bản này có thể bị ngắt giữa chừng. Hãy rút bớt sản phẩm hoặc câu chữ, và duyệt xong kịch bản rồi mới bấm bắt đầu chuẩn bị.`
            : ""}
        </p>
      ) : null}
      <ol className="merchant-script-steps">
        <li>
          Kịch bản gồm nhiều phần, KOL AI nói lần lượt từ trên xuống: mở đầu, từng sản phẩm, lời
          kết. Bạn sửa, thêm, xóa hoặc đổi thứ tự các phần.
        </li>
        <li>
          Bấm <b>Kiểm tra</b>: hệ thống lưu lại và kiểm tra độ dài, lặp từ, câu mâu thuẫn, cũng như
          giá, giảm giá và thông tin so với dữ liệu sản phẩm đã duyệt. Kiểm tra tự động có thể sót,
          nên bạn vẫn cần đọc lại và chốt. Tên từng phần (mở đầu, giới thiệu, lời kết…) chỉ là gợi ý
          theo vị trí.
        </li>
        <li>
          Bấm <b>Duyệt</b> khi đồng ý, rồi <b>Dùng cho phiên phát</b>.
        </li>
      </ol>
      {approved.length === 0 && (
        <div className="studio-step-footer">
          <button
            type="button"
            className="studio-secondary-button"
            onClick={() => {
              if (
                productIDs.every((id) => !textOf(id)) ||
                window.confirm(
                  "AI sẽ viết lại toàn bộ kịch bản và thay các phần đang có, kể cả phần bạn đã sửa. Nếu AI không soạn được, lời hiện tại vẫn được giữ trên màn hình để bạn lưu lại. Tiếp tục?",
                )
              )
                void generate();
            }}
            disabled={!canOperate || busy}
          >
            AI soạn kịch bản
          </button>
          {generating && (
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => void onCancelGenerate()}
            >
              Dừng soạn
            </button>
          )}
        </div>
      )}
      {generating && <p role="status">{progressLine}</p>}
      {productIDs.map((productID, productIndex) => {
        const item = preparation.items[productID];
        const state = item?.state || "EMPTY";
        const fact = facts[productID];
        const violations = item?.gate?.violations || [];
        const list = parts[productID]?.length ? parts[productID] : [""];
        const locked = !canOperate || busy || state === "APPROVED";
        return (
          <div className="merchant-script-item" key={productID}>
            <div className="merchant-script-head">
              <strong>
                {productIndex + 1}. {fact ? fact.name : "Sản phẩm"}
              </strong>
              <StatusPill label={scriptStateLabels[state]} tone={scriptStateTones[state]} />
            </div>
            {fact && (
              <small className="merchant-script-facts">
                Giá {money.format(fact.price_vnd)} đ
                {fact.claims.length > 0
                  ? ` · Thông tin đã duyệt: ${fact.claims.join(" · ")}`
                  : " · Chưa có thông tin nào được duyệt"}
              </small>
            )}
            {list.map((text, partIndex) => (
              <div className="merchant-script-part" key={partIndex}>
                <label className="studio-script-field">
                  <span>
                    <strong>
                      {partLabel(productIndex, productIDs.length, partIndex, list.length)}
                    </strong>
                  </span>
                  <textarea
                    value={text}
                    rows={3}
                    onChange={(event) =>
                      edit(productID, (current) => {
                        const next = [...current];
                        next[partIndex] = event.target.value;
                        return next;
                      })
                    }
                    aria-invalid={state === "GATE_FAILED" || undefined}
                    aria-describedby={
                      state === "GATE_FAILED" && violations.length > 0
                        ? `violations-${productID}`
                        : undefined
                    }
                    disabled={locked}
                  />
                </label>
                {isPlaceholder(text) && (
                  <small className="session-products-empty" role="alert">
                    AI chưa soạn được phần này. Hãy xóa nội dung trong dấu &lt; &gt; và tự viết lời
                    cho phần này, hoặc bấm “AI soạn kịch bản” để thử lại.
                  </small>
                )}
                {!locked && (
                  <span className="merchant-script-part-actions">
                    <button
                      type="button"
                      disabled={partIndex === 0}
                      aria-label="Đưa phần này lên trên"
                      onClick={() =>
                        edit(productID, (current) => swap(current, partIndex, partIndex - 1))
                      }
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={partIndex === list.length - 1}
                      aria-label="Đưa phần này xuống dưới"
                      onClick={() =>
                        edit(productID, (current) => swap(current, partIndex, partIndex + 1))
                      }
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={list.length === 1 && !text}
                      onClick={() =>
                        edit(productID, (current) =>
                          current.filter((_, index) => index !== partIndex),
                        )
                      }
                    >
                      Xóa phần
                    </button>
                  </span>
                )}
              </div>
            ))}
            {!locked && (
              <button
                type="button"
                className="studio-secondary-button"
                onClick={() => edit(productID, (current) => [...current, ""])}
              >
                Thêm phần
              </button>
            )}
            {state === "GATE_FAILED" && violations.length > 0 && (
              <ul
                className="merchant-script-violations"
                role="alert"
                id={`violations-${productID}`}
              >
                {violations.map((violation, index) => (
                  <li key={index}>{violation.message}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <div className="studio-step-footer">
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => void onSaveDrafts(draftBody())}
          disabled={!canOperate || busy || allApproved || empty.length > 0}
        >
          Lưu bản nháp
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => void check()}
          disabled={!canOperate || busy || allApproved || empty.length > 0}
        >
          Kiểm tra
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => void onApprove(reviewable, versionIDs)}
          disabled={!canOperate || busy || reviewable.length !== productIDs.length || dirty}
        >
          Duyệt
        </button>
        <button
          type="button"
          className="studio-primary-button"
          onClick={() => void onBind()}
          disabled={!canOperate || busy || !allApproved}
        >
          Dùng cho phiên phát
        </button>
      </div>
      {/* Once anything is approved it may already be bound to the runtime; starting over would leave
          that binding in place, so restart is only offered while nothing is approved. */}
      {approved.length === 0 && (
        <button
          type="button"
          className="studio-secondary-button merchant-script-restart"
          onClick={() => {
            if (window.confirm("Làm lại từ đầu? Kịch bản đang soạn sẽ bị bỏ.")) void onCreate();
          }}
          disabled={!canOperate || busy}
        >
          Làm lại từ đầu
        </button>
      )}
      <details className="merchant-script-tech">
        <summary>Chi tiết kỹ thuật</summary>
        <small>
          {preparation.merchant_scope.fact_source} · phiên dữ kiện{" "}
          {preparation.merchant_scope.product_facts_version}
        </small>
      </details>
    </section>
  );
}
