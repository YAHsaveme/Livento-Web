import { ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "../../api";
import {
  MAX_SOURCE_CHARS,
  NAME_HINT,
  OTHER_PRODUCT_LABEL,
  OWNER_LABEL,
  RISK_CONFIRM_SENTENCE,
  RISK_LABEL,
  applyRowChange,
  buildCommitBody,
  claimTextRejection,
  confirmCommitRisk,
  droppedSummary,
  hasNameHint,
  initialRows,
  intakeErrorMessage,
  isOtherProduct,
  isRisky,
  manualRow,
  ownerTouched,
  riskFlags,
  riskIndexes,
  validateRows,
  withRiskConfirmation,
  type CommitResult,
  type ExtractResult,
  type IntakeRow,
} from "../../features/product-intake/adapter";
import { allProductFields } from "../../features/products/productFields";
import { ActionButton } from "../common";

type Created = CommitResult["created"];

// Paste a free-form description, the system proposes facts, the owner ticks and edits. Nothing is
// saved until "Lưu các ý đã tick"; only ticked facts become approved claims, and a risky one needs
// its own confirmation. Stateless on purpose: no draft survives a reload.
export function ProductIntakePanel({
  tenantID,
  productID,
  existingClaims,
  disabled,
  ensureProduct,
  onCommitted,
  onBusyChange,
}: {
  tenantID: string;
  productID: string;
  existingClaims: number;
  disabled: boolean;
  // "" while the product is not saved yet: returns the id of the minimal draft it just saved ("" if it could not).
  ensureProduct: () => Promise<string>;
  onCommitted: (created: Created) => Promise<void> | void;
  // The editor locks Đóng and Lưu while an extract or a commit is in flight.
  onBusyChange?: (busy: boolean) => void;
}) {
  const ids = useId();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<IntakeRow[] | null>(null);
  const [extract, setExtract] = useState<ExtractResult | null>(null);
  const [busy, setBusy] = useState<"" | "extract" | "commit">("");
  const [error, setError] = useState("");
  const [commitError, setCommitError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState("");
  const [tried, setTried] = useState(false);
  // Open by default and remembered while the form is being filled in.
  const [open, setOpen] = useState(true);
  const manualCount = useRef(0);
  const results = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const abort = useRef<AbortController | null>(null);
  const submitting = useRef(false);
  // The product the pasted text belongs to; set once a draft was saved from here.
  const resolvedID = useRef("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
    };
  }, []);
  useEffect(() => {
    onBusyChange?.(busy !== "");
  }, [busy, onBusyChange]);
  // A different product is a different intake: nothing of the previous one may carry over. Going from
  // "not saved yet" to the draft just saved (the parent re-renders with the new id while the extract is
  // still waiting for it) is the same intake: the pasted text and the running extract must survive.
  const previousID = useRef(productID);
  useEffect(() => {
    const before = previousID.current;
    previousID.current = productID;
    if (before === "" && productID !== "") return;
    resolvedID.current = "";
    abort.current?.abort();
    submitting.current = false;
    setBusy("");
    setText("");
    setRows(null);
    setExtract(null);
    setError("");
    setCommitError("");
    setFieldErrors({});
    setDone("");
    setTried(false);
  }, [productID, tenantID]);

  const check = rows ? validateRows(rows, existingClaims) : null;
  const tooLong = text.length > MAX_SOURCE_CHARS;
  const locked = disabled || busy !== "";

  async function runExtract() {
    if (locked || submitting.current || tooLong || text.trim() === "") return;
    submitting.current = true;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy("extract");
    setError("");
    setCommitError("");
    setFieldErrors({});
    setDone("");
    try {
      let id = productID || resolvedID.current;
      if (!id) {
        // The parent shows its own message (draft saved, or what is missing); nothing is lost on failure.
        id = await ensureProduct();
        if (!id) return;
        resolvedID.current = id;
      }
      const result = await api.extractProductIntake(tenantID, id, text, controller.signal);
      if (controller.signal.aborted) return;
      setExtract(result);
      setRows(initialRows(result.facts));
      setTried(true);
      window.setTimeout(() => results.current?.focus(), 0);
    } catch (e) {
      if (!controller.signal.aborted) setError(intakeErrorMessage(e));
    } finally {
      submitting.current = false;
      if (!controller.signal.aborted && mounted.current) setBusy("");
    }
  }

  async function commit() {
    if (!rows || !check?.ok || locked || submitting.current) return;
    submitting.current = true;
    setBusy("commit");
    setCommitError("");
    setFieldErrors({});
    const targetID = productID || resolvedID.current;
    const { facts } = buildCommitBody(rows);
    const submitted = rows.filter((row) => row.checked);
    try {
      const { value: result } = await withRiskConfirmation((confirmed, rejection) =>
        api.commitProductIntake(
          tenantID,
          targetID,
          confirmed ? confirmCommitRisk(facts, rejection) : facts,
        ),
      );
      // The editor may have been closed or switched meanwhile: never reopen or update it then.
      if (!mounted.current) return;
      await onCommitted(result.created);
      if (!mounted.current) return;
      setDone(
        [
          `Đã thêm ${result.created.length} ý (bỏ qua ${result.skipped_duplicates} ý trùng). Bạn có thể xem và sửa trong các mục bên dưới.`,
          ...(result.warnings || []).map((w) => `Nên xem lại: ${w}`),
        ].join(" "),
      );
      setRows(null);
      setExtract(null);
      setText("");
      setTried(false);
      window.setTimeout(() => status.current?.focus(), 0);
    } catch (e) {
      if (!mounted.current) return;
      const refusal = claimTextRejection(e);
      const affected = riskIndexes(e).flatMap((index) => submitted[index] ?? []);
      if (refusal && (affected.length || submitted.length === 1)) {
        const rejectedRows = affected.length ? affected : submitted;
        setFieldErrors(Object.fromEntries(rejectedRows.map((row) => [row.key, refusal])));
      } else {
        setCommitError(intakeErrorMessage(e));
      }
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy("");
    }
  }

  const patch = (key: string, change: Partial<IntakeRow>) => {
    setFieldErrors((current) => ({ ...current, [key]: "" }));
    setRows((list) =>
      list ? list.map((r) => (r.key === key ? applyRowChange(r, change) : r)) : list,
    );
  };

  return (
    <details
      className="products-advanced products-intake-feature"
      data-testid="product-intake"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <Sparkles size={18} aria-hidden="true" />
        <span>
          <strong>Dán mô tả để tự tách thông tin</strong>
          <small>Nhanh nhất: dán một lần, hệ thống tự điền các thông tin sản phẩm cho bạn.</small>
        </span>
        <b className="products-intake-badge">Khuyên dùng</b>
      </summary>
      <div className="products-group">
        <p className="products-help">
          Dán mô tả của MỘT sản phẩm (không dán cả bảng giá nhiều sản phẩm). Hệ thống đề xuất các ý,
          bạn tick ý đúng và sửa tự do. Chỉ ý đã tick mới được lưu cho người dẫn AI.
          {productID === "" &&
            " Chưa lưu sản phẩm? Điền tên và giá ở trên, hệ thống sẽ tự lưu bản nháp khi bạn bấm Tách thông tin."}
        </p>
        <label className="products-field" htmlFor={`${ids}-src`}>
          <strong>Văn bản gốc</strong>
        </label>
        <textarea
          id={`${ids}-src`}
          rows={6}
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          aria-describedby={`${ids}-count`}
          aria-invalid={tooLong}
          placeholder="Dán văn bản ở đây"
        />
        <small id={`${ids}-count`} className={tooLong ? "products-notice danger" : undefined}>
          {text.length.toLocaleString("vi-VN")}/{MAX_SOURCE_CHARS.toLocaleString("vi-VN")} ký tự
          {tooLong ? ". Dài quá, hãy dán ngắn hơn." : ""}
        </small>
        <div className="button-row">
          <ActionButton
            icon={Sparkles}
            label="Tách thông tin"
            busy={busy === "extract"}
            disabled={locked || tooLong || text.trim() === ""}
            onClick={() => void runExtract()}
          />
        </div>
        {error && (
          <p className="products-notice danger" role="alert">
            {error}
          </p>
        )}
        {done && (
          <p ref={status} tabIndex={-1} className="products-help" role="status">
            {done}
          </p>
        )}

        {rows && extract && (
          <div ref={results} tabIndex={-1} aria-label="Các ý đề xuất">
            <p className="products-help" role="status">
              {rows.length > 0
                ? `Tìm thấy ${rows.length} ý. Ý nhạy cảm (đỏ) chưa được tick sẵn.`
                : tried
                  ? "Chưa tách được ý nào từ văn bản này. Bạn có thể thêm ý thủ công."
                  : ""}{" "}
              {droppedSummary(extract)}
            </p>
            {extract.warnings.map((w) => (
              <p key={w.code + w.facts.join(",")} className="products-notice warn" role="status">
                <strong>Nên xem lại: </strong>
                {w.message}
              </p>
            ))}
            {commitError && (
              <p className="products-notice danger" role="alert">
                {commitError}
              </p>
            )}
            <ul className="products-intake-list" aria-label="Danh sách ý đề xuất">
              {rows.map((row) => {
                const risky = isRisky(row.flags);
                const other = isOtherProduct(row.flags);
                const factIndex = Number(row.key.slice(1).split("-")[0]);
                const conflict =
                  !row.manual &&
                  extract.warnings.some(
                    (w) => w.code === "policy_period_conflict" && w.facts.includes(factIndex),
                  );
                const problem = check?.byRow[row.key] || fieldErrors[row.key];
                const rid = `${ids}-${row.key}`;
                return (
                  <li
                    key={row.key}
                    className={`intake-row${row.checked ? " is-checked" : ""}${risky ? " is-risky" : ""}`}
                  >
                    <div className="intake-row-head">
                      <label className="intake-use">
                        <input
                          type="checkbox"
                          checked={row.checked}
                          disabled={locked}
                          aria-label={`Dùng ý này: ${row.text.trim() || "ý mới"}`}
                          onChange={(e) => patch(row.key, { checked: e.target.checked })}
                        />
                        <span>Dùng ý này</span>
                      </label>
                      <select
                        id={`${rid}-type`}
                        className="intake-type"
                        aria-label="Nhóm thông tin"
                        value={row.type}
                        disabled={locked}
                        onChange={(e) => patch(row.key, { type: e.target.value })}
                      >
                        {allProductFields.map((f) => (
                          <option key={f.type} value={f.type}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      id={`${rid}-text`}
                      className="intake-text"
                      rows={2}
                      aria-label="Nội dung"
                      value={row.text}
                      disabled={locked}
                      maxLength={600}
                      aria-invalid={Boolean(problem)}
                      aria-describedby={problem ? `${rid}-err` : undefined}
                      onChange={(e) => patch(row.key, { text: e.target.value })}
                    />
                    {(ownerTouched(row) ||
                      hasNameHint(row.flags) ||
                      risky ||
                      conflict ||
                      other) && (
                      <div className="intake-chips">
                        {ownerTouched(row) && <span className="intake-chip">{OWNER_LABEL}</span>}
                        {hasNameHint(row.flags) && <span className="intake-chip">{NAME_HINT}</span>}
                        {other && <span className="intake-chip warn">{OTHER_PRODUCT_LABEL}</span>}
                        {conflict && (
                          <span className="intake-chip warn">Cần kiểm tra thời hạn</span>
                        )}
                        {riskFlags(row.flags).map((f) => (
                          <span key={f} className="intake-chip risk">
                            {RISK_LABEL[f]}
                          </span>
                        ))}
                      </div>
                    )}
                    {row.evidence && (
                      <details className="intake-evidence">
                        <summary>Trích từ văn bản gốc</summary>
                        <blockquote>{row.evidence}</blockquote>
                      </details>
                    )}
                    {risky && (
                      <label className="intake-confirm">
                        <input
                          type="checkbox"
                          checked={row.confirmed}
                          disabled={locked}
                          onChange={(e) => patch(row.key, { confirmed: e.target.checked })}
                        />
                        <span>{RISK_CONFIRM_SENTENCE}</span>
                      </label>
                    )}
                    {risky && row.confirmReset && !row.confirmed && (
                      <small role="status">Bạn vừa sửa ý này nên cần xác nhận lại.</small>
                    )}
                    {problem && (
                      <small id={`${rid}-err`} className="intake-error" role="alert">
                        {problem}
                      </small>
                    )}
                    {row.manual && (
                      <button
                        type="button"
                        className="products-link"
                        disabled={locked}
                        onClick={() => setRows((l) => (l ? l.filter((r) => r.key !== row.key) : l))}
                      >
                        Xóa ý này
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="button-row intake-footer">
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  setRows((l) => [...(l || []), manualRow(`m${(manualCount.current += 1)}`)])
                }
              >
                Thêm ý khác
              </button>
              <ActionButton
                icon={ShieldCheck}
                label="Lưu các ý đã tick"
                busy={busy === "commit"}
                disabled={locked || !check?.ok}
                onClick={() => void commit()}
              />
            </div>
            {check && !check.ok && check.global && <small role="status">{check.global}</small>}
          </div>
        )}
      </div>
    </details>
  );
}
