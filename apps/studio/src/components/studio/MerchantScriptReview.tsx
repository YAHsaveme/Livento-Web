import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { NO_SELLABLE_PRODUCTS_MESSAGE } from "../../features/products/productFields";
import {
  scriptGenerationScope,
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
  scriptBlocks,
  blockNeedsConfirmation,
  pasteIntoBlocks,
  type ScriptBlock,
} from "../../features/studio-actions/scriptParts";
import type {
  MerchantDraftInput,
  MerchantPreparation,
  MerchantScriptPart,
  PartNeedsIntent,
  PartFailed,
  ScriptGeneration,
} from "../../types";
import { StatusPill } from "../common";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import {
  gateViolationView,
  splitGateViolations,
} from "../../features/studio-actions/scriptGateMessages";
import {
  FACTS_CHANGED_MESSAGE,
  FACTS_CHANGED_TITLE,
  PART_REPAIR_FAILED,
  UPDATE_SCRIPT_LABEL,
} from "../../features/studio-actions/partRepairMessages";
import { BIND_LABEL } from "../../features/studio-actions/connectAvatar";
import {
  BULK_APPROVE_LABEL,
  approveRestConfirmText,
  bulkApproveConfirmText,
  bulkProductFor,
  flaggedSnapshot,
  groupPartIndexes,
  planApproveRest,
  planBulkApprove,
} from "../../features/studio-actions/scriptReviewGroups";
import {
  FALLBACK_NOTE,
  LEGACY_ATTENTION_NOTE,
  REASON_TEXT,
  attentionSummary,
  partHeading,
  partSource,
  partStatus,
  rewriteOutcome,
  canRegenerate,
  noRegenerateNote,
  REGENERATE_UNAVAILABLE,
  regenerateReason,
  reconcileBlocks,
  adoptSavedIds,
  sentSnapshot,
  newLocalKey,
  serverPartFor,
  serverSendsStatus,
  structuredParts,
  type PartStatus,
} from "../../features/studio-actions/scriptPartStatus";
import {
  readScriptDraft,
  readScriptDraftOrigins,
  writeScriptDraft,
  removeScriptDraft,
  type ScriptDraftOrigin,
} from "../../features/studio-actions/scriptDraftStorage";

interface Fact {
  name: string;
  price_vnd: number;
  claims: string[];
}
const money = new Intl.NumberFormat("vi-VN");

// The Runtime leaves "<Phần này chưa soạn được: …>" where a part could not be written.
const isPlaceholder = (text: string) => /^\s*<Phần này chưa soạn được/.test(text);

// What is stored with a draft so a reload finds the same server part again: its id, not its position.
const originOf = (block: ScriptBlock): ScriptDraftOrigin =>
  block.partId
    ? `id:${block.partId}`
    : block.segmentIndex !== undefined
      ? block.segmentIndex
      : block.key
        ? `key:${block.key}`
        : block.recovered
          ? "recovered"
          : null;

const MAX_PARTS = 200;

const retryCountKey = (
  productID: string,
  block: ScriptBlock,
  serverPart: MerchantScriptPart | undefined,
) => `${productID}:${serverPart?.part_id || block.segmentIndex}`;

