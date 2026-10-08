import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import {
  scriptStateLabels,
  scriptStateTones,
  starterDraft,
} from "../../features/studio-actions/merchantScriptDraft";
import type { MerchantPreparation } from "../../types";
import { StatusPill } from "../common";

interface Fact {
  name: string;
  price_vnd: number;
  claims: string[];
}
const money = new Intl.NumberFormat("vi-VN");

// Where the shop owner writes, checks and approves what KOL AI will say about each product.
export function MerchantScriptReview({
  tenantID,
  preparation,
  canOperate,
  busy,
  onCreate,
  onSaveDrafts,
  onSubmit,
  onApprove,
  onBind,
}: {
  tenantID: string;
  preparation: MerchantPreparation | null;
  canOperate: boolean;
  busy: boolean;
  onCreate: () => Promise<void>;
  onSaveDrafts: (
    drafts: Array<{ product_id: string; display_text: string; spoken_text?: string }>,
  ) => Promise<boolean>;
  onSubmit: (productIDs: string[]) => Promise<void>;
  onApprove: (productIDs: string[], versionIDs: Record<string, string>) => Promise<void>;
  onBind: () => Promise<void>;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [facts, setFacts] = useState<Record<string, Fact>>({});
  // Boxes the person already typed in are never overwritten by a refresh or a late answer.
  const touched = useRef(new Set<string>());
  const productKey = (preparation?.product_ids || []).join(",");
  const scope = `${tenantID}:${preparation?.id || ""}`;

  // A different preparation or workspace starts with clean boxes, never another one's text.
  useEffect(() => {
    touched.current = new Set();
    setDrafts({});
  }, [scope]);

  // Product names and approved claims, so the screen shows names (not ids) and can offer a first draft.
  useEffect(() => {
    let live = true;
    const ids = productKey ? productKey.split(",") : [];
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
            // keep going: the box still works, it just shows a generic name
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
    setDrafts((current) => {
      const next: Record<string, string> = {};
      for (const id of preparation.product_ids) {
        const item = preparation.items[id];
        const saved = item?.current_version?.display_text || "";
        if (touched.current.has(id) && current[id] !== undefined) next[id] = current[id];
        else if (saved) next[id] = saved;
        else if (item?.state === "EMPTY" && facts[id])
          next[id] = starterDraft(facts[id].name, facts[id].claims);
        else next[id] = "";
      }
      return next;
    });
  }, [preparation, facts, scope]);

  if (!preparation) {
    return (
      <section className="studio-content-summary merchant-script" aria-label="Soạn lời cho KOL AI">
        <strong>Soạn lời cho KOL AI</strong>
        <p>
          KOL AI chỉ nói những lời bạn đã duyệt, dựa trên thông tin sản phẩm bạn đã duyệt. Hệ thống
          không tự nói điều gì chưa được duyệt.
        </p>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => void onCreate()}
          disabled={!canOperate || busy}
        >
          Chuẩn bị để rà soát
        </button>
      </section>
    );
  }

  const productIDs = preparation.product_ids;
  const reviewable = productIDs.filter((id) => preparation.items[id]?.state === "REVIEWABLE");
  const approved = productIDs.filter((id) => preparation.items[id]?.state === "APPROVED");
  const versionIDs = Object.fromEntries(
    reviewable.map((id) => [id, preparation.items[id]?.current_version_id || ""]),
  );
  const draftBody = () =>
    productIDs.map((product_id) => ({
      product_id,
      display_text: drafts[product_id] || "",
      spoken_text: drafts[product_id] || "",
    }));
  const allApproved = approved.length === productIDs.length;
  const savedText = (id: string) => preparation.items[id]?.current_version?.display_text || "";
  // Text the owner changed that is not saved yet: approving now would approve something else.
  const dirty = productIDs.some(
    (id) => preparation.items[id]?.state !== "APPROVED" && (drafts[id] || "") !== savedText(id),
  );
  const openIDs = productIDs.filter((id) => preparation.items[id]?.state !== "APPROVED");
  const nextStep = allApproved
    ? "Lời đã duyệt. Bấm “Dùng cho phiên phát” để KOL AI nói theo lời này."
    : dirty
      ? "Bạn vừa sửa lời. Bấm “Kiểm tra” để lưu và kiểm tra lại."
      : reviewable.length === productIDs.length
        ? "Đã qua kiểm tra. Đọc lại rồi bấm “Duyệt”."
        : "Đọc lời bên dưới, sửa nếu muốn, rồi bấm “Kiểm tra”.";
  const check = async () => {
    // A failed save must not be followed by a check of the older saved text.
    const saved = await onSaveDrafts(draftBody().filter((d) => openIDs.includes(d.product_id)));
    if (saved) await onSubmit(openIDs);
  };

  return (
    <section className="studio-content-summary merchant-script" aria-label="Soạn lời cho KOL AI">
      <strong>Soạn lời cho KOL AI</strong>
      <p className="merchant-script-next" role="status">
        <b>Bước tiếp theo:</b> {nextStep}
      </p>
      <ol className="merchant-script-steps">
        <li>Đọc và sửa lời KOL AI sẽ nói về từng sản phẩm.</li>
        <li>
          Bấm <b>Kiểm tra</b>: hệ thống lưu lời bạn vừa sửa và kiểm tra độ dài, lặp từ, câu mâu
          thuẫn. Hệ thống không tự đối chiếu với thông tin sản phẩm, nên bạn là người xác nhận lời
          đúng.
        </li>
        <li>
          Bấm <b>Duyệt</b> khi bạn đồng ý với lời đó.
        </li>
        <li>
          Bấm <b>Dùng cho phiên phát</b> để KOL AI nói theo lời đã duyệt.
        </li>
      </ol>
      {productIDs.map((productID) => {
        const item = preparation.items[productID];
        const state = item?.state || "EMPTY";
        const fact = facts[productID];
        const violations = item?.gate?.violations || [];
        return (
          <div className="merchant-script-item" key={productID}>
            <div className="merchant-script-head">
              <strong>{fact ? fact.name : "Sản phẩm"}</strong>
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
            <label className="studio-script-field">
              <span>
                <strong>Lời KOL AI nói về {fact ? fact.name : "sản phẩm này"}</strong>
              </span>
              <textarea
                value={drafts[productID] || ""}
                rows={3}
                onChange={(event) => {
                  touched.current.add(productID);
                  setDrafts((current) => ({ ...current, [productID]: event.target.value }));
                }}
                aria-invalid={state === "GATE_FAILED" || undefined}
                aria-describedby={
                  state === "GATE_FAILED" && violations.length > 0
                    ? `violations-${productID}`
                    : undefined
                }
                disabled={!canOperate || busy || state === "APPROVED"}
              />
            </label>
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
          disabled={!canOperate || busy || allApproved}
        >
          Lưu bản nháp
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => void check()}
          disabled={!canOperate || busy || allApproved}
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
            if (window.confirm("Soạn lại từ đầu? Lời đang soạn sẽ bị bỏ."))
              void onCreate();
          }}
          disabled={!canOperate || busy}
        >
          Soạn lại từ đầu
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
