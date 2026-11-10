import type { AdminRevenueOrder } from "./contracts.ts";

// Contract: platform-admin-reports.openapi.yaml, POST /platform-admin/orders/{orderId}/cancel and /refund.
// A refund is only RECORDED here; the money goes back to the customer outside the system.

export const reasonMax = 200;
export const referenceMax = 120;
/** Second confirmation after REFUND_UNITS_ALREADY_USED needs a reason at least this long. */
export const usedUnitsReasonMin = 10;

export interface OrderPart {
  granted: number;
  /** null while the clawback has not finished. */
  recovered: number | null;
  unrecovered: number | null;
}
export interface OrderCancelResult {
  order_id: string;
  status: string;
  replayed: boolean;
}
export interface OrderRefundResult {
  order_id: string;
  state: "pending" | "refunded";
  amount_vnd: number;
  reason: string;
  provider_reference: string | null;
  completed_at: string | null;
  partial_clawback: boolean;
  minutes_ms: OrderPart;
  photo_units: OrderPart;
  video_units: OrderPart;
  replayed: boolean;
}
export type CancelBody = { reason: string };
export type RefundBody = {
  amount_vnd: number;
  reason: string;
  provider_reference?: string;
  acknowledge_used_units?: true;
};

export class OrderCommandError extends Error {
  public readonly status: number;
  public readonly code: string;
  constructor(status: number, code = "") {
    super("ORDER_COMMAND_FAILED");
    this.status = status;
    this.code = code;
  }
}

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const int = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const nullableInt = (v: unknown) => v === null || int(v);
const date = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));

/** The API only accepts canonical lowercase ids in the path. */
export function canonicalOrderId(id: string): string {
  const lower = id.trim().toLowerCase();
  if (!uuid.test(lower)) throw new OrderCommandError(400, "ORDER_COMMAND_INVALID");
  return lower;
}

function parsePart(v: unknown): OrderPart {
  if (!object(v) || !int(v.granted) || !nullableInt(v.recovered) || !nullableInt(v.unrecovered))
    throw new Error("INVALID_RESPONSE");
  return {
    granted: v.granted,
    recovered: v.recovered as number | null,
    unrecovered: v.unrecovered as number | null,
  };
}
// Unknown extra fields are tolerated; the fields this screen shows are checked strictly.
export function parseCancelResult(v: unknown): OrderCancelResult {
  if (
    !object(v) ||
    !uuid.test(String(v.order_id)) ||
    typeof v.status !== "string" ||
    typeof v.replayed !== "boolean"
  )
    throw new Error("INVALID_RESPONSE");
  return { order_id: v.order_id as string, status: v.status, replayed: v.replayed };
}
export function parseRefundResult(v: unknown): OrderRefundResult {
  if (
    !object(v) ||
    !uuid.test(String(v.order_id)) ||
    (v.state !== "pending" && v.state !== "refunded") ||
    !int(v.amount_vnd) ||
    typeof v.reason !== "string" ||
    !(v.provider_reference === null || typeof v.provider_reference === "string") ||
    !(v.completed_at === null || date(v.completed_at)) ||
    typeof v.partial_clawback !== "boolean" ||
    typeof v.replayed !== "boolean"
  )
    throw new Error("INVALID_RESPONSE");
  return {
    order_id: v.order_id as string,
    state: v.state,
    amount_vnd: v.amount_vnd,
    reason: v.reason,
    provider_reference: v.provider_reference as string | null,
    completed_at: v.completed_at as string | null,
    partial_clawback: v.partial_clawback,
    minutes_ms: parsePart(v.minutes_ms),
    photo_units: parsePart(v.photo_units),
    video_units: parsePart(v.video_units),
    replayed: v.replayed,
  };
}

// ---- which actions a row offers ----
export const canCancel = (o: Pick<AdminRevenueOrder, "status">) => o.status === "pending";
/** A refund still `pending` (clawback unfinished) can be resumed with the same command. */
export const canRefund = (o: Pick<AdminRevenueOrder, "status" | "refund_state">) =>
  o.status === "paid" && o.refund_state !== "refunded";