const swap = (items: ScriptBlock[], a: number, b: number) => {
  const next = [...items];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

// The label never relies on colour alone: it always has words, and "needs a look" has a mark too.
function PartBadge({ status }: { status: PartStatus }) {
  if (status.kind === "attention")
    return (
      <span className="merchant-script-badge is-attention">
        <span aria-hidden="true">! </span>Cần xem
      </span>
    );
  if (status.kind === "manual")
    return (
      <span className="merchant-script-badge">
        {status.unsaved ? "Đã sửa · Chưa lưu" : "Đã sửa tay"}
      </span>
    );
  if (status.kind === "original")
    return <span className="merchant-script-badge">Lấy nguyên từ thông tin sản phẩm</span>;
  if (status.kind === "llm")
    return <span className="merchant-script-badge is-quiet">AI đã viết</span>;
  return null;
}

// Where the shop owner reads, edits and approves what KOL AI will say, part by part and in order.
const REVIEW_NOT_PASSED = "Chưa có sản phẩm nào qua kiểm tra. Sửa các phần báo đỏ rồi bấm lại.";
const REVIEW_FAILED = "Chưa kiểm tra được. Thử lại sau ít phút.";
const REVIEW_RELOADED =
  "Kịch bản vừa thay đổi. Đã tải bản mới nhất, hãy đọc lại rồi bấm “Kiểm tra và duyệt”.";
const PLACEHOLDER_HOLD = "Còn phần chưa soạn được, hãy sửa hoặc xóa phần đó.";
const CHECK_AGAIN = "Kiểm tra lại";

// How many AI runs are left, in words a shop owner reads at a glance.
function runsLeft(progress: ScriptGeneration) {
  return `AI còn soạn được ${progress.remaining_generations} lần cả kịch bản${
    progress.remaining_part_generations !== undefined
      ? `, ${Math.max(0, progress.remaining_part_generations)} lần từng phần`
      : ""
  }.${
    progress.target_duration_s
      ? ` Mỗi sản phẩm tối đa khoảng ${Math.round(progress.target_duration_s / 60)} phút.`
      : ""
  }`;
}

// Products without approved information: the AI host can only say their name and price.
function NoInfoNote({ count, onManage }: { count: number; onManage?: () => void }) {
  if (count <= 0) return null;
  return (
    <p className="merchant-script-next" role="status">
      {count} sản phẩm chưa có thông tin, người dẫn AI chỉ nói được tên và giá.
      {onManage && (
        <>
          {" "}
          <button type="button" className="session-products-link" onClick={onManage}>
            Thêm thông tin sản phẩm
          </button>
        </>
      )}
    </p>
  );
}

// The shortcut of the content step jumps here (see StudioProjectEditor).
export const SCRIPT_SECTION_ID = "studio-script-section";

export function MerchantScriptReview({
  tenantID,
  sessionID,
  preparation,
  canAuthor,
  hasRuntime,
  blockReason,
  canOperate,
  busy: externalBusy,
  onCreate,
  onGenerate,
  onRegeneratePart,
  onCancelGenerate,
  onResume,
  onReload,
  onSaveDrafts,
  onSubmit,
  onApprove,
  onBind,
  noInfoCount = 0,
  noSellable = false,
  onManageProducts,
}: {
  tenantID: string;
  sessionID: string;
  preparation: MerchantPreparation | null;
  // The script may be written now (script-first: any stream that can still go live; else avatar running).
  canAuthor: boolean;
  // An avatar session exists, so "Đưa kịch bản vào phiên live" can bind by hand. Without one the server binds
  // the approved script when the avatar connects.
  hasRuntime: boolean;
  // Why writing is held (e.g. the product list is not saved yet); undefined when nothing holds it.
  blockReason?: string;
  canOperate: boolean;
  busy: boolean;
  onCreate: (keepDrafts?: boolean) => Promise<void>;
  onRegeneratePart?: (
    productID: string,
    segmentIndex: number,
    versionID: string,
    intent?: "recap" | "intro",
    partID?: string,
  ) => Promise<MerchantPreparation | PartNeedsIntent | PartFailed | null>;
  onGenerate: (
    hasPreparation: boolean,
    onProgress: (generation: ScriptGeneration) => void,
  ) => Promise<boolean>;
  onCancelGenerate: () => Promise<void>;
  onResume: (onProgress: (generation: ScriptGeneration) => void) => Promise<void>;
  onReload?: () => Promise<boolean>;
  onSaveDrafts: (drafts: MerchantDraftInput[]) => Promise<boolean>;
  onSubmit: (productIDs: string[]) => Promise<MerchantPreparation | null | void>;
  onApprove: (productIDs: string[], versionIDs: Record<string, string>) => Promise<void>;
  onBind: () => Promise<void>;
  // Saved products of the session that have no approved information yet.
  noInfoCount?: number;
  // None of the saved products is on sale: the server would refuse with NO_SELLABLE_PRODUCTS.
  noSellable?: boolean;
  // Opens the product list to add information (the caller asks before leaving unsaved edits).
  onManageProducts?: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const checkingNow = useRef(false);
  const busy = externalBusy || checking;
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const reviewSection = useRef<HTMLElement>(null);

  useEffect(() => {
    if (reviewNotice !== REVIEW_NOT_PASSED || checking) return;
    const list = reviewSection.current?.querySelector<HTMLElement>(
      ".merchant-script-part-violations",
    );
    if (!list) return;
    list.closest("details")?.setAttribute("open", "");
    list.focus();
  }, [reviewNotice, checking]);
  const [parts, setParts] = useState<Record<string, ScriptBlock[]>>({});
  const [retryCounts, setRetryCounts] = useState<Record<string, number>>({});
  const [facts, setFacts] = useState<Record<string, Fact>>({});
  const [progress, setProgress] = useState<ScriptGeneration | null>(null);
  const [resuming, setResuming] = useState(false);
  const generationAction = useRef(false);
  // Bumped to re-read the parts from the preparation after a successful generation.
  const [syncTick, setSyncTick] = useState(0);
  // Parts the person already typed in are never overwritten by a refresh or a late answer.
  const touched = useRef(new Set<string>());
  // What was last sent per product, to give parts the owner added their ids once the save lands.
  const sent = useRef<
    Record<string, { versionId?: string; parts: ReturnType<typeof sentSnapshot> }>
  >({});
  // Text the person had before "AI soạn lại" restarted the script: if the AI fails, it comes back.
  const backup = useRef<Record<string, ScriptBlock[]> | null>(null);
  // Which parts the server flagged when this script was first shown, per product. Grouping follows it, so a
  // part being edited or rewritten keeps its place (and its open textarea) in the "Cần xem" group.
  const flaggedAtLoad = useRef<Record<string, Set<string>>>({});
  const scope = `${tenantID}:${sessionID}:${preparation?.id || ""}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const productKey = preparation ? preparation.product_ids.join(",") : "";
  const [partNotice, setPartNotice] = useState("");
  const [partTarget, setPartTarget] = useState("");
  // The part whose purpose (recap or intro) the owner is asked to choose.
  const [intentFor, setIntentFor] = useState("");
  const [rewriting, setRewriting] = useState(false);
  const [failureLimitScope, setFailureLimitScope] = useState("");
  const failureLimit = failureLimitScope === scope;
  // A second click in the same tick must not start a second rewrite.
  const rewritingNow = useRef(false);

  useEffect(() => {
    touched.current = new Set<string>();
    flaggedAtLoad.current = {};
    setParts({});
    setRetryCounts({});
    setPartNotice("");
    setPartTarget("");
    setIntentFor("");
    setRewriting(false);
    rewritingNow.current = false;
    // Product facts belong to the products, not to one preparation: they stay across a restart.
  }, [scope]);

  // Unsaved edits live only in this browser: warn before the tab is closed or reloaded.
  const unsaved = useRef(false);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!unsaved.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // The backup belongs to the session, not to one preparation: restarting the script replaces the
  // preparation but must not lose the text the person had.
  useEffect(() => {
    backup.current = null;
    setProgress(null);
    setReviewNotice(null);
  }, [tenantID, sessionID]);

  // After a reload, pick up a generation that is still running (progress and stop come back).
  useEffect(() => {
    if (!canAuthor) return;
    void onResume(setProgress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantID, sessionID, canAuthor]);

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
      const next: Record<string, ScriptBlock[]> = {};
      for (const id of preparation.product_ids) {
        const saved = preparation.items[id]?.current_version?.display_text || "";
        const draft =
          preparation.items[id]?.state !== "APPROVED" ? readScriptDraft(scope, id, saved) : null;
        const kept = backup.current?.[id];
        if (touched.current.has(id) && current[id] !== undefined) {
          const serverParts = preparation.items[id]?.current_version?.parts;
          let list = reconcileBlocks(current[id], serverParts);
          const was = sent.current[id];
          if (was && was.versionId !== preparation.items[id]?.current_version_id) {
            list = adoptSavedIds(list, was.parts, serverParts);
            delete sent.current[id];
          }
          next[id] = list;
        } else if (draft) {
          const origins = readScriptDraftOrigins(scope, id, saved);
          const source = preparation.items[id]?.current_version?.parts || [];
          next[id] =
            !origins && joinParts(draft) === joinParts(splitParts(saved))
              ? scriptBlocks(saved, source)
              : draft.map((text, index) => {
                  const origin = origins?.[index];
                  if (typeof origin === "string" && origin.startsWith("id:")) {
                    const part = source.find((entry) => entry.part_id === origin.slice(3));
                    return part
                      ? { text, partId: part.part_id, segmentIndex: part.segment_index }
                      : { text, recovered: true };
                  }
                  if (typeof origin === "string" && origin.startsWith("key:"))
                    return { text, key: origin.slice(4) };
                  const known =
                    typeof origin === "number" &&
                    source.some((part) => part.segment_index === origin);
                  return {
                    text,
                    recovered:
                      !known &&
                      (origin === "recovered" ||
                        typeof origin === "number" ||
                        (!origins && source.length > 0)),
                    segmentIndex: known ? origin : undefined,
                  };
                });
          touched.current.add(id);
        } else if (kept?.length && splitParts(saved).length === 0) {
          next[id] = kept;
          touched.current.add(id);
        } else next[id] = scriptBlocks(saved, preparation.items[id]?.current_version?.parts || []);
      }
      return next;
    });
  }, [preparation, scope, syncTick]);

  useEffect(() => {
    setRetryCounts((current) => {
      const next: Record<string, number> = {};
      for (const [productID, blocks] of Object.entries(parts)) {
        const item = preparation?.items[productID];
        if (!item || item.state === "APPROVED") continue;
        for (const block of blocks) {
          if (block.segmentIndex === undefined) continue;
          const serverPart = serverPartFor(block, item.current_version?.parts);
          const key = retryCountKey(productID, block, serverPart);
          const flagged =
            (item.state === "GATE_FAILED" &&
              item.gate?.violations?.some(
                (violation) => violation.segment_index === block.segmentIndex,
              )) ||
            partStatus(block, serverPart).kind === "attention";
          if (flagged && current[key]) next[key] = current[key];
        }
      }
      return Object.keys(current).length === Object.keys(next).length ? current : next;
    });
  }, [parts, preparation]);

  const hasText = Object.values(parts).some(
    (list) => joinParts(list.map((block) => block.text)) !== "",
  );
  // A generation still running on the server (e.g. the screen stopped following it): follow it again
  // instead of starting a new one.
  const stillRunning = progress?.status === "running" && !busy;
  const checkAgain = async () => {
    if (generationAction.current) return;
    generationAction.current = true;
    setResuming(true);
    try {
      await onResume(setProgress);
    } finally {
      generationAction.current = false;
      setResuming(false);
    }
  };
  const creatingBlocked = Boolean(blockReason) || noSellable || progress?.status === "running";
  const noSellableNote = noSellable && (
    <p className="merchant-script-next" role="status">
      {NO_SELLABLE_PRODUCTS_MESSAGE}
    </p>
  );
  const generate = async () => {
    if (stillRunning) return checkAgain();
    if (creatingBlocked || generationAction.current) return;
    const capturedScope = scope;
    generationAction.current = true;
    setProgress(null);
    touched.current = new Set<string>();
    backup.current = hasText ? parts : null;
    let latest: ScriptGeneration | null = null;
    let success: boolean;
    try {
      success = await onGenerate(Boolean(preparation), (value) => {
        latest = value;
        setProgress(value);
      });
    } finally {
      generationAction.current = false;
    }
    if (currentScope.current !== capturedScope) return;
    if (success) {
      // It worked: the new script replaces what was kept as a backup, also on screen.
      backup.current = null;
      touched.current = new Set<string>();
      flaggedAtLoad.current = {};
      setSyncTick((tick) => tick + 1);
    } else if ((latest as ScriptGeneration | null)?.status === "running") {
      // Polling stopped while the server still owns the run. Let its eventual result update the text.
      backup.current = null;
    } else if (backup.current) {
      const kept = backup.current;
      const failedIDs = (latest as ScriptGeneration | null)?.products
        .filter((item) => item.state === "failed")
        .map((item) => item.product_id);
      const restoreIDs = failedIDs?.length ? failedIDs : Object.keys(kept);
      restoreIDs.forEach((id) => touched.current.add(id));
      setParts((current) => ({
        ...current,
        ...Object.fromEntries(restoreIDs.filter((id) => kept[id]).map((id) => [id, kept[id]])),
      }));
      backup.current = null;
    }
  };
  const regeneratePart = async (
    productID: string,
    block: ScriptBlock,
    intent?: "recap" | "intro",
  ) => {
    const capturedScope = scope;
    const version = preparation?.items[productID]?.current_version;
    if (
      !version ||
      !onRegeneratePart ||
      block.segmentIndex === undefined ||
      rewriting ||
      rewritingNow.current
    )
      return;
    const before = serverPartFor(block, version.parts);
    const number = (parts[productID] || []).indexOf(block) + 1;
    if (
      (blockNeedsConfirmation(block, version.parts || []) || partSource(before) === "manual") &&
      !window.confirm("Thay phần đã sửa bằng bản AI mới? Các phần khác được giữ nguyên.")
    )
      return;
    rewritingNow.current = true;
    setRewriting(true);
    // Keep this editor snapshot through workflow refreshes, including a failed rewrite.
    touched.current.add(productID);
    setPartTarget(`${productID}:${block.segmentIndex}`);
    setIntentFor("");
    setPartNotice("Đang tạo lại phần này. Các phần còn lại được giữ.");
    try {
      if (!intent) {
        const key = retryCountKey(productID, block, before);
        setRetryCounts((current) => ({ ...current, [key]: (current[key] || 0) + 1 }));
      }
      const next = await onRegeneratePart(
        productID,
        block.segmentIndex,
        version.id,
        intent,
        block.partId,
      );
      if (currentScope.current !== capturedScope) return;
      if (next && "failed" in next) {
        // The real reason (rejected by the checks, no tries left...), not the generic line.
        setPartNotice(next.failed);
        if (next.limitReached) setFailureLimitScope(scope);
        return;
      }
      if (next && "needs_intent" in next) {
        // An older part has no saved purpose: ask once. If it still cannot be rewritten after the
        // owner chose, say so instead of asking again.
        if (intent) setPartNotice(REGENERATE_UNAVAILABLE);
        else {
          setIntentFor(`${productID}:${block.segmentIndex}`);
          setPartNotice("");
        }
        return;
      }
      const updatedParts = next?.items[productID]?.current_version?.parts;
      const updated = block.partId
        ? updatedParts?.find((part) => part.part_id === block.partId)
        : updatedParts?.find((part) => part.segment_index === block.segmentIndex);
      const outcome = rewriteOutcome(updated);
      // Success means the server committed an AI-written part, not just that it answered.
      if (!next || !updated || isPlaceholder(updated.display_text) || outcome === "failed") {
        setPartNotice(PART_REPAIR_FAILED);
        return;
      }
      touched.current.add(productID);
      setParts((current) => {
        const list = current[productID] || [];
        // Do not replace edits made while the request was pending, or a removed block.
        if (!list.includes(block)) return current;
        const replaced = list.map((entry) =>
          entry === block
            ? {
                ...entry,
                text: updated.display_text,
                segmentIndex: updated.segment_index,
                ...(updated.part_id ? { partId: updated.part_id } : {}),
              }
            : entry,
        );
        writeScriptDraft(
          scope,
          productID,
          next.items[productID]?.current_version?.display_text || "",
          replaced.map((entry) => entry.text),
          replaced.map(originOf),
        );
        return { ...current, [productID]: replaced };
      });
      setPartNotice(
        outcome === "unconfirmed"
          ? "Đã gửi yêu cầu, chưa xác nhận kết quả. Hãy đọc lại phần này."
          : number > 0
            ? `Đã viết lại phần ${number}.`
            : "Đã viết lại phần này.",
      );
    } catch {
      if (currentScope.current === capturedScope) setPartNotice(PART_REPAIR_FAILED);
    } finally {
      if (currentScope.current === capturedScope) {
        rewritingNow.current = false;
        setRewriting(false);
        window.setTimeout(
          () => document.getElementById(`regen-${productID}-${number - 1}`)?.focus(),
          0,
        );
        await onResume(setProgress);
      }
    }
  };
  const generating = busy && progress?.status === "running";
  const progressLine = progress
    ? `Đang soạn kịch bản: ${progress.done ?? 0}/${progress.total ?? 0} sản phẩm xong…`
    : "Đang soạn kịch bản…";

  if (!preparation) {
    return (
      <section
        id={SCRIPT_SECTION_ID}
        tabIndex={-1}
        className="studio-content-summary merchant-script"
        aria-label="Soạn kịch bản cho Người dẫn AI"
      >
        <strong>Kịch bản cho Người dẫn AI</strong>
        {progress?.remaining_generations !== undefined && <p role="status">{runsLeft(progress)}</p>}
        <p>
          Người dẫn AI nói theo kịch bản bạn duyệt. Khi trả lời bình luận, chỉ dùng thông tin sản
          phẩm đã duyệt.
        </p>
        {canAuthor ? (
          <>
            {blockReason && (
              <p className="merchant-script-next" role="status">
                {blockReason}
              </p>
            )}
            {!creatingBlocked && (
              <p className="merchant-script-next" role="status">
                <b>Bước tiếp theo:</b>{" "}
                {progress?.remaining_generations === 0
                  ? "đã hết lượt AI soạn. Bấm “Tôi tự viết kịch bản” để tự viết."
                  : "bấm “AI soạn kịch bản” để AI viết cả buổi live. Bạn đọc, sửa rồi duyệt."}
              </p>
            )}
            {!blockReason && noSellableNote}
            <NoInfoNote count={noInfoCount} onManage={onManageProducts} />
            {busy && <p role="status">{progressLine}</p>}
            {stillRunning && <p role="status">AI vẫn đang soạn, bấm “{CHECK_AGAIN}” để xem.</p>}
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
                disabled={
                  !canOperate ||
                  busy ||
                  rewriting ||
                  resuming ||
                  (!stillRunning && (creatingBlocked || progress?.remaining_generations === 0))
                }
              >
                {stillRunning ? CHECK_AGAIN : "AI soạn kịch bản"}
              </button>
              <button
                type="button"
                className="studio-secondary-button"
                onClick={() => void onCreate()}
                disabled={!canOperate || busy || rewriting || resuming || creatingBlocked}
              >
                Tôi tự viết kịch bản
              </button>
            </div>
          </>
        ) : (
          <p className="merchant-script-next" role="status">
            {blockReason || (
              <>
                <b>Bước tiếp theo:</b> chọn sản phẩm, rồi bấm “Bắt đầu chuẩn bị” ở cuối trang. Sau
                đó bạn soạn kịch bản tại đây.
              </>
            )}
          </p>
        )}
      </section>
    );
  }

  const productIDs = preparation.product_ids;
  const reviewable = productIDs.filter((id) => preparation.items[id]?.state === "REVIEWABLE");
  const approved = productIDs.filter((id) => preparation.items[id]?.state === "APPROVED");
  const textOf = (id: string) => joinParts((parts[id] || []).map((block) => block.text));
  const draftBody = () =>
    productIDs.map((product_id) => ({
      product_id,
      product_name: facts[product_id]?.name,
      // No spoken_text: the Runtime derives how it is read aloud (prices in words, sizes, units).
      display_text: textOf(product_id),
      // Used only when structured save is on: keeps each part's identity and source on the server.
      expected_version_id: preparation.items[product_id]?.current_version_id,
      parts: structuredParts(
        parts[product_id] || [],
        preparation.items[product_id]?.current_version?.parts,
      ),
    }));
  const allApproved = approved.length === productIDs.length;
  const spokenMinutes = estimateSpokenMinutes(productIDs.map((id) => textOf(id)));
  const savedText = (id: string) =>
    joinParts(splitParts(preparation.items[id]?.current_version?.display_text || ""));
  // Text the owner changed that is not saved yet: approving now would approve something else.
  const dirty = productIDs.some(
    (id) => preparation.items[id]?.state !== "APPROVED" && textOf(id) !== savedText(id),
  );
  unsaved.current = dirty;
  const empty = productIDs.filter((id) => !textOf(id));
  const { fillCount, confirmRewrite } = scriptGenerationScope(preparation, empty);
  const generateLabel =
    fillCount > 0 ? `AI soạn cho ${fillCount} sản phẩm còn trống` : "AI soạn kịch bản";
  // A part the Runtime could not write must be fixed or removed before the check.
  const hasPlaceholder = productIDs.some((id) =>
    (parts[id] || []).some((block) => isPlaceholder(block.text)),
  );
  const outOfRuns = progress?.remaining_generations === 0;
  const factsChanged = preparation.facts_changed === true;
  const showGenerate = approved.length === 0 && (stillRunning || generating || !factsChanged);
  // Starts a new script on today's prices and products, keeping the saved text; every product is approved
  // again. With the avatar running, the old script stops counting until the new one is approved and used.
  const refresh = (question: string) => {
    if (creatingBlocked) return;
    if (
      window.confirm(
        `${question} Nội dung đã lưu được giữ lại, bạn cần kiểm tra và duyệt lại từng sản phẩm.${
          hasRuntime
            ? ` Avatar đang chạy: sau khi duyệt lại, bấm “${BIND_LABEL}” thì mới lên sóng được.`
            : ""
        }`,
      )
    )
      void onCreate(true);
  };
  const statusOn = serverSendsStatus(
    productIDs.map((id) => ({
      parts: preparation.items[id]?.current_version?.parts,
      needs_attention_count: preparation.items[id]?.needs_attention_count,
    })),
  );
  // Counted from what is on screen now, so a rewrite or a manual edit lowers it at once.
  const summary = statusOn
    ? attentionSummary(
        productIDs.map((id) => {
          const open = preparation.items[id]?.state !== "APPROVED";
          return {
            productID: id,
            name: facts[id]?.name || "Sản phẩm",
            blocks: open ? parts[id] : [],
            serverParts: preparation.items[id]?.current_version?.parts,
            serverCount: open ? preparation.items[id]?.needs_attention_count : 0,
          };
        }),
      )
    : null;
  const jumpToPart = (productID: string, partIndex: number) => {
    const heading = document.getElementById(`script-part-${productID}-${partIndex}`);
    const group = heading?.closest("details");
    if (group) group.open = true;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({
      block: "center",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };
  const openIDs = productIDs.filter((id) => preparation.items[id]?.state !== "APPROVED");
  const approvalInfo = productIDs.map((id) =>
    bulkProductFor(
      id,
      preparation.items[id],
      textOf(id) !== savedText(id),
      (parts[id] || []).filter((block) => block.text.trim()).length,
    ),
  );
  // Only when the server tells where each part came from can "no warning" be trusted.
  const bulk = statusOn ? planBulkApprove(approvalInfo) : null;
  const canBulkApprove = Boolean(
    bulk &&
    bulk.productIDs.length > 0 &&
    bulk.heldProducts > 0 &&
    !allApproved &&
    !openIDs.every((id) => preparation.items[id]?.state === "REVIEWABLE"),
  );
  const nextStep = factsChanged
    ? "Sản phẩm đã thay đổi. Bấm “Cập nhật kịch bản” ở khung đỏ bên trên."
    : allApproved
      ? hasRuntime
        ? `Đã duyệt. Bấm “${BIND_LABEL}”.`
        : "Đã duyệt xong. Bấm Tiếp tục để kết nối avatar và đưa kịch bản vào phiên live."
      : dirty
        ? "Bạn vừa sửa. Bấm “Lưu bản nháp”, rồi bấm “Kiểm tra và duyệt”."
        : empty.length > 0
          ? outOfRuns
            ? "Có sản phẩm chưa có lời. Đã hết lượt AI soạn, hãy tự viết vào ô trống bên dưới."
            : approved.length > 0
              ? "Có sản phẩm chưa có lời. Hãy tự viết vào ô trống bên dưới."
              : `Có sản phẩm chưa có lời. Bấm “${generateLabel}” hoặc tự viết bên dưới.`
          : reviewable.length === productIDs.length
            ? "Đã qua kiểm tra. Đọc lại rồi bấm “Kiểm tra và duyệt”."
            : "Đọc từng phần, sửa nếu muốn, rồi bấm “Kiểm tra và duyệt”.";
  const save = async (changed: MerchantDraftInput[]) => {
    for (const draft of changed)
      sent.current[draft.product_id] = {
        versionId: preparation.items[draft.product_id]?.current_version_id,
        parts: sentSnapshot(parts[draft.product_id] || []),
      };
    const saved = await onSaveDrafts(changed);
    if (saved) changed.forEach((draft) => removeScriptDraft(scope, draft.product_id));
    return saved;
  };
  const checkAndApprove = async () => {
    if (
      checkingNow.current ||
      busy ||
      rewriting ||
      !canOperate ||
      dirty ||
      allApproved ||
      empty.length > 0 ||
      hasPlaceholder ||
      openIDs.length === 0
    )
      return;
    checkingNow.current = true;
    setReviewNotice(null);
    setChecking(true);
    try {
      const refreshed = await onSubmit(openIDs);
      const reloadReview = async () => {
        if (await onReload?.()) {
          touched.current.clear();
          flaggedAtLoad.current = {};
          setSyncTick((tick) => tick + 1);
          setReviewNotice(REVIEW_RELOADED);
        } else setReviewNotice(REVIEW_FAILED);
      };
      if (refreshed && refreshed.id !== preparation.id) {
        await reloadReview();
        return;
      }
      if (currentScope.current !== scope) return;
      if (!refreshed) {
        setReviewNotice(REVIEW_FAILED);
        return;
      }
      // Plan against the response, not the preparation captured before saving/checking.
      const rest = planApproveRest(
        refreshed.product_ids.map((id) =>
          bulkProductFor(
            id,
            refreshed.items[id],
            false,
            splitParts(refreshed.items[id]?.current_version?.display_text || "").length,
          ),
        ),
      );
      if (rest.productIDs.length === 0 || rest.blocked !== null) {
        if (rest.blocked !== null) await reloadReview();
        else setReviewNotice(REVIEW_NOT_PASSED);
        return;
      }
      if (
        rest.productIDs.length < refreshed.product_ids.length &&
        !window.confirm(approveRestConfirmText(rest))
      )
        return;
      await onApprove(rest.productIDs, rest.versionIDs);
    } finally {
      checkingNow.current = false;
      setChecking(false);
    }
  };
  const edit = (id: string, change: (current: ScriptBlock[]) => ScriptBlock[]) => {
    if (busy || checkingNow.current) return;
    setReviewNotice(null);
    touched.current.add(id);
    setParts((current) => {
      const changed = change(current[id]?.length ? current[id] : [{ text: "" }]);
      writeScriptDraft(
        scope,
        id,
        preparation.items[id]?.current_version?.display_text || "",
        changed.map((block) => block.text),
        changed.map(originOf),
      );
      return { ...current, [id]: changed };
    });
  };

  return (
    <section
      id={SCRIPT_SECTION_ID}
      tabIndex={-1}
      ref={reviewSection}
      className="studio-content-summary merchant-script"
      aria-label="Soạn kịch bản cho Người dẫn AI"
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest("button, summary")) setReviewNotice(null);
      }}
    >
      <strong>Kịch bản cho Người dẫn AI</strong>
      {progress?.remaining_generations !== undefined && <p role="status">{runsLeft(progress)}</p>}
      {!statusOn && progress?.products.some((product) => product.recovered_parts) && (
        <ul className="merchant-script-recovered" role="status">
          {progress.products
            .filter((product) => product.recovered_parts)
            .map((product) => (
              <li key={product.product_id}>
                {facts[product.product_id]?.name || "Sản phẩm"}: {product.message}
              </li>
            ))}
        </ul>
      )}
      {summary && (
        <div className="merchant-script-attention" role="group" aria-label="Phần cần xem">
          <b>{summary.text}</b>
          {summary.links.length > 0 && (
            <span className="merchant-script-attention-links">
              <span aria-hidden="true">Xem:</span>
              {summary.links.map((link) => (
                <button
                  type="button"
                  key={`${link.productID}:${link.partIndex}`}
                  aria-label={`Xem ${link.label.charAt(0).toLowerCase()}${link.label.slice(1)}`}
                  onClick={() => jumpToPart(link.productID, link.partIndex)}
                >
                  {link.label}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {partNotice}
      </p>
      {factsChanged && (
        <div className="studio-inline-alert compact" role="alert">
          <div>
            <strong>{FACTS_CHANGED_TITLE}</strong>
            <p>{FACTS_CHANGED_MESSAGE}</p>
            <button
              type="button"
              className="studio-primary-button"
              onClick={() => refresh("Cập nhật kịch bản theo thông tin sản phẩm mới nhất?")}
              disabled={!canOperate || busy || rewriting || dirty || creatingBlocked}
            >
              {UPDATE_SCRIPT_LABEL}
            </button>
            {dirty && <p>Hãy bấm “Lưu bản nháp” trước, để không mất chỗ bạn vừa sửa.</p>}
          </div>
        </div>
      )}
      <p className="merchant-script-next" role="status">
        <b>Bước tiếp theo:</b> {nextStep}
      </p>
      {spokenMinutes > 0 ? (
        <p
          className="merchant-script-length"
          role={spokenMinutes >= SPOKEN_WARNING_MINUTES ? "alert" : "status"}
        >
          Ước tính Người dẫn AI nói khoảng <b>{spokenMinutes} phút</b>.
          {spokenMinutes >= SPOKEN_WARNING_MINUTES
            ? ` Người dẫn AI chỉ phát tối đa khoảng ${AVATAR_SESSION_LIMIT_MINUTES} phút kể từ lúc bấm “${SCRIPT_FIRST_FLOW ? "Kết nối avatar" : "Bắt đầu chuẩn bị"}”, nên kịch bản có thể bị ngắt giữa chừng. ${SCRIPT_FIRST_FLOW ? "Hãy rút gọn kịch bản." : "Hãy rút gọn, duyệt xong rồi mới bắt đầu chuẩn bị."}`
            : ""}
        </p>
      ) : null}
      <ol className="merchant-script-steps">
        <li>
          Kịch bản gồm nhiều phần, đọc lần lượt từ trên xuống. Bạn có thể sửa, thêm, xóa hoặc đổi
          thứ tự.
        </li>
        <li>
          Nếu có sửa, bấm <b>Lưu bản nháp</b>. Khi đã đọc lại, bấm <b>Kiểm tra và duyệt</b>. Hệ
          thống kiểm tra giá, độ dài và những chỗ lặp hoặc mâu thuẫn.
        </li>
        {hasRuntime && (
          <li>
            Sau khi duyệt, bấm <b>{BIND_LABEL}</b>.
          </li>
        )}
      </ol>
      {blockReason ? (
        <p className="merchant-script-next" role="status">
          {blockReason}
        </p>
      ) : (
        noSellableNote
      )}
      {showGenerate && <NoInfoNote count={noInfoCount} onManage={onManageProducts} />}
      {stillRunning && <p role="status">AI vẫn đang soạn, bấm “{CHECK_AGAIN}” để xem.</p>}
      {showGenerate && (
        <div className="studio-step-footer">
          <button
            type="button"
            className="studio-secondary-button"
            onClick={() => {
              if (
                stillRunning ||
                !confirmRewrite ||
                window.confirm(
                  "AI sẽ viết lại toàn bộ và thay cả phần bạn đã sửa. Nếu AI không soạn được, lời hiện tại vẫn được giữ. Tiếp tục?",
                )
              )
                void generate();
            }}
            disabled={
              !canOperate ||
              busy ||
              rewriting ||
              resuming ||
              (!stillRunning && (creatingBlocked || dirty || outOfRuns))
            }
          >
            {stillRunning ? CHECK_AGAIN : generateLabel}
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
      {outOfRuns && !generating && (
        <p role="status">Đã hết lượt AI soạn toàn bộ. Bạn vẫn sửa trực tiếp được trong từng ô.</p>
      )}
      {generating && <p role="status">{progressLine}</p>}
      {productIDs.map((productID, productIndex) => {
        const item = preparation.items[productID];
        const state = item?.state || "EMPTY";
        const fact = facts[productID];
        const violations = item?.gate?.violations || [];
        const list = parts[productID]?.length ? parts[productID] : [{ text: "" }];
        const findings = splitGateViolations(violations);
        const warningsBlock = state === "GATE_FAILED" && findings.errors.length === 0;
        const failedViolations =
          state === "GATE_FAILED" ? (warningsBlock ? findings.warnings : findings.errors) : [];
        const warnings =
          state === "REVIEWABLE" || (state === "GATE_FAILED" && !warningsBlock)
            ? findings.warnings
            : [];
        const partWarnings = (block: ScriptBlock) =>
          block.segmentIndex === undefined
            ? []
            : warnings.filter((violation) => violation.segment_index === block.segmentIndex);
        const generalWarnings = warnings.filter(
          (violation) =>
            violation.segment_index == null ||
            !list.some((block) => block.segmentIndex === violation.segment_index),
        );
        const warningNote = (entries: typeof warnings) =>
          entries.length > 0 && (
            <div className="merchant-script-warnings" role="status">
              <b>Nên xem lại</b>
              <ul>
                {entries.map((violation, index) => {
                  const view = gateViolationView(violation);
                  return (
                    <li key={index}>
                      {view.text}
                      {view.snippet && (
                        <span className="merchant-script-violation-snippet">
                          Đoạn bị báo: <q>{view.snippet}</q>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {state === "REVIEWABLE" && (
                <p>Bạn vẫn duyệt được. Hãy chắc thông tin này đúng với sản phẩm.</p>
              )}
            </div>
          );
        const partViolations = (block: ScriptBlock) =>
          block.segmentIndex === undefined
            ? []
            : failedViolations.filter(
                (violation) => violation.segment_index === block.segmentIndex,
              );
        const generalViolations = failedViolations.filter(
          (violation) =>
            violation.segment_index == null ||
            !list.some((block) => block.segmentIndex === violation.segment_index),
        );
        const failedPartIndexes = list.flatMap((block, index) =>
          partViolations(block).length > 0 ? [index] : [],
        );
        const headingFor = (index: number) =>
          partHeading(
            index + 1,
            partLabel(productIndex, productIDs.length, index, list.length),
            list.length <= 1,
          );
        const locked = !canOperate || busy || rewriting || state === "APPROVED";
        const serverParts = item?.current_version?.parts;
        if (
          statusOn &&
          state !== "APPROVED" &&
          serverParts?.length &&
          !flaggedAtLoad.current[productID]
        )
          flaggedAtLoad.current[productID] = flaggedSnapshot(serverParts);
        const snapshot = flaggedAtLoad.current[productID];
        const split =
          statusOn && state !== "APPROVED" && snapshot?.size
            ? groupPartIndexes(list, serverParts, snapshot)
            : { open: [], clear: list.map((_, index) => index) };
        const flaggedIdx = split.open;
        const clearIdx = split.clear;
        const renderPart = (block: ScriptBlock, partIndex: number) => {
          const serverPart = serverPartFor(block, item?.current_version?.parts);
          const raw = partStatus(block, serverPart);
          // Approving and where the words came from are two facts: keep the source, drop the nag.
          const status: PartStatus =
            state === "APPROVED" && raw.kind === "attention" ? { kind: "original" } : raw;
          const headingID = `script-part-${productID}-${partIndex}`;
          const heading = headingFor(partIndex);
          const localViolations = partViolations(block);
          const violationID = `violations-${productID}-${partIndex}`;
          const retryKey = retryCountKey(productID, block, serverPart);
          const retries = retryCounts[retryKey] || 0;
          const stillFlagged = localViolations.length > 0 || status.kind === "attention";
          const targetBusy = rewriting && partTarget === `${productID}:${block.segmentIndex}`;
          return (
            <div
              className="merchant-script-part"
              key={partIndex}
              role="group"
              aria-labelledby={headingID}
              data-status={status.kind}
            >
              <div className="merchant-script-part-head">
                <h4 id={headingID} tabIndex={-1}>
                  {heading}
                </h4>
                <PartBadge status={status} />
                {localViolations.length > 0 && (
                  <span className="merchant-script-part-fix">Cần sửa</span>
                )}
              </div>
              {status.kind === "attention" && (
                <div className="merchant-script-part-note">
                  <p>{status.known ? FALLBACK_NOTE : LEGACY_ATTENTION_NOTE}</p>
                  {status.reason && REASON_TEXT[status.reason] && (
                    <details>
                      <summary>Vì sao?</summary>
                      <p>{REASON_TEXT[status.reason]}</p>
                    </details>
                  )}
                </div>
              )}
              {status.kind === "added" && <small>Phần tự thêm</small>}
              {noRegenerateNote(serverPart) && <small>{noRegenerateNote(serverPart)}</small>}
              {block.recovered && block.segmentIndex === undefined && (
                <small>Bản chỉnh sửa đã khôi phục · Sửa tay phần này</small>
              )}
              <label className="studio-script-field">
                <span className="sr-only">Lời thoại {heading}</span>
                <textarea
                  value={block.text}
                  rows={Math.min(12, Math.max(4, block.text.split("\n").length + 2))}
                  onChange={(event) => {
                    setRetryCounts((current) => {
                      if (!current[retryKey]) return current;
                      const next = { ...current };
                      delete next[retryKey];
                      return next;
                    });
                    edit(productID, (current) => {
                      const next = [...current];
                      next[partIndex] = { ...next[partIndex], text: event.target.value };
                      return next;
                    });
                  }}
                  onPaste={(event) => {
                    if (locked || checkingNow.current) {
                      event.preventDefault();
                      return;
                    }
                    const box = event.currentTarget;
                    const result = pasteIntoBlocks(
                      list,
                      partIndex,
                      { start: box.selectionStart, end: box.selectionEnd },
                      event.clipboardData.getData("text"),
                      newLocalKey,
                    );
                    if (!result) return;
                    event.preventDefault();
                    edit(productID, () => result.blocks);
                  }}
                  aria-invalid={localViolations.length > 0 || undefined}
                  aria-busy={targetBusy || undefined}
                  aria-describedby={localViolations.length > 0 ? violationID : undefined}
                  disabled={locked}
                  readOnly={busy}
                />
              </label>
              {localViolations.length > 0 && (
                <>
                  {warningsBlock && <b>Cần sửa trước khi duyệt</b>}
                  <ul
                    className="merchant-script-part-violations"
                    role="alert"
                    id={violationID}
                    tabIndex={-1}
                  >
                    {localViolations.map((violation, index) => {
                      const view = gateViolationView(violation);
                      return (
                        <li key={index}>
                          {view.text}
                          {view.snippet && (
                            <span className="merchant-script-violation-snippet">
                              Đoạn bị báo: <q>{view.snippet}</q>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              {warningNote(partWarnings(block))}
              {retries >= 3 && stillFlagged && (
                <p className="merchant-script-part-retry" role="status">
                  Bạn đã tạo lại phần này {retries} lần mà chưa đạt. Hãy tự sửa trực tiếp trong
                  khung này (xóa hoặc viết lại câu bị báo), rồi bấm Kiểm tra và duyệt.
                </p>
              )}
              {partTarget === `${productID}:${block.segmentIndex}` && partNotice && (
                <p className="merchant-script-part-notice">{partNotice}</p>
              )}
              {isPlaceholder(block.text) && (
                <small className="session-products-empty" role="alert">
                  AI chưa soạn được phần này. Dùng “Tạo lại phần này” nếu có để giữ nguyên các phần
                  còn lại.
                </small>
              )}
              {onRegeneratePart &&
                block.segmentIndex !== undefined &&
                canRegenerate(serverPart) && (
                  <small
                    className="merchant-script-regen-reason"
                    id={`regen-reason-${productID}-${partIndex}`}
                    role="status"
                  >
                    {regenerateReason({
                      canOperate,
                      approved: state === "APPROVED",
                      rewriting,
                      busy,
                      remaining: progress?.remaining_part_generations,
                      failureLimit,
                      limit: progress?.part_generation_limit,
                    })}
                  </small>
                )}
              {canOperate && state !== "APPROVED" && (
                <span className="merchant-script-part-actions">
                  {onRegeneratePart &&
                    block.segmentIndex !== undefined &&
                    canRegenerate(serverPart) && (
                      <button
                        type="button"
                        id={`regen-${productID}-${partIndex}`}
                        className={`studio-secondary-button${status.kind === "attention" ? " is-primary" : ""}`}
                        disabled={
                          locked || failureLimit || (progress?.remaining_part_generations ?? 1) <= 0
                        }
                        aria-describedby={`regen-reason-${productID}-${partIndex}`}
                        onClick={() => void regeneratePart(productID, block)}
                      >
                        {targetBusy ? "Đang tạo lại…" : "Tạo lại phần này"}
                      </button>
                    )}
                  <button
                    type="button"
                    className="studio-secondary-button is-icon"
                    disabled={locked || partIndex === 0}
                    aria-label="Đưa phần này lên trên"
                    onClick={() =>
                      edit(productID, (current) => swap(current, partIndex, partIndex - 1))
                    }
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="studio-secondary-button is-icon"
                    disabled={locked || partIndex === list.length - 1}
                    aria-label="Đưa phần này xuống dưới"
                    onClick={() =>
                      edit(productID, (current) => swap(current, partIndex, partIndex + 1))
                    }
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="studio-secondary-button is-remove"
                    disabled={locked || (list.length === 1 && !block.text)}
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
              {intentFor === `${productID}:${block.segmentIndex}` && (
                <div
                  className="merchant-script-intent"
                  role="group"
                  aria-label="Chọn ý cho phần này"
                >
                  <b>Phần này dùng để:</b>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => void regeneratePart(productID, block, "intro")}
                  >
                    Giới thiệu sản phẩm lần đầu
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => void regeneratePart(productID, block, "recap")}
                  >
                    Nhắc lại cho người mới vào xem
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      setIntentFor("");
                      setPartNotice("");
                      document
                        .getElementById(`script-part-${productID}-${partIndex}`)
                        ?.closest(".merchant-script-part")
                        ?.querySelector("textarea")
                        ?.focus();
                    }}
                  >
                    Tự sửa
                  </button>
                </div>
              )}
            </div>
          );
        };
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
            {flaggedIdx.length > 0 && (
              <div
                className="merchant-script-group is-attention"
                role="group"
                aria-label={`Cần xem (${flaggedIdx.length})`}
              >
                <b className="merchant-script-group-title">
                  <span aria-hidden="true">! </span>Cần xem ({flaggedIdx.length})
                </b>
                {flaggedIdx.map((index) => renderPart(list[index], index))}
              </div>
            )}
            {flaggedIdx.length > 0 && clearIdx.length > 0 ? (
              <details className="merchant-script-group">
                <summary>Không có cảnh báo ({clearIdx.length})</summary>
                {clearIdx.map((index) => renderPart(list[index], index))}
              </details>
            ) : (
              clearIdx.map((index) => renderPart(list[index], index))
            )}
            {canOperate && state !== "APPROVED" && list.length < MAX_PARTS && (
              <button
                type="button"
                className="studio-secondary-button"
                disabled={locked}
                onClick={() =>
                  edit(productID, (current) => [...current, { text: "", key: newLocalKey() }])
                }
              >
                Thêm phần
              </button>
            )}
            {failedPartIndexes.length > 0 && (
              <p className="merchant-script-fix-links">
                Cần sửa ở:{" "}
                {failedPartIndexes.map((index, position) => (
                  <span key={index}>
                    {position > 0 && ", "}
                    <button type="button" onClick={() => jumpToPart(productID, index)}>
                      {headingFor(index)}
                    </button>
                  </span>
                ))}
              </p>
            )}
            {generalViolations.length > 0 && (
              <div>
                <p>{warningsBlock ? "Cần sửa trước khi duyệt" : "Lỗi chung của sản phẩm"}</p>
                <ul
                  className="merchant-script-violations merchant-script-part-violations"
                  role="alert"
                  id={`violations-${productID}`}
                  tabIndex={-1}
                >
                  {generalViolations.map((violation, index) => (
                    <li key={index}>{gateViolationView(violation).text}</li>
                  ))}
                </ul>
              </div>
            )}
            {warningNote(generalWarnings)}
          </div>
        );
      })}
      {reviewNotice && (
        <p className="merchant-script-next" role="status" aria-live="polite">
          {reviewNotice}
        </p>
      )}
      {hasPlaceholder && !allApproved && (
        <p className="merchant-script-next" role="status">
          {PLACEHOLDER_HOLD}
        </p>
      )}
      <div className="studio-step-footer">
        {/* One main button at a time: save while there are unsaved edits, then check and approve. */}
        {dirty && !allApproved ? (
          <button
            type="button"
            className="studio-primary-button"
            onClick={() =>
              void save(
                draftBody().filter(
                  (d) =>
                    openIDs.includes(d.product_id) && d.display_text !== savedText(d.product_id),
                ),
              )
            }
            disabled={!canOperate || busy || rewriting}
          >
            Lưu bản nháp
          </button>
        ) : (
          !allApproved && (
            <button
              type="button"
              className="studio-primary-button"
              onClick={() => void checkAndApprove()}
              disabled={
                !canOperate ||
                busy ||
                rewriting ||
                empty.length > 0 ||
                hasPlaceholder ||
                openIDs.length === 0
              }
            >
              Kiểm tra và duyệt
            </button>
          )
        )}
        {canBulkApprove && bulk && (
          <button
            type="button"
            className="studio-secondary-button"
            onClick={() => {
              if (window.confirm(bulkApproveConfirmText(bulk)))
                void onApprove(bulk.productIDs, bulk.versionIDs);
            }}
            disabled={!canOperate || busy || rewriting}
          >
            {BULK_APPROVE_LABEL}
          </button>
        )}
        {allApproved &&
          (hasRuntime ? (
            <button
              type="button"
              className="studio-primary-button"
              onClick={() => void onBind()}
              disabled={!canOperate || busy || rewriting}
            >
              {BIND_LABEL}
            </button>
          ) : (
            <p className="merchant-script-approved" role="status">
              Đã duyệt xong
            </p>
          ))}
      </div>
      {/* Rarely needed, so kept out of the way of the main buttons. Restart is offered only while nothing
          is approved; once approved, editing goes through a fresh script that keeps the saved text. */}
      <details className="merchant-script-tech">
        <summary>Tùy chọn khác</summary>
        {approved.length > 0 ? (
          <button
            type="button"
            className="studio-secondary-button merchant-script-restart"
            onClick={() => refresh("Mở lại kịch bản đã duyệt để sửa?")}
            disabled={!canOperate || busy || rewriting || dirty || creatingBlocked}
          >
            Sửa lại kịch bản đã duyệt
          </button>
        ) : (
          <button
            type="button"
            className="studio-secondary-button merchant-script-restart"
            onClick={() => {
              if (window.confirm("Làm lại từ đầu? Kịch bản đang soạn sẽ bị bỏ.")) void onCreate();
            }}
            disabled={!canOperate || busy || rewriting || dirty || creatingBlocked}
          >
            Làm lại từ đầu
          </button>
        )}
        {dirty && <p>Hãy bấm “Lưu bản nháp” trước khi dùng các tùy chọn này.</p>}
      </details>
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
