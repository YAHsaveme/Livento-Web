import { isAdminTimestamp } from "./contracts.ts";
import { creditUUID } from "./creditContracts.ts";

// Contract: platform-admin-media-orders.openapi.yaml (the team side of customer-media-orders).
export const mediaOrderStatuses = [
  "new",
  "in_progress",
  "needs_info",
  "delivered",
  "redo_in_progress",
  "refunded",
  "cancelled",
] as const;
export type MediaOrderStatus = (typeof mediaOrderStatuses)[number];
export const mediaStatusLabels: Record<MediaOrderStatus, string> = {
  new: "Mới",
  in_progress: "Đang làm",
  needs_info: "Cần bổ sung",
  delivered: "Đã giao",
  redo_in_progress: "Đang làm lại",
  refunded: "Đã hoàn lượt",
  cancelled: "Đã hủy",
};
export const mediaTypeLabels = { photo: "Ảnh", video: "Video" } as const;
export const fixReasonLabels: Record<string, string> = {
  product_shape_or_color: "Sai hình dáng hoặc màu sản phẩm",
  text_logo_wrong: "Sai chữ, logo hoặc nhãn",
  image_defect: "Lỗi kỹ thuật hình ảnh",
  not_per_form: "Không đúng thông tin trong form",
  file_broken: "File hỏng hoặc không mở được",
};

export interface MediaFile {
  id: string;
  role: "input" | "result";
  file_name: string;
  content_type: string;
  size_bytes: number;
  status: "ready" | "deleting" | "deleted";
}
export interface MediaFix {
  reason: string;
  file_ids: string[];
  note: string;
  status: "requested" | "accepted" | "rejected";
  decision_reason: string | null;
}
export interface MediaHistory {
  type: string;
  created_at: string;
  actor_kind: string;
  /** The customer text of an info_replied event (plain text, at most 2000 characters). */
  message: string;
}
export interface TeamOrder {
  id: string;
  code: string;
  order_type: "photo" | "video";
  quantity: number;
  units_charged: number;
  unit_kind: "photo" | "video";
  status: MediaOrderStatus;
  form: Record<string, unknown>;
  tenant_id: string;
  assignee: string | null;
  info_request: string | null;
  delivery_note: string | null;
  delivered_at: string | null;
  fix_deadline: string | null;
  files_expire_at: string | null;
  refund_reason: string | null;
  /** pending: the units are not back yet and the server retries; done: returned. */
  refund_state: "pending" | "done" | null;
  created_at: string;
  files: MediaFile[];
  fix_request: MediaFix | null;
  history: MediaHistory[];
}
export interface TeamOrderPage {
  orders: TeamOrder[];
  limit: number;
  offset: number;
  has_more: boolean;
}

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const textOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const time = (v: unknown): string | null => (isAdminTimestamp(v) ? v : null);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T => {
  if (!list.includes(v as T)) throw Error("INVALID_MEDIA_ORDER");
  return v as T;
};

function parseFile(v: unknown): MediaFile {
  if (!object(v) || !Number.isSafeInteger(v.size_bytes)) throw Error("INVALID_MEDIA_ORDER");
  return {
    id: creditUUID(v.id),
    role: oneOf(["input", "result"], v.role),
    file_name: text(v.file_name),
    content_type: text(v.content_type),
    size_bytes: v.size_bytes as number,
    status: oneOf(["ready", "deleting", "deleted"], v.status),
  };
}
function parseFix(v: unknown): MediaFix | null {
  if (!object(v)) return null;
  return {
    reason: text(v.reason),
    file_ids: Array.isArray(v.file_ids) ? v.file_ids.filter((x) => typeof x === "string") : [],
    note: text(v.note),
    status: oneOf(["requested", "accepted", "rejected"], v.status),
    decision_reason: textOrNull(v.decision_reason),
  };
}
export function parseTeamOrder(v: unknown): TeamOrder {
  if (
    !object(v) ||
    !object(v.form) ||
    !Number.isSafeInteger(v.quantity) ||
    !Number.isSafeInteger(v.units_charged) ||
    !isAdminTimestamp(v.created_at)
  )
    throw Error("INVALID_MEDIA_ORDER");
  // Project only what the team screen shows; the customer's user id and operator ids stay out.
  return {
    id: creditUUID(v.id),
    code: text(v.code),
    order_type: oneOf(["photo", "video"], v.order_type),
    quantity: v.quantity as number,
    units_charged: v.units_charged as number,
    unit_kind: oneOf(["photo", "video"], v.unit_kind),
    status: oneOf(mediaOrderStatuses, v.status),
    form: v.form,
    tenant_id: creditUUID(v.tenant_id),
    assignee: textOrNull(v.assignee),
    info_request: textOrNull(v.info_request),
    delivery_note: textOrNull(v.delivery_note),
    delivered_at: time(v.delivered_at),
    fix_deadline: time(v.fix_deadline),
    files_expire_at: time(v.files_expire_at),
    refund_reason: textOrNull(v.refund_reason),
    refund_state: v.refund_state === "pending" || v.refund_state === "done" ? v.refund_state : null,
    created_at: v.created_at,
    files: Array.isArray(v.files) ? v.files.map(parseFile) : [],
    fix_request: parseFix(v.fix_request),
    history: Array.isArray(v.history)
      ? v.history.filter(object).map((h) => ({
          type: text(h.type),
          created_at: text(h.created_at),
          actor_kind: text(h.actor_kind),
          message: object(h.detail)
            ? Array.from(text(h.detail.message)).slice(0, 2000).join("")
            : "",
        }))
      : [],
  };
}
/** The owner's envelope: `{success:true, data}`. */
export function parseTeamOrderEnvelope(v: unknown): TeamOrder {
  if (!object(v) || v.success !== true) throw Error("INVALID_MEDIA_ORDER");
  return parseTeamOrder(v.data);
}
export function parseTeamOrderPage(v: unknown): TeamOrderPage {
  if (!object(v) || v.success !== true || !object(v.data) || !Array.isArray(v.data.orders))
    throw Error("INVALID_MEDIA_ORDER");
  const d = v.data,
    orders: unknown[] = v.data.orders;
  if (!Number.isSafeInteger(d.limit) || !Number.isSafeInteger(d.offset))
    throw Error("INVALID_MEDIA_ORDER");
  return {
    orders: orders.map(parseTeamOrder),
    limit: d.limit as number,
    offset: d.offset as number,
    has_more: d.has_more === true,
  };
}