export const refundIsResume = (o: Pick<AdminRevenueOrder, "refund_state">) =>
  o.refund_state === "pending";

// ---- request building ----
const hasControl = (s: string) => /[\u0000-\u001f\u007f]/.test(s);
export function reasonProblem(reason: string, min = 1): string {
  const text = reason.trim();
  const length = Array.from(text).length;
  if (!text) return "Nhập lý do.";
  if (min > 1 && length < min) return `Lý do cần ít nhất ${min} ký tự.`;
  if (length > reasonMax) return `Lý do tối đa ${reasonMax} ký tự.`;
  if (hasControl(text)) return "Lý do không được chứa ký tự điều khiển.";
  return "";
}
export function referenceProblem(reference: string): string {
  const text = reference.trim();
  if (!text) return "";
  if (Array.from(text).length > referenceMax)
    return `Mã chuyển khoản tối đa ${referenceMax} ký tự.`;
  if (hasControl(text)) return "Mã chuyển khoản không được chứa ký tự điều khiển.";
  return "";
}
export const cancelBody = (reason: string): CancelBody => ({ reason: reason.trim() });
/** The amount is always the order amount: the API records full refunds only. */
export function refundBody(
  order: Pick<AdminRevenueOrder, "amount_vnd">,
  form: { reason: string; reference: string },
  acknowledgeUsedUnits = false,
): RefundBody {
  if (!Number.isSafeInteger(order.amount_vnd) || order.amount_vnd < 1)
    throw new OrderCommandError(400, "ORDER_COMMAND_INVALID");
  const reference = form.reference.trim();
  return {
    amount_vnd: order.amount_vnd,
    reason: form.reason.trim(),
    ...(reference ? { provider_reference: reference } : {}),
    ...(acknowledgeUsedUnits ? { acknowledge_used_units: true as const } : {}),
  };
}

// ---- error state logic ----
export const isUnitsUsed = (e: unknown) =>
  e instanceof OrderCommandError && e.status === 409 && e.code === "REFUND_UNITS_ALREADY_USED";
/** The same command can be sent again: the customer is live, or the wallet service was unreachable. */
export const isRetryable = (e: unknown) =>
  e instanceof OrderCommandError &&
  ((e.status === 409 && e.code === "TENANT_LIVE_SESSION_ACTIVE") ||
    (e.status === 503 && e.code === "REFUND_CLAWBACK_UNAVAILABLE"));
/** After these answers the refund is stored as pending on the server. */
export const refundRecordedPending = isRetryable;
/** A 2xx whose body could not be read: the server did act. */
export const answeredButUnreadable = (e: unknown) =>
  e instanceof OrderCommandError && e.status >= 200 && e.status < 300;

