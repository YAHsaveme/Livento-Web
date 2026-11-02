import { ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "../../api";
import {
  MAX_SOURCE_CHARS,
  NAME_HINT,
  OWNER_LABEL,
  RISK_CONFIRM_SENTENCE,
  RISK_LABEL,
  buildCommitBody,
  droppedSummary,
  hasNameHint,
  initialRows,
  intakeErrorMessage,
  isRisky,
  manualRow,
  ownerTouched,
  riskFlags,
  validateRows,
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
  onCommitted,
}: {
  tenantID: string;
  productID: string;
  existingClaims: number;
  disabled: boolean;
  onCommitted: (created: Created) => Promise<void> | void;
}) {
  const ids = useId();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<IntakeRow[] | null>(null);
  const [extract, setExtract] = useState<ExtractResult | null>(null);
  const [busy, setBusy] = useState<"" | "extract" | "commit">("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [tried, setTried] = useState(false);
  const manualCount = useRef(0);
  const results = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  // A different product is a different intake: nothing of the previous one may carry over.
  useEffect(() => {
    setText("");
    setRows(null);
    setExtract(null);
    setError("");
    setDone("");
    setTried(false);
  }, [productID, tenantID]);

  const check = rows ? validateRows(rows, existingClaims) : null;
  const tooLong = text.length > MAX_SOURCE_CHARS;
  const locked = disabled || busy !== "";

  async function runExtract() {
    if (locked || tooLong || text.trim() === "") return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy("extract");
    setError("");
    setDone("");
    try {
      const result = await api.extractProductIntake(tenantID, productID, text, controller.signal);
      if (controller.signal.aborted) return;
      setExtract(result);
      setRows(initialRows(result.facts));
      setTried(true);
      window.setTimeout(() => results.current?.focus(), 0);
    } catch (e) {
      if (!controller.signal.aborted) setError(intakeErrorMessage(e));
    } finally {
      if (!controller.signal.aborted) setBusy("");
    }
  }

  async function commit() {
    if (!rows || !check?.ok || locked) return;
    setBusy("commit");
    setError("");
    try {
      const result = await api.commitProductIntake(
        tenantID,
        productID,
        buildCommitBody(rows).facts,
      );
      await onCommitted(result.created);
      setDone(
        `Đã thêm ${result.created.length} ý (bỏ qua ${result.skipped_duplicates} ý trùng). Bạn có thể xem và sửa trong các mục bên dưới.`,
      );
      setRows(null);
      setExtract(null);
      setText("");
      setTried(false);
      window.setTimeout(() => status.current?.focus(), 0);
    } catch (e) {
      setError(intakeErrorMessage(e));
    } finally {
      setBusy("");
    }
  }

  const patch = (key: string, change: Partial<IntakeRow>) =>
    setRows((list) => (list ? list.map((r) => (r.key === key ? { ...r, ...change } : r)) : list));

  return (
    <details className="products-advanced" data-testid="product-intake">
      <summary>Dán mô tả để tự tách thông tin</summary>
      <div className="products-group">
        <p className="products-help">
          Dán mô tả, bảng giá hoặc nội dung trang bán hàng. Hệ thống đề xuất các ý, bạn tick ý đúng
          và sửa tự do. Chỉ ý đã tick mới được lưu cho người dẫn AI.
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
            <ul className="products-intake-list">
              {rows.map((row) => {
                const risky = isRisky(row.flags);
                const problem = check?.byRow[row.key];
                const rid = `${ids}-${row.key}`;
                return (
                  <li key={row.key} className="products-field">
                    <label>
                      <input
                        type="checkbox"
                        checked={row.checked}
                        disabled={locked}
                        onChange={(e) => patch(row.key, { checked: e.target.checked })}
                      />{" "}
                      Dùng ý này
                    </label>
                    <label htmlFor={`${rid}-type`}>Loại</label>
                    <select
                      id={`${rid}-type`}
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
                    <label htmlFor={`${rid}-text`}>Nội dung</label>
                    <input
                      id={`${rid}-text`}
                      value={row.text}
                      disabled={locked}
                      maxLength={600}
                      aria-invalid={Boolean(problem)}
                      aria-describedby={problem ? `${rid}-err` : undefined}
                      onChange={(e) => patch(row.key, { text: e.target.value })}
                    />
                    <div>
                      {ownerTouched(row) && (
                        <small className="products-notice">{OWNER_LABEL}</small>
                      )}{" "}
                      {hasNameHint(row.flags) && <small>{NAME_HINT}</small>}{" "}
                      {riskFlags(row.flags).map((f) => (
                        <strong key={f} className="products-notice danger">
                          {RISK_LABEL[f]}{" "}
                        </strong>
                      ))}
                    </div>
                    {row.evidence && (
                      <details>
                        <summary>Trích từ văn bản gốc</summary>
                        <blockquote>{row.evidence}</blockquote>
                      </details>
                    )}
                    {risky && (
                      <label className="products-confirm">
                        <input
                          type="checkbox"
                          checked={row.confirmed}
                          disabled={locked}
                          onChange={(e) => patch(row.key, { confirmed: e.target.checked })}
                        />
                        <span>{RISK_CONFIRM_SENTENCE}</span>
                      </label>
                    )}
                    {problem && (
                      <small id={`${rid}-err`} className="products-notice danger" role="alert">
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
            <div className="button-row">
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
