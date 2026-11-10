import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AdminRevenueOrder } from "../contracts";
import { vnd } from "../components/metricFormatting";
import type { OrderCommandsApi } from "../orderCommandsApi";
import {
  cancelBody,
  cancelPatch,
  isRetryable,
  isUnitsUsed,
  orderCommandErrorText,
  reasonMax,
  reasonProblem,
  referenceMax,
  referenceProblem,
  refundBody,
  refundIsResume,
  refundLines,
  refundPatch,
  refundRecordedPending,
  usedUnitsReasonMin,
  type CancelBody,
  type OrderCancelResult,
  type OrderPatch,
  type OrderRefundResult,
  type RefundBody,
} from "../orderCommandsContracts";
import { Modal } from "./PlansView";

export type OrderCommandKind = "cancel" | "refund";
type Phase = "form" | "used" | "result";

/** Confirm dialog for cancelling an unpaid order or recording the refund of a paid one. */
export function OrderCommandDialog({
  api,
  order,
  kind,
  onClose,
  onApplied,
}: {
  api: OrderCommandsApi;
  order: AdminRevenueOrder;
  kind: OrderCommandKind;
  onClose: () => void;
  /** The server changed the order: update the row now (the list reloads in the background). */
  onApplied: (orderId: string, patch: OrderPatch) => void;
}) {
  const inFlight = useRef(false);
  /** The last request sent, kept so "Thử lại cùng lệnh" resends exactly the same body. */
  const lastBody = useRef<CancelBody | RefundBody | null>(null);
  const [phase, setPhase] = useState<Phase>("form");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [usedReason, setUsedReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);
  const [cancelResult, setCancelResult] = useState<OrderCancelResult | null>(null);
  const [refundResult, setRefundResult] = useState<OrderRefundResult | null>(null);
  const headingFocus = useRef<HTMLParagraphElement>(null);
  const isCancel = kind === "cancel";
  const resume = !isCancel && refundIsResume(order);

  // Move focus to the new content when the dialog switches screen.
  useEffect(() => {
    if (phase !== "form") headingFocus.current?.focus();
  }, [phase]);

  const reasonError = reasonProblem(reason);
  const referenceError = referenceProblem(reference);
  const usedReasonError = reasonProblem(usedReason, usedUnitsReasonMin);
  const amountOk = Number.isSafeInteger(order.amount_vnd) && order.amount_vnd >= 1;

  async function send(body: CancelBody | RefundBody) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    lastBody.current = body;
    try {
      if (isCancel) {
        const result = await api.cancel(order.order_id, body as CancelBody);
        setCancelResult(result);
        onApplied(order.order_id, cancelPatch(result));
      } else {
        const result = await api.refund(order.order_id, body as RefundBody);
        setRefundResult(result);
        onApplied(order.order_id, refundPatch(result.state, result.amount_vnd));
      }
      setPhase("result");
    } catch (e) {
      if (!isCancel && isUnitsUsed(e) && !(body as RefundBody).acknowledge_used_units) {
        setUsedReason(body.reason);
        setPhase("used");
      } else {
        // The refund is stored as pending on the server in these two cases: show it on the row.
        if (!isCancel && refundRecordedPending(e))
          onApplied(order.order_id, refundPatch("pending", order.amount_vnd));
        setError(e);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (busy || reasonError || (!isCancel && (referenceError || !amountOk))) return;
    void send(isCancel ? cancelBody(reason) : refundBody(order, { reason, reference }));
  }
  function submitUsed(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (busy || usedReasonError || !acknowledged) return;
    void send(refundBody(order, { reason: usedReason, reference }, true));
  }
  function retrySame() {
    if (busy || !lastBody.current) return;
    void send(lastBody.current);
  }

  const title =
    phase === "result"
      ? isCancel
        ? "Kết quả hủy đơn"
        : "Kết quả ghi nhận hoàn tiền"
      : phase === "used"
        ? "Khách đã dùng phút hoặc lượt của đơn này"
        : isCancel
          ? "Hủy đơn chưa thanh toán"
          : resume
            ? "Tiếp tục hoàn tiền đã ghi nhận"
            : "Ghi nhận hoàn tiền";
  const orderLine = (
    <p className="platform-admin__wrap-text">
      Đơn {order.plan_code} · {vnd(order.amount_vnd)} ·{" "}
      {order.workspace_name ?? "Chưa có tên cửa hàng"}
      <br />
      Mã đơn: {order.order_id}
    </p>
  );
  const errorBlock = error ? (
    <div role="alert" className="platform-admin__error">
      <p>{orderCommandErrorText(error)}</p>
      {isRetryable(error) ? (
        <button type="button" onClick={retrySame} disabled={busy}>
          {busy ? "Đang gửi…" : "Thử lại cùng lệnh"}
        </button>
      ) : null}
    </div>
  ) : null;
  const closeButton = (label: string) => (
    <button type="button" className="platform-admin__ghost" onClick={onClose} disabled={busy}>
      {label}
    </button>
  );

  return (
    <Modal id="order-command-title" title={title} onClose={onClose} locked={busy}>
      {phase === "result" ? (
        <div>
          <p ref={headingFocus} tabIndex={-1} role="status" className="platform-admin__wrap-text">
            {isCancel
              ? cancelResult?.replayed
                ? "Đơn này đã được hủy trước đó."
                : "Đã hủy đơn. Nếu khách vẫn thanh toán đường dẫn cũ, đơn sẽ được ghi nhận bình thường."
              : refundResult?.replayed
                ? "Hoàn tiền này đã được ghi nhận trước đó; đây là bản ghi đã lưu."
                : refundResult?.state === "refunded"
                  ? "Đã ghi nhận hoàn tiền."
                  : "Đã ghi nhận hoàn tiền, đang chờ thu hồi phút và lượt."}
          </p>
          {refundResult ? (
            <>
              <p>Số tiền ghi nhận: {vnd(refundResult.amount_vnd)}</p>
              <ul aria-label="Phút và lượt đã thu hồi">
                {refundLines(refundResult).map((part) => (
                  <li key={part.label}>
                    <strong>{part.label}:</strong> {part.text}
                  </li>
                ))}
              </ul>
              {refundResult.partial_clawback ? (
                <p role="note">
                  Thu hồi một phần: phần phút hoặc lượt khách đã dùng hoặc đã hết hạn không lấy lại
                  được.
                </p>
              ) : null}
              <p role="note">
                Hệ thống chỉ ghi nhận. Tiền phải được chuyển cho khách ngoài hệ thống.
              </p>
              {refundResult.state === "pending" ? (
                <div className="platform-admin__dialog-actions">
                  <button type="button" onClick={retrySame} disabled={busy}>
                    {busy ? "Đang gửi…" : "Thử lại cùng lệnh"}
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
          {errorBlock}
          <div className="platform-admin__dialog-actions">{closeButton("Đóng")}</div>
        </div>
      ) : phase === "used" ? (
        <form onSubmit={submitUsed} aria-busy={busy} noValidate>
          {orderLine}
          <p ref={headingFocus} tabIndex={-1} role="alert">
            Khách đã dùng một phần phút live, lượt ảnh hoặc lượt video của đơn này. Nếu vẫn ghi nhận
            hoàn tiền, phần đã dùng sẽ không thu hồi được và khách vẫn giữ phần đó.
          </p>
          <label htmlFor="order-used-reason">
            Lý do ghi nhận khi đã dùng (ít nhất {usedUnitsReasonMin} ký tự)
          </label>
          <textarea
            id="order-used-reason"
            rows={3}
            value={usedReason}
            maxLength={reasonMax}
            disabled={busy}
            aria-invalid={touched && Boolean(usedReasonError)}
            aria-describedby="order-used-reason-error"
            onChange={(event) => setUsedReason(event.target.value)}
          />
          <span
            id="order-used-reason-error"
            role={touched && usedReasonError ? "alert" : undefined}
          >
            {touched ? usedReasonError : ""}
          </span>
          <label className="platform-admin__checkbox" htmlFor="order-used-ack">
            <input
              id="order-used-ack"
              type="checkbox"
              checked={acknowledged}
              disabled={busy}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            Tôi hiểu khách đã dùng một phần và vẫn muốn ghi nhận hoàn tiền.
          </label>
          {touched && !acknowledged ? (
            <p role="alert" className="platform-admin__error">
              Cần tick xác nhận trước khi gửi.
            </p>
          ) : null}
          {errorBlock}
          <div className="platform-admin__dialog-actions">
            <button type="submit" disabled={busy}>
              {busy ? "Đang gửi…" : "Xác nhận ghi nhận hoàn tiền"}
            </button>
            {closeButton("Không ghi nhận")}
          </div>
        </form>
      ) : (
        <form onSubmit={submit} aria-busy={busy} noValidate>
          {orderLine}
          {isCancel ? (
            <p>
              Chỉ hủy được đơn chưa thanh toán. Nếu khách vẫn thanh toán đường dẫn cũ sau đó, đơn sẽ
              được ghi nhận là thanh toán sau hết hạn.
            </p>
          ) : (
            <p role="note" className="platform-admin__warning">
              Hệ thống chỉ ghi nhận. Tiền phải được chuyển cho khách ngoài hệ thống.
            </p>
          )}
          {resume ? (
            <p>
              Hoàn tiền của đơn này đã được ghi nhận nhưng chưa thu hồi xong phút và lượt. Gửi lại
              để tiếp tục; hệ thống giữ nguyên bản ghi đầu tiên.
            </p>
          ) : null}
          {!isCancel ? (
            <label htmlFor="order-refund-amount">
              Số tiền hoàn (cố định bằng số tiền của đơn)
              <input
                id="order-refund-amount"
                value={vnd(order.amount_vnd)}
                readOnly
                aria-readonly="true"
              />
            </label>
          ) : null}
          <label htmlFor="order-command-reason">Lý do (bắt buộc, tối đa {reasonMax} ký tự)</label>
          <textarea
            id="order-command-reason"
            rows={3}
            value={reason}
            maxLength={reasonMax}
            disabled={busy}
            autoFocus
            aria-invalid={touched && Boolean(reasonError)}
            aria-describedby="order-command-reason-error"
            onChange={(event) => setReason(event.target.value)}
          />
          <span id="order-command-reason-error" role={touched && reasonError ? "alert" : undefined}>
            {touched ? reasonError : ""}
          </span>
          {!isCancel ? (
            <>
              <label htmlFor="order-refund-reference">
                Mã chuyển khoản ngân hàng (không bắt buộc, tối đa {referenceMax} ký tự)
              </label>
              <input
                id="order-refund-reference"
                value={reference}
                maxLength={referenceMax}
                disabled={busy}
                autoComplete="off"
                aria-invalid={touched && Boolean(referenceError)}
                onChange={(event) => setReference(event.target.value)}
              />
              {touched && referenceError ? <span role="alert">{referenceError}</span> : null}
              {!amountOk ? (
                <p role="alert" className="platform-admin__error">
                  Số tiền của đơn không hợp lệ nên chưa ghi nhận hoàn tiền được.
                </p>
              ) : null}
            </>
          ) : null}
          {errorBlock}
          <div className="platform-admin__dialog-actions">
            <button type="submit" disabled={busy}>
              {busy
                ? "Đang gửi…"
                : isCancel
                  ? "Xác nhận hủy đơn"
                  : resume
                    ? "Tiếp tục hoàn tiền"
                    : "Ghi nhận hoàn tiền"}
            </button>
            {closeButton("Không thực hiện")}
          </div>
        </form>
      )}
    </Modal>
  );
}