const messages: Record<string, string> = {
  ORDER_COMMANDS_UNAVAILABLE:
    "Tính năng hủy đơn và ghi nhận hoàn tiền chưa được bật hoặc tạm thời chưa sẵn sàng. Chưa có gì thay đổi.",
  ORDER_NOT_FOUND: "Không tìm thấy đơn này. Tải lại danh sách rồi thử lại.",
  ORDER_NOT_PENDING: "Đơn không còn ở trạng thái đang chờ nên không hủy được. Tải lại danh sách.",
  ORDER_NOT_PAID: "Đơn chưa thanh toán nên chưa ghi nhận hoàn tiền được. Tải lại danh sách.",
  ORDER_GRANT_UNSETTLED:
    "Đơn này chưa cộng xong phút và lượt cho khách. Xử lý việc cộng trước rồi mới hoàn tiền.",
  TENANT_LIVE_SESSION_ACTIVE:
    "Khách đang live hoặc còn phiên chưa chốt. Hoàn tiền đã được ghi nhận và đang chờ. Khi phiên live kết thúc, bấm thử lại cùng lệnh.",
  REFUND_CLAWBACK_UNAVAILABLE:
    "Hoàn tiền đã được ghi nhận nhưng chưa thu hồi được phút và lượt vì hệ thống ví tạm thời chưa sẵn sàng. Bấm thử lại cùng lệnh.",
  REFUND_AMOUNT_MUST_EQUAL_ORDER:
    "Số tiền hoàn phải đúng bằng số tiền của đơn. Tải lại danh sách rồi thử lại.",
  REFUND_UNITS_ALREADY_USED:
    "Khách đã dùng một phần phút hoặc lượt của đơn này nên hệ thống từ chối hoàn tiền.",
  REFUND_MEDIA_ORDER_OPEN:
    "Khách còn đơn ảnh hoặc video đang xử lý. Hoàn tất hoặc hủy đơn đó rồi thử lại.",
  ORDER_COMMAND_INVALID: "Thông tin chưa hợp lệ. Kiểm tra lý do và mã chuyển khoản.",
  PLATFORM_ADMIN_AUDIT_UNAVAILABLE:
    "Chưa ghi được nhật ký truy cập nên chưa thực hiện. Thử lại sau.",
  UNREADABLE_RESPONSE:
    "Máy chủ đã nhận lệnh nhưng câu trả lời không đọc được. Tải lại danh sách để xem kết quả.",
};
export function orderCommandErrorText(error: unknown): string {
  if (error instanceof OrderCommandError) {
    if (messages[error.code]) return messages[error.code];
    if (error.status === 401 || error.status === 403)
      return "Tài khoản này chưa có quyền hủy đơn hoặc ghi nhận hoàn tiền.";
    if (error.status === 404) return messages.ORDER_COMMANDS_UNAVAILABLE;
    if (error.status === 429)
      return "Thao tác quá nhanh (giới hạn ghi theo phút). Chờ một lát rồi thử lại.";
  }
  return "Chưa thực hiện được. Kiểm tra kết nối rồi thử lại; thao tác có thể chưa hoàn tất, hãy tải lại danh sách.";
}

// ---- keeping the list consistent ----
export type OrderPatch = Partial<
  Pick<AdminRevenueOrder, "status" | "refund_state" | "refund_amount_vnd">
>;
export const cancelPatch = (r: OrderCancelResult): OrderPatch =>
  r.status === "cancelled" ? { status: "cancelled" } : {};
export const refundPatch = (state: "pending" | "refunded", amount: number): OrderPatch => ({
  refund_state: state,
  refund_amount_vnd: amount,
});
export function applyPatches(
  rows: AdminRevenueOrder[],
  patches: Record<string, OrderPatch>,
): AdminRevenueOrder[] {
  return rows.map((row) => (patches[row.order_id] ? { ...row, ...patches[row.order_id] } : row));
}

// ---- result summary ----
const number = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
const minutes = (ms: number) => number(ms / 60000);
export interface PartLine {
  label: string;
  text: string;
  /** True when some of this part could not be recovered or is still unknown. */
  short: boolean;
}
function line(
  label: string,
  unit: string,
  part: OrderPart,
  format: (n: number) => string,
): PartLine {
  if (part.recovered === null)
    return {
      label,
      text: `chưa thu hồi xong (đã cộng ${format(part.granted)} ${unit})`,
      short: true,
    };
  const left = part.unrecovered ?? 0;
  return {
    label,
    text:
      `thu hồi ${format(part.recovered)}/${format(part.granted)} ${unit}` +
      (left > 0 ? `, chưa thu hồi ${format(left)} ${unit}` : ""),
    short: left > 0,
  };
}
export function refundLines(result: OrderRefundResult): PartLine[] {
  return [
    line("Phút live", "phút", result.minutes_ms, minutes),
    line("Lượt ảnh", "lượt", result.photo_units, number),
    line("Lượt video", "lượt", result.video_units, number),
  ];
}