/** What the team may try in each status. The server stays the authority and answers 409 otherwise. */
export function orderActions(order: TeamOrder) {
  const working = order.status === "in_progress" || order.status === "redo_in_progress";
  return {
    claim: order.status === "new",
    upload: working,
    needsInfo: working,
    deliver: working,
    decideFix: order.status === "delivered" && order.fix_request?.status === "requested",
    // The API refunds open and delivered orders, or replays a refund that is still pending on a refunded order.
    refund:
      order.status === "refunded" ? order.refund_state === "pending" : order.status !== "cancelled",
    refundWaiting: order.status === "cancelled" && order.refund_state === "pending",
  };
}

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const limits = {
  photo: { types: photoTypes, bytes: 25 << 20, text: "jpg, png hoặc webp, tối đa 25 MB" },
  video: { types: ["video/mp4"], bytes: 300 << 20, text: "mp4, tối đa 300 MB" },
};
/** The result-file rule of an order type; "" when the file fits. */
export function resultFileProblem(
  type: TeamOrder["order_type"],
  file: { name: string; type: string; size: number },
): string {
  const rule = limits[type];
  if (!rule.types.includes(file.type) || file.size < 1 || file.size > rule.bytes)
    return `${file.name}: đơn ${mediaTypeLabels[type].toLowerCase()} chỉ nhận ${rule.text}.`;
  return "";
}

export const formFieldLabels: Record<string, string> = {
  product_name: "Tên sản phẩm",
  product_type: "Loại sản phẩm",
  purpose: "Mục đích sử dụng",
  aspect_ratio: "Tỷ lệ khung",
  style_notes: "Phong cách mong muốn",
  must_keep_notes: "Chữ, logo, chi tiết phải giữ nguyên",
  must_avoid_notes: "Điều không được làm",
  reference_urls: "Đường dẫn tham khảo",
  key_message: "Thông điệp chính",
  voiceover_or_text: "Lời thoại hoặc chữ chèn",
  cta: "Lời kêu gọi hành động",
};
export const historyLabels: Record<string, string> = {
  created: "Khách đặt đơn",
  claimed: "Team nhận đơn",
  needs_info: "Team hỏi thêm thông tin",
  info_replied: "Khách bổ sung thông tin",
  results_attached: "Team tải kết quả lên",
  delivered: "Đã giao kết quả",
  fix_requested: "Khách yêu cầu sửa lỗi",
  fix_accepted: "Team chấp nhận sửa lỗi",
  fix_rejected: "Team từ chối sửa lỗi",
  cancelled: "Đơn bị hủy",
  refunded: "Đã hoàn lượt",
  refund_done: "Hoàn lượt xong",
};

/** Internal team note: never shown to customers. `author` is an opaque operator id. */
export interface MediaNote {
  id: number;
  author: string;
  text: string;
  created_at: string;
}
export const maxNoteChars = 2000;
function parseNote(v: unknown): MediaNote {
  if (!object(v) || !Number.isSafeInteger(v.id) || !isAdminTimestamp(v.created_at))
    throw Error("INVALID_MEDIA_NOTE");
  return {
    id: v.id as number,
    author: text(v.author),
    text: Array.from(text(v.text)).slice(0, maxNoteChars).join(""),
    created_at: v.created_at,
  };
}
/** `{success:true, data:{notes:[...]}}`, oldest first. */
export function parseNoteList(v: unknown): MediaNote[] {
  if (!object(v) || v.success !== true || !object(v.data) || !Array.isArray(v.data.notes))
    throw Error("INVALID_MEDIA_NOTE");
  return v.data.notes.map(parseNote);
}
/** `{success:true, data:Note}` answered with 201. */
export function parseNoteEnvelope(v: unknown): MediaNote {
  if (!object(v) || v.success !== true) throw Error("INVALID_MEDIA_NOTE");
  return parseNote(v.data);
}
/** The text to send, or "" when it cannot be sent (empty after trimming or over the limit). */
export function noteToSend(raw: string): string {
  const t = raw.trim();
  return t && Array.from(t).length <= maxNoteChars ? t : "";
}

/** Client and server clocks differ a little; a stored note may look this much older than the send time. */
const noteClockSkewMs = 60_000;
/** True when `list` holds a note with this exact text created at or after the send time (so the POST did land). */
export function noteWasStored(list: MediaNote[], text: string, sentAtMs: number): boolean {
  return list.some(
    (n) => n.text === text && Date.parse(n.created_at) >= sentAtMs - noteClockSkewMs,
  );
}
