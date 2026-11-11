// Đơn ảnh/video làm thủ công (khách). Pure logic, no React and no network, so node --test can run it.
// Contract: Livento-API docs/openapi/customer-media-orders.openapi.yaml. Always switch on the error
// code, never on the server's English message. No customer-visible text may say "credit".

import {
  AVOID_OPTIONS_UI,
  AUDIO_MODES,
  CTA_TYPES,
  FASHION_ONLY_PRESENTATIONS,
  IMAGE_ROLES_UI,
  MUSICS_UI,
  OPENING_STYLES,
  OVERLAY_POSITIONS,
  PACES,
  PEOPLE_PRESENTATIONS,
  PLACEMENTS,
  PRESENTATION_TYPES,
  PURPOSES,
  SCRIPT_MODES,
  STYLE_PRESETS,
  VIDEO_TYPES,
  VOICES_UI,
  type Option,
} from "./briefOptions.ts";

export type OrderType = "photo" | "video";

export type OrderStatus =
  | "new"
  | "in_progress"
  | "needs_info"
  | "delivered"
  | "redo_in_progress"
  | "refunded"
  | "cancelled";

export interface MediaOrderConfig {
  enabled: boolean;
  maxPhotoQuantity: number;
  maxVideoQuantity: number;
  maxPhotoInputs: number;
  maxVideoInputs: number;
  maxInputBytes: number;
  inputContentTypes: string[];
  fixWindowDays: number;
  retentionDays: number;
  // Form v2: 2 khi API đã hỗ trợ; thiếu hoặc khác 2 = API cũ, Web không được gửi form mới.
  formVersion: number;
  fashionCategories: string[];
  aspectDefaults: AspectDefaults;
  unitsPerItem: { photo: number; video: number };
  categories: string[];
  options: Record<string, string[]>; // server option lists; the form shows only these codes
  uploadKinds: Record<string, { types: string[]; maxBytes: number }>;
  maxExtraInputs: number;
  scriptMin: number;
  scriptMax: number;
}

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

export interface MediaOrder {
  id: string;
  code: string;
  order_type: OrderType;
  quantity: number;
  units_charged: number;
  unit_kind: OrderType;
  status: OrderStatus;
  form: Record<string, unknown>;
  info_request: string | null;
  delivery_note: string | null;
  delivered_at: string | null;
  fix_deadline: string | null;
  files_expire_at: string | null;
  refund_state: "pending" | "done" | null;
  created_at: string;
  files: MediaFile[];
  fix_request: MediaFix | null;
  history: Array<{ type: string; created_at: string }>;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const int = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;

export interface PlacementDefault {
  placement: string;
  aspect_ratio: string;
}
export type AspectDefaults = Record<OrderType, Record<string, PlacementDefault[]>>;
const pd = (placement: string, aspect_ratio: string): PlacementDefault => ({
  placement,
  aspect_ratio,
});
export const FALLBACK_ASPECT_DEFAULTS: AspectDefaults = {
  photo: {
    shopee: [pd("listing", "1:1")],
    tiktok: [pd("listing", "1:1")],
    facebook: [pd("feed", "4:5"), pd("story", "9:16"), pd("banner", "16:9")],
    web: [pd("listing", "1:1"), pd("banner", "16:9")],
    ads: [pd("feed", "4:5"), pd("story", "9:16"), pd("banner", "16:9")],
    other: [pd("listing", "1:1"), pd("feed", "4:5"), pd("story", "9:16"), pd("banner", "16:9")],
  },
  video: {
    shopee: [pd("listing", "9:16")],
    tiktok: [pd("listing", "9:16")],
    facebook: [pd("feed", "4:5"), pd("story", "9:16")],
    web: [pd("listing", "1:1"), pd("banner", "16:9")],
    ads: [pd("feed", "4:5"), pd("story", "9:16")],
    other: [pd("listing", "1:1"), pd("feed", "4:5"), pd("story", "9:16"), pd("banner", "16:9")],
  },
};

export const OFF_CONFIG: MediaOrderConfig = {
  enabled: false,
  maxPhotoQuantity: 50,
  maxVideoQuantity: 50,
  maxPhotoInputs: 10,
  maxVideoInputs: 5,
  maxInputBytes: 10 * 1024 * 1024,
  inputContentTypes: ["image/jpeg", "image/png", "image/webp"],
  fixWindowDays: 7,
  retentionDays: 30,
  formVersion: 1,
  fashionCategories: ["Thời trang"],
  aspectDefaults: FALLBACK_ASPECT_DEFAULTS,
  unitsPerItem: { photo: 1, video: 1 },
  categories: [],
  options: {},
  uploadKinds: {},
  maxExtraInputs: 5,
  scriptMin: 20,
  scriptMax: 250,
};

// aspect_defaults (API media_form_v2.go placementMatrix): { purpose: { photo|video: [{placement, aspect_ratio}, ...] } };
// the first row is the default. A missing or malformed purpose falls back to the built-in table.
function parseAspectDefaults(raw: unknown): AspectDefaults {
  const out: AspectDefaults = { photo: {}, video: {} };
  for (const type of ["photo", "video"] as const) {
    if (isObj(raw))
      for (const [purpose, byType] of Object.entries(raw)) {
        const list = isObj(byType) ? byType[type] : null;
        const good = (Array.isArray(list) ? list : [])
          .filter(isObj)
          .map((r) => ({ placement: str(r.placement), aspect_ratio: str(r.aspect_ratio) }))
          .filter((r) => r.placement && aspectRatioError(r.aspect_ratio) === null);
        if (good.length) out[type][purpose] = good;
      }
    for (const [purpose, rows] of Object.entries(FALLBACK_ASPECT_DEFAULTS[type]))
      out[type][purpose] ??= rows;
  }
  return out;
}

const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

// upload_kinds: { kind: { content_types: { mime: ext }, max_bytes } }
function parseUploadKinds(raw: unknown): MediaOrderConfig["uploadKinds"] {
  const out: MediaOrderConfig["uploadKinds"] = {};
  if (isObj(raw))
    for (const [kind, v] of Object.entries(raw))
      if (isObj(v) && isObj(v.content_types) && typeof v.max_bytes === "number" && v.max_bytes > 0)
        out[kind] = { types: Object.keys(v.content_types), maxBytes: v.max_bytes };
  return out;
}

// The feature is on only for an explicit `enabled: true`. Anything else (off, garbage) is off.
export function parseConfig(raw: unknown): MediaOrderConfig {
  if (!isObj(raw) || raw.enabled !== true) return OFF_CONFIG;
  const types = Array.isArray(raw.input_content_types)
    ? raw.input_content_types.filter((t): t is string => typeof t === "string")
    : [];
  return {
    enabled: true,
    maxPhotoQuantity: int(raw.max_photo_quantity, OFF_CONFIG.maxPhotoQuantity) || 1,
    maxVideoQuantity: int(raw.max_video_quantity, OFF_CONFIG.maxVideoQuantity) || 1,
    maxPhotoInputs: int(raw.max_photo_inputs, OFF_CONFIG.maxPhotoInputs) || 1,
    maxVideoInputs: int(raw.max_video_inputs, OFF_CONFIG.maxVideoInputs) || 1,
    maxInputBytes: int(raw.max_input_bytes, OFF_CONFIG.maxInputBytes) || OFF_CONFIG.maxInputBytes,
    inputContentTypes: types.length ? types : OFF_CONFIG.inputContentTypes,
    fixWindowDays: int(raw.fix_window_days, OFF_CONFIG.fixWindowDays),
    retentionDays: int(raw.retention_days, OFF_CONFIG.retentionDays),
    formVersion: int(raw.form_version, 1),
    fashionCategories: Array.isArray(raw.fashion_categories)
      ? raw.fashion_categories.filter((c): c is string => typeof c === "string")
      : OFF_CONFIG.fashionCategories,
    aspectDefaults: parseAspectDefaults(raw.aspect_defaults),
    categories: strList(raw.categories),
    options: isObj(raw.options)
      ? Object.fromEntries(Object.entries(raw.options).map(([k, v]) => [k, strList(v)]))
      : {},
    uploadKinds: parseUploadKinds(raw.upload_kinds),
    maxExtraInputs: int(raw.max_extra_inputs, 5) || 5,
    scriptMin: int(raw.script_min_chars, 20) || 20,
    scriptMax: int(raw.script_max_chars, 250) || 250,
    unitsPerItem: {
      photo: int(isObj(raw.units_per_item) ? raw.units_per_item.photo : 0, 1) || 1,
      video: int(isObj(raw.units_per_item) ? raw.units_per_item.video : 0, 1) || 1,
    },
  };
}

export function parseOrder(raw: unknown): MediaOrder | null {
  if (!isObj(raw) || !str(raw.id)) return null;
  const type: OrderType = raw.order_type === "video" ? "video" : "photo";
  const quantity = int(raw.quantity, 0);
  const fix = isObj(raw.fix_request) ? raw.fix_request : null;
  return {
    id: str(raw.id),
    code: str(raw.code),
    order_type: type,
    quantity,
    units_charged: int(raw.units_charged, quantity),
    unit_kind: raw.unit_kind === "video" ? "video" : raw.unit_kind === "photo" ? "photo" : type,
    status: (str(raw.status) || "new") as OrderStatus,
    form: isObj(raw.form) ? raw.form : {},
    info_request: strOrNull(raw.info_request),
    delivery_note: strOrNull(raw.delivery_note),
    delivered_at: strOrNull(raw.delivered_at),
    fix_deadline: strOrNull(raw.fix_deadline),
    files_expire_at: strOrNull(raw.files_expire_at),
    refund_state:
      raw.refund_state === "pending" || raw.refund_state === "done" ? raw.refund_state : null,
    created_at: str(raw.created_at),
    files: Array.isArray(raw.files)
      ? raw.files.filter(isObj).map((f) => ({
          id: str(f.id),
          role: f.role === "result" ? ("result" as const) : ("input" as const),
          file_name: str(f.file_name),
          content_type: str(f.content_type),
          size_bytes: int(f.size_bytes, 0),
          status: (f.status === "deleting" || f.status === "deleted"
            ? f.status
            : "ready") as MediaFile["status"],
        }))
      : [],
    fix_request: fix
      ? {
          reason: str(fix.reason),
          file_ids: Array.isArray(fix.file_ids)
            ? fix.file_ids.filter((x): x is string => typeof x === "string")
            : [],
          note: str(fix.note),
          status: fix.status === "accepted" || fix.status === "rejected" ? fix.status : "requested",
          decision_reason: strOrNull(fix.decision_reason),
        }
      : null,
    history: Array.isArray(raw.history)
      ? raw.history.filter(isObj).map((h) => ({ type: str(h.type), created_at: str(h.created_at) }))
      : [],
  };
}

// ---- Labels (Vietnamese, with diacritics, no "credit") ----------------------------------------

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "Mới",
  in_progress: "Đang làm",
  needs_info: "Cần bổ sung",
  delivered: "Đã giao",
  redo_in_progress: "Đang sửa lỗi",
  refunded: "Đã hoàn lượt",
  cancelled: "Đã hủy",
};

export const statusLabel = (s: string): string => STATUS_LABEL[s as OrderStatus] ?? "Đang xử lý";

// Nhãn lịch sử đơn cho khách, theo đúng event_type API ghi (customer-service media_order_events):
// created, claimed, needs_info, info_replied, results_attached, delivered, fix_requested, fix_accepted,
// fix_rejected, cancelled, refunded, refund_done. Mã lạ rơi về nhãn trạng thái (nếu trùng) hoặc "Cập nhật đơn".
export const HISTORY_EVENTS: Record<string, { label: string; note: string }> = {
  created: { label: "Đã đặt đơn", note: "Đơn đã được ghi nhận và số lượt được trừ trong ví." },
  claimed: {
    label: "Đội ngũ nhận làm",
    note: "Một thành viên trong đội đã bắt đầu làm đơn của bạn.",
  },
  needs_info: { label: "Đội ngũ cần bạn bổ sung", note: "Đơn tạm dừng cho đến khi bạn trả lời." },
  info_replied: {
    label: "Bạn đã bổ sung thông tin",
    note: "Đội ngũ sẽ làm tiếp từ thông tin bạn gửi.",
  },
  results_attached: {
    label: "Đã có kết quả",
    note: "Đội ngũ đang kiểm tra lần cuối trước khi giao.",
  },
  delivered: { label: "Đã giao kết quả", note: "Bạn có thể xem và tải kết quả trong đơn." },
  fix_requested: { label: "Bạn yêu cầu sửa lỗi", note: "Đội ngũ sẽ xem xét yêu cầu của bạn." },
  fix_accepted: { label: "Đã nhận sửa lỗi", note: "Đội ngũ đang làm lại, không trừ thêm lượt." },
  fix_rejected: {
    label: "Chưa nhận yêu cầu sửa lỗi",
    note: "Xem lý do đội ngũ ghi trong đơn.",
  },
  cancelled: { label: "Đơn đã hủy", note: "Lượt đã trừ sẽ được hoàn lại vào ví." },
  refunded: { label: "Đơn đã hoàn lượt", note: "Đội ngũ đã hủy đơn và hoàn lượt vào ví." },
  refund_done: { label: "Đã hoàn lượt vào ví", note: "Số lượt hoàn lại đã hiện trong ví của bạn." },
};
export function historyInfo(type: string): { label: string; note: string } {
  const known = HISTORY_EVENTS[type];
  if (known) return known;
  const status = STATUS_LABEL[type as OrderStatus];
  return { label: status ?? "Cập nhật đơn", note: "" };
}

export const unitLabel = (kind: OrderType): string =>
  kind === "photo" ? "lượt ảnh" : "lượt video";
export const typeLabel = (type: OrderType): string => (type === "photo" ? "Ảnh" : "Video");

// Lượt trừ = số lượng × lượt mỗi mục do server báo (/config.units_per_item, hiện 1 và 1). Ví ảnh và ví video tách nhau.
export const unitsFor = (
  type: OrderType,
  quantity: number,
  config?: Pick<MediaOrderConfig, "unitsPerItem">,
): number => quantity * (config?.unitsPerItem[type] ?? 1);

// ---- Delivery promise (business hours; the clock stops while the order needs more info) --------

export function deliveryPromise(type: OrderType, quantity: number): { hours: 24 | 48 | 72 } {
  if (type === "photo") return { hours: quantity <= 10 ? 24 : 48 };
  return { hours: quantity <= 2 ? 48 : 72 };
}

export function deliveryText(type: OrderType, quantity: number): string {
  const { hours } = deliveryPromise(type, quantity);
  return `Cam kết giao trong ${hours} giờ làm việc. Thời gian giao hàng được tính lại từ lúc bạn gửi bổ sung.`;
}

export const fixRuleText = (days = 7): string =>
  `Mỗi đơn được yêu cầu sửa lỗi 1 lần, trong vòng ${days} ngày kể từ khi giao, và chỉ với lỗi khách quan.`;
export const FIX_RULE_TEXT = fixRuleText();

export function orderStatusNote(order: MediaOrder): string {
  switch (order.status) {
    case "new":
      return "Đơn đã được ghi nhận, đang chờ đội ngũ nhận làm.";
    case "in_progress":
      return "Đội ngũ đang làm đơn của bạn.";
    case "needs_info":
      return "Đội ngũ cần bạn bổ sung thông tin. Thời gian cam kết đang tạm dừng cho đến khi bạn trả lời.";
    case "delivered":
      return "Đơn đã giao. Bạn có thể tải kết quả bên dưới.";
    case "redo_in_progress":
      return "Đội ngũ đang sửa lỗi cho đơn này (không trừ thêm lượt).";
    case "refunded":
      return order.refund_state === "pending"
        ? "Lượt đang được hoàn lại, sẽ hiện trong ví sau ít phút."
        : "Đơn đã được hoàn lượt.";
    case "cancelled":
      return order.refund_state === "pending"
        ? "Đơn đã hủy. Lượt đang được hoàn lại, sẽ hiện trong ví sau ít phút."
        : "Đơn đã hủy và lượt đã được hoàn lại.";
    default:
      return "";
  }
}

export const canCancel = (o: MediaOrder): boolean => o.status === "new";
export const canReply = (o: MediaOrder): boolean => o.status === "needs_info";
export const canDownloadResults = (o: MediaOrder): boolean =>
  o.status === "delivered" || o.status === "redo_in_progress";

// ---- Fix request ----------------------------------------------------------------------------

// Reason codes are the contract's FixRequest.reason enum. Unknown codes from a newer API show a generic label.
export const FIX_REASONS: Array<{ code: string; label: string }> = [
  { code: "product_shape_or_color", label: "Sản phẩm sai hình dạng hoặc sai màu so với ảnh gốc" },
  { code: "text_logo_wrong", label: "Chữ hoặc logo trên sản phẩm bị sai" },
  { code: "image_defect", label: "Hình bị lỗi (méo, nhòe, thiếu chi tiết)" },
  { code: "not_per_form", label: "Kết quả không đúng nội dung đã điền trong đơn" },
  { code: "file_broken", label: "File không mở được hoặc bị hỏng" },
];

export const fixReasonLabel = (code: string): string =>
  FIX_REASONS.find((r) => r.code === code)?.label ?? "Lỗi khác";

export type FixAvailability =
  { ok: true } | { ok: false; reason: "not_delivered" | "already_requested" | "window_closed" };

export function fixAvailability(order: MediaOrder, now: number): FixAvailability {
  if (order.fix_request) return { ok: false, reason: "already_requested" };
  if (order.status !== "delivered") return { ok: false, reason: "not_delivered" };
  const deadline = order.fix_deadline ? Date.parse(order.fix_deadline) : NaN;
  if (Number.isFinite(deadline) && now > deadline) return { ok: false, reason: "window_closed" };
  return { ok: true };
}

export function fixStateText(order: MediaOrder, now: number): string {
  const f = order.fix_request;
  if (f) {
    if (f.status === "accepted")
      return "Yêu cầu sửa lỗi đã được nhận. Đội ngũ đang sửa miễn phí, không trừ thêm lượt.";
    if (f.status === "rejected")
      return `Yêu cầu sửa lỗi chưa được chấp nhận.${f.decision_reason ? ` Lý do: ${f.decision_reason}` : ""}`;
    return "Đã gửi yêu cầu sửa lỗi. Đội ngũ sẽ phản hồi sớm.";
  }
  const a = fixAvailability(order, now);
  if (a.ok) return FIX_RULE_TEXT;
  if (a.reason === "window_closed")
    return "Đã quá 7 ngày kể từ khi giao nên không còn yêu cầu sửa lỗi được.";
  return "";
}

export interface FixForm {
  reason: string;
  fileIDs: string[];
  note: string;
}

export function validateFix(form: FixForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!FIX_REASONS.some((r) => r.code === form.reason)) errors.reason = "Hãy chọn lý do sửa lỗi.";
  // The contract requires only the reason; marking files and describing the error stay optional.
  if (form.note.length > 2000) errors.note = "Mô tả tối đa 2000 ký tự.";
  else if (hasControlChars(form.note)) errors.note = CONTROL_CHARS_TEXT;
  return errors;
}

// ---- Order form (v2) --------------------------------------------------------------------------
// Hợp đồng: 023-prep/BUSINESS_MODEL_2026-11/MEDIA_FORM_V2_CONTRACT_2026-11-10.md (mục D). Server là nguồn
// chân lý; Web chỉ phản chiếu để hiện/ẩn tức thì, và chỉ gửi trường đang hiện (trường ẩn không gửi).

// Hằng số một chỗ (hợp đồng C-9, rủi ro R6): cần Anh/đội xác nhận trước khi đưa lên production.
export const QUANTITY_NOTE = "Mỗi lượt là một phiên bản khác nhau về cảnh, góc hoặc bố cục.";
export const UPDATING_TEXT = "Tính năng đang được cập nhật, vui lòng thử lại sau ít phút.";
export const RIGHTS_TEXT =
  "Tôi có quyền sử dụng ảnh, logo, ảnh mẫu đã tải lên và chịu trách nhiệm về nội dung quảng cáo tôi cung cấp.";
export const MUSIC_NOTE = "Đội ngũ sẽ chọn nhạc phù hợp theo phong cách bạn chọn.";

export const FORM_VERSION = 2;
const MARKETPLACES = ["shopee", "tiktok"];

// Trường chọn (mã khớp API, rỗng = khách chưa chọn/không gửi) và trường chọn nhiều (mảng mã).
export interface OrderForm {
  product_name: string;
  product_type: string; // ngành hàng
  selling_points: string;
  colors_materials: string;
  product_size: string;
  presentation_type: string;
  purpose: string;
  placement: string;
  aspect_ratio: string;
  aspect_custom: boolean; // chỉ UI: khách đã bấm "Đổi" và tự nhập tỉ lệ
  style_preset: string; // rỗng = tự điền theo purpose/image_role (stylePresetOf)
  image_role: string; // photo
  mix: Record<MixKind, number>; // photo, khi image_role = mixed
  primary_file_id: string;
  reference_url: string; // một đường dẫn mẫu, gửi thành reference_urls
  style_notes: string;
  overlay_text: string;
  overlay_position: string;
  logo_on: boolean; // bật = add_logo, tắt = keep_on_product
  avoid_options: string[];
  customer_notes: string;
  // video
  video_type: string;
  opening_style: string;
  opening_scene: string;
  pace: string;
  audio_mode: string;
  music: string;
  voice: string;
  script_mode: string;
  script_text: string;
  subtitles: string; // "on" | "off"
  cta_type: string;
  cta: string;
}
export type MixKind = "cover" | "detail" | "lifestyle";

// File đã upload theo từng khe (id server).
export interface OrderFiles {
  product: string[];
  reference: string[];
  logo: string;
  referenceVideo: string;
  minInputSidePx: number | null;
}
export const noFiles = (): OrderFiles => ({
  product: [],
  reference: [],
  logo: "",
  referenceVideo: "",
  minInputSidePx: null,
});

export const emptyForm = (type: OrderType): OrderForm => ({
  product_name: "",
  product_type: "",
  selling_points: "",
  colors_materials: "",
  product_size: "",
  presentation_type: "",
  purpose: "shopee",
  placement: "listing",
  aspect_ratio: type === "video" ? "9:16" : "1:1",
  aspect_custom: false,
  style_preset: "",
  image_role: "cover",
  mix: { cover: 1, detail: 0, lifestyle: 0 },
  primary_file_id: "",
  reference_url: "",
  style_notes: "",
  overlay_text: "",
  overlay_position: "ai_choose",
  logo_on: false,
  avoid_options: [],
  customer_notes: "",
  video_type: "team_choice",
  opening_style: "team_choice",
  opening_scene: "",
  pace: "medium",
  audio_mode: "music_only",
  music: "ai_choose",
  voice: "team_choice",
  script_mode: "team_writes",
  script_text: "",
  subtitles: "on",
  cta_type: "team_choice",
  cta: "",
});

// Same rules as the API: http(s) only, a host, no user:password, at most 500 bytes.
export function isReferenceUrl(raw: string): boolean {
  // The scheme must be followed by a host: new URL() quietly accepts "https:///x" as host "x", Go does not.
  if (new TextEncoder().encode(raw).length > 500 || !/^https?:\/\/[^/?#]/i.test(raw)) return false;
  try {
    const u = new URL(raw);
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      !!u.hostname &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}

// Same as the API (unicode.IsControl): only tab and newline pass; CR and C1 (U+0080-U+009F) are rejected.
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/;
export const hasControlChars = (s: string): boolean => CONTROL_CHARS.test(s);
export const CONTROL_CHARS_TEXT = "Nội dung có ký tự đặc biệt không hợp lệ. Hãy xóa rồi nhập lại.";

const RATIO = /^([1-9][0-9]?):([1-9][0-9]?)$/;

// Common ratios for the "Đổi" dropdown. Custom "W:H" must stay within 1:3 .. 3:1 (contract D2).
export const ASPECT_RATIO_PRESETS = ["1:1", "4:5", "3:4", "9:16", "16:9"] as const;
export function aspectRatioError(raw: string): string | null {
  const m = RATIO.exec(raw.trim());
  if (!m) return "Tỉ lệ khung dạng 1:1, 4:5 hoặc 9:16.";
  const r = Number(m[1]) / Number(m[2]);
  return r < 1 / 3 - 1e-9 || r > 3 + 1e-9 ? "Tỉ lệ khung chỉ trong khoảng từ 1:3 đến 3:1." : null;
}

// ---- Điều kiện hiện/ẩn (hợp đồng D2 cột "Hiện khi") ----------------------------------------------

export const isFashion = (category: string, config: Pick<MediaOrderConfig, "fashionCategories">) =>
  config.fashionCategories.includes(category);

// Thời trang: thêm 3 cách thể hiện riêng; ngành khác không thấy.
export function presentationOptions(
  category: string,
  config: Pick<MediaOrderConfig, "fashionCategories">,
): Option[] {
  const fashion = isFashion(category, config);
  return PRESENTATION_TYPES.filter((p) => fashion || !FASHION_ONLY_PRESENTATIONS.includes(p.code));
}

export const showPlacement = (purpose: string) => !MARKETPLACES.includes(purpose);
export const showMix = (type: OrderType, f: OrderForm) =>
  type === "photo" && f.image_role === "mixed";
export const hasAudioMusic = (f: OrderForm) =>
  f.audio_mode === "music_only" || f.audio_mode === "voiceover_music";
export const hasVoice = (f: OrderForm) =>
  f.audio_mode === "voiceover_music" || f.audio_mode === "voiceover_only";
export const showCustomScript = (f: OrderForm) =>
  hasVoice(f) && f.script_mode === "customer_provides";
export const showCtaText = (f: OrderForm) => f.cta_type === "promo" || f.cta_type === "custom";
export const showRetouchSkin = (f: OrderForm) => PEOPLE_PRESENTATIONS.includes(f.presentation_type);

// Phong cách tự điền: sàn + ảnh + ảnh bìa -> trắng sạch; còn lại để đội chọn. "" = khách chưa chọn.
export function stylePresetOf(type: OrderType, f: OrderForm): string {
  if (f.style_preset) return f.style_preset;
  return type === "photo" && MARKETPLACES.includes(f.purpose) && f.image_role === "cover"
    ? "white_clean"
    : "team_choice";
}

// ---- Ma trận purpose -> placement -> tỉ lệ (nguồn: /config.aspect_defaults; bản này là dự phòng) ----

export function placementsFor(
  config: Pick<MediaOrderConfig, "aspectDefaults">,
  type: OrderType,
  purpose: string,
): PlacementDefault[] {
  return (
    config.aspectDefaults[type]?.[purpose] ??
    FALLBACK_ASPECT_DEFAULTS[type][purpose] ??
    FALLBACK_ASPECT_DEFAULTS[type].other
  );
}

// Đổi purpose: placement và tỉ lệ về mặc định (giữ tỉ lệ khách tự đổi, nhưng placement vẫn kiểm lại).
export function applyPurpose(
  type: OrderType,
  f: OrderForm,
  purpose: string,
  config: Pick<MediaOrderConfig, "aspectDefaults">,
): OrderForm {
  const first = placementsFor(config, type, purpose)[0];
  return {
    ...f,
    purpose,
    placement: first.placement,
    aspect_ratio: f.aspect_custom ? f.aspect_ratio : first.aspect_ratio,
  };
}

export function applyPlacement(
  type: OrderType,
  f: OrderForm,
  placement: string,
  config: Pick<MediaOrderConfig, "aspectDefaults">,
): OrderForm {
  const hit = placementsFor(config, type, f.purpose).find((p) => p.placement === placement);
  return {
    ...f,
    placement,
    aspect_ratio: f.aspect_custom || !hit ? f.aspect_ratio : hit.aspect_ratio,
  };
}

// Chia đều số ảnh cho các loại khi chọn "Bộ nhiều loại" (phần dư vào loại đầu).
export function evenSplit(quantity: number): Record<MixKind, number> {
  const base = Math.floor(quantity / 3);
  const rest = quantity - base * 3;
  if (quantity <= 1) return { cover: 1, detail: 0, lifestyle: 0 };
  if (quantity === 2) return { cover: 1, detail: 1, lifestyle: 0 };
  return { cover: base + (rest > 0 ? 1 : 0), detail: base + (rest > 1 ? 1 : 0), lifestyle: base };
}
export const mixTotal = (m: Record<MixKind, number>) => m.cover + m.detail + m.lifestyle;

// ---- Cờ rủi ro và cảnh báo (hợp đồng D5 cảnh báo mềm, D7) ----------------------------------------

// Cùng quy tắc với server; server vẫn tự tính lại và là nguồn chân lý. Thứ tự cố định theo D7.
export function riskFlags(
  type: OrderType,
  f: OrderForm,
  files: Pick<OrderFiles, "minInputSidePx" | "referenceVideo">,
  config: Pick<MediaOrderConfig, "fashionCategories">,
): string[] {
  const out: string[] = [];
  if (type === "video" && f.video_type === "demo") out.push("demo_video");
  if (f.logo_on) out.push("add_logo");
  if (f.overlay_text.trim()) out.push("overlay_text");
  if (
    isFashion(f.product_type, config) &&
    (f.presentation_type === "model_female" || f.presentation_type === "model_male")
  )
    out.push("fashion_on_model");
  if (files.minInputSidePx !== null && files.minInputSidePx < 1000) out.push("low_res_input");
  if (type === "video" && files.referenceVideo) out.push("reference_video");
  if (type === "video" && showCustomScript(f)) out.push("custom_script");
  return out;
}

// Câu cảnh báo cho khách ở bước 3 (khớp bảng D7; reference_video không cảnh báo).
export const RISK_WARNING_TEXT: Record<string, string> = {
  demo_video:
    "Video trình diễn cách dùng khó nhất, nên có ảnh/video thật của sản phẩm đang dùng để kết quả đúng ý.",
  add_logo: "Logo sẽ được chèn theo file bạn tải; hãy kiểm tra file logo rõ nét, nền trong.",
  overlay_text: "Chữ chèn sẽ giữ đúng từng chữ bạn nhập. Hãy kiểm tra chính tả.",
  fashion_on_model:
    "Quần áo trên người mẫu dễ lệch dáng/màu, hãy tải ảnh rõ cả mặt trước và chi tiết.",
  low_res_input: "Ảnh gốc khá nhỏ nên kết quả có thể kém nét. Bạn vẫn có thể gửi.",
  custom_script: "Đội ngũ sẽ đọc đúng lời thoại bạn cung cấp.",
};

// Gợi ý mềm, không chặn và không lưu (trừ khi trùng một cờ rủi ro).
export function softWarnings(type: OrderType, f: OrderForm): string[] {
  const out: string[] = [];
  if (type === "video" && f.video_type === "demo" && f.presentation_type === "product_only")
    out.push(
      "Video trình diễn thường cần có người dùng sản phẩm. Hãy cân nhắc chọn “Có bàn tay cầm/dùng” hoặc tải video thật tham khảo.",
    );
  if (
    stylePresetOf(type, f) === "white_clean" &&
    (f.image_role === "lifestyle" || PEOPLE_PRESENTATIONS.includes(f.presentation_type))
  )
    out.push("Nền trắng sạch ít hợp với ảnh đời thường hoặc ảnh có người. Bạn có chắc không?");
  if ([...f.overlay_text.trim()].length > 40)
    out.push("Chữ chèn dài hơn 40 ký tự sẽ khó đọc trên hình. Hãy rút gọn nếu được.");
  return out;
}

// ---- Validation (cùng luật với API; server vẫn kiểm lại) ----------------------------------------

export interface OrderChecks {
  fileCount: number;
  files: OrderFiles;
  rightsConfirmed?: boolean;
}

// Bước (1 Sản phẩm, 2 Yêu cầu sáng tạo, 3 Xem lại) mà lỗi của từng khóa thuộc về.
export const STEP_OF_FIELD: Record<string, 1 | 2 | 3> = {
  product_name: 1,
  product_type: 1,
  selling_points: 1,
  colors_materials: 1,
  product_size: 1,
  presentation_type: 1,
  files: 1,
  primary_file_id: 1,
  rights_confirmed: 3,
};
export const stepOfField = (k: string): 1 | 2 | 3 => STEP_OF_FIELD[k] ?? 2;

export function validateOrder(
  type: OrderType,
  form: OrderForm,
  quantity: number,
  checks: OrderChecks | number,
  config: MediaOrderConfig,
): Record<string, string> {
  const c: OrderChecks =
    typeof checks === "number" ? { fileCount: checks, files: noFiles() } : checks;
  const e: Record<string, string> = {};
  const maxQty = type === "photo" ? config.maxPhotoQuantity : config.maxVideoQuantity;
  const maxFiles = type === "photo" ? config.maxPhotoInputs : config.maxVideoInputs;
  const len = (s: string) => [...s.trim()].length;
  const txt = (k: keyof OrderForm, v: string, max: number, label: string) => {
    if (!e[k] && len(v) > max) e[k] = `${label} tối đa ${max} ký tự.`;
  };

  if (!form.product_name.trim()) e.product_name = "Hãy nhập tên sản phẩm.";
  else txt("product_name", form.product_name, 200, "Tên sản phẩm");
  if (!form.product_type.trim()) e.product_type = "Hãy chọn ngành hàng.";
  const sp = len(form.selling_points);
  if (!sp) e.selling_points = "Hãy nhập điểm bán chính của sản phẩm.";
  else if (sp < 5) e.selling_points = "Điểm bán chính cần ít nhất 5 ký tự.";
  else txt("selling_points", form.selling_points, 500, "Điểm bán chính");
  const cm = len(form.colors_materials);
  if (!cm) e.colors_materials = "Hãy nhập màu sắc và chất liệu thật.";
  else if (cm < 2) e.colors_materials = "Màu sắc và chất liệu cần ít nhất 2 ký tự.";
  else txt("colors_materials", form.colors_materials, 300, "Màu sắc và chất liệu");
  txt("product_size", form.product_size, 100, "Kích thước");
  if (isFashion(form.product_type, config) && !form.presentation_type)
    e.presentation_type = "Hãy chọn cách thể hiện sản phẩm thời trang.";
  if (
    form.presentation_type &&
    !presentationOptions(form.product_type, config).some((p) => p.code === form.presentation_type)
  )
    e.presentation_type = "Cách thể hiện này chỉ dành cho ngành thời trang.";

  if (form.reference_url.trim() && !isReferenceUrl(form.reference_url.trim()))
    e.reference_url =
      "Đường dẫn mẫu cần bắt đầu bằng http:// hoặc https://, không kèm tên đăng nhập, tối đa 500 ký tự.";
  txt("style_notes", form.style_notes, 1000, "Mô tả thêm");
  txt("customer_notes", form.customer_notes, 1000, "Lưu ý khác");
  txt("overlay_text", form.overlay_text, 120, "Chữ chèn");
  txt("opening_scene", form.opening_scene, 300, "Ghi chú cảnh mở đầu");
  for (const [k, v] of Object.entries(form))
    if (!e[k] && typeof v === "string" && hasControlChars(v)) e[k] = CONTROL_CHARS_TEXT;

  const aspect = aspectRatioError(form.aspect_ratio);
  if (aspect) e.aspect_ratio = aspect;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQty)
    e.quantity = `Số lượng từ 1 đến ${maxQty}.`;
  if (c.fileCount < 1) e.files = "Hãy tải lên ít nhất 1 ảnh sản phẩm.";
  if (c.fileCount > maxFiles) e.files = `Tối đa ${maxFiles} ảnh sản phẩm cho đơn này.`;
  if (c.fileCount >= 2 && form.primary_file_id && !c.files.product.includes(form.primary_file_id))
    e.primary_file_id = "Ảnh chuẩn màu phải là một trong các ảnh sản phẩm đã tải.";

  if (showMix(type, form)) {
    const m = form.mix;
    if (quantity < 2)
      e.mix = "“Bộ nhiều loại” cần ít nhất 2 ảnh. Hãy tăng số lượng hoặc chọn một loại ảnh.";
    else if (mixTotal(m) !== quantity)
      e.mix = `Tổng số ảnh theo loại phải bằng ${quantity} (đang là ${mixTotal(m)}).`;
    else if (Object.values(m).filter((n) => n > 0).length < 2)
      e.mix = "Hãy chia ảnh cho ít nhất 2 loại.";
  }
  if (form.logo_on && !c.files.logo) e.logo = "Hãy tải lên file logo (PNG nền trong).";
  if (type === "video") {
    if (hasVoice(form) && showCustomScript(form)) {
      const n = len(form.script_text);
      if (n < config.scriptMin || n > config.scriptMax)
        e.script_text = `Lời thoại cần từ ${config.scriptMin} đến ${config.scriptMax} ký tự (đang ${n}).`;
    }
    if (showCtaText(form)) {
      if (!form.cta.trim()) e.cta = "Hãy nhập nội dung kêu gọi.";
      else txt("cta", form.cta, 100, "Nội dung kêu gọi");
    }
  }
  if (c.rightsConfirmed === false) e.rights_confirmed = "Hãy xác nhận quyền sử dụng để gửi đơn.";
  return e;
}

// Body for POST /media-orders (form_version 2). Chỉ gửi trường đang hiện; trường ẩn bị bỏ, đúng như server.
// Không gửi: duration_seconds, key_message, background/lighting/tone/model_type, risk_flags (server tự ghi).
export function buildCreateBody(
  type: OrderType,
  form: OrderForm,
  quantity: number,
  files: OrderFiles | string[],
  config?: Pick<MediaOrderConfig, "fashionCategories">,
) {
  const fl: OrderFiles = Array.isArray(files) ? { ...noFiles(), product: files } : files;
  const t = (v: string) => v.trim();
  const put = (o: Record<string, unknown>, k: string, v: string) => {
    if (t(v)) o[k] = t(v);
  };
  const f: Record<string, unknown> = { form_version: FORM_VERSION, rights_confirmed: true };
  put(f, "product_name", form.product_name);
  put(f, "product_type", form.product_type);
  put(f, "selling_points", form.selling_points);
  put(f, "colors_materials", form.colors_materials);
  put(f, "product_size", form.product_size);
  const fashion = config
    ? isFashion(form.product_type, config)
    : form.product_type === "Thời trang";
  // Ngành khác thời trang: server tự đặt team_choice; không gửi cách thể hiện riêng của thời trang.
  if (
    form.presentation_type &&
    (fashion || !FASHION_ONLY_PRESENTATIONS.includes(form.presentation_type))
  )
    f.presentation_type = form.presentation_type;
  f.purpose = form.purpose;
  f.placement = showPlacement(form.purpose) ? form.placement : "listing";
  f.aspect_ratio = t(form.aspect_ratio);
  f.style_preset = stylePresetOf(type, form);
  if (fl.product.length >= 2 && form.primary_file_id && fl.product.includes(form.primary_file_id))
    f.primary_file_id = form.primary_file_id;
  if (fl.minInputSidePx !== null)
    f.min_input_side_px = Math.min(20000, Math.max(1, Math.round(fl.minInputSidePx)));
  if (fl.reference.length) f.reference_file_ids = fl.reference.slice(0, 3);
  if (t(form.reference_url)) f.reference_urls = [t(form.reference_url)];
  put(f, "style_notes", form.style_notes);
  if (t(form.overlay_text)) {
    f.overlay_text = t(form.overlay_text);
    f.overlay_position = form.overlay_position || "ai_choose";
  }
  f.logo_mode = form.logo_on ? "add_logo" : "keep_on_product";
  if (form.logo_on && fl.logo) f.logo_file_id = fl.logo;
  const avoid = form.avoid_options.filter((a) => a !== "retouch_skin" || showRetouchSkin(form));
  if (avoid.length) f.avoid_options = avoid;
  put(f, "customer_notes", form.customer_notes);
  if (type === "photo") {
    f.image_role = form.image_role;
    if (showMix(type, form)) f.mix_allocation = { ...form.mix };
  } else {
    f.video_type = form.video_type;
    f.opening_style = form.opening_style;
    put(f, "opening_scene", form.opening_scene);
    f.pace = form.pace;
    f.audio_mode = form.audio_mode;
    if (hasAudioMusic(form)) f.music = form.music;
    if (hasVoice(form)) {
      f.voice = form.voice;
      f.script_mode = form.script_mode;
      if (showCustomScript(form)) put(f, "script_text", form.script_text);
      f.subtitles = form.subtitles;
    }
    f.cta_type = form.cta_type;
    if (showCtaText(form)) put(f, "cta", form.cta);
    if (fl.referenceVideo) f.reference_video_file_id = fl.referenceVideo;
  }
  return { order_type: type, quantity, form: f, file_ids: [...fl.product] };
}

// ---- Nhân bản đơn (client-side, hợp đồng D8): copy brief, bỏ mọi file và xác nhận quyền -----------

const OPTIONS_OF = (list: Option[]) => new Set(list.map((x) => x.code));
export function cloneForm(order: Pick<MediaOrder, "order_type" | "quantity" | "form">): {
  type: OrderType;
  form: OrderForm;
  quantity: number;
} {
  const type = order.order_type;
  const src = order.form;
  const s = (k: string) => (typeof src[k] === "string" ? (src[k] as string) : "");
  const pick = (k: string, allowed: Option[], fallback: string) =>
    OPTIONS_OF(allowed).has(s(k)) ? s(k) : fallback;
  const base = emptyForm(type);
  const v2 = src.form_version === 2;
  const purpose = pick("purpose", PURPOSES, base.purpose);
  const form: OrderForm = {
    ...base,
    product_name: s("product_name"),
    product_type: s("product_type"),
    selling_points: s("selling_points"),
    colors_materials: s("colors_materials"),
    product_size: s("product_size"),
    presentation_type: pick("presentation_type", PRESENTATION_TYPES, ""),
    purpose,
    placement: pick("placement", PLACEMENTS, "listing"),
    aspect_ratio: aspectRatioError(s("aspect_ratio")) ? base.aspect_ratio : s("aspect_ratio"),
    aspect_custom:
      !!s("aspect_ratio") &&
      !(ASPECT_RATIO_PRESETS as readonly string[]).includes(s("aspect_ratio")),
    style_preset: v2 ? pick("style_preset", STYLE_PRESETS, "") : "",
    image_role: pick("image_role", IMAGE_ROLES_UI, base.image_role),
    reference_url:
      Array.isArray(src.reference_urls) && typeof src.reference_urls[0] === "string"
        ? src.reference_urls[0]
        : "",
    style_notes: s("style_notes"),
    overlay_text: s("overlay_text"),
    overlay_position: pick("overlay_position", OVERLAY_POSITIONS, "ai_choose"),
    logo_on: s("logo_mode") === "add_logo", // file logo bị bỏ: khách phải tải lại
    avoid_options: Array.isArray(src.avoid_options)
      ? src.avoid_options.filter((a): a is string => OPTIONS_OF(AVOID_OPTIONS_UI).has(String(a)))
      : [],
    // v2 có customer_notes; v1 gộp hai ô ghi chú cũ
    customer_notes: v2
      ? s("customer_notes")
      : [s("must_keep_notes"), s("must_avoid_notes")].filter(Boolean).join("\n"),
    video_type: pick("video_type", VIDEO_TYPES, base.video_type),
    opening_style: pick("opening_style", OPENING_STYLES, base.opening_style),
    opening_scene: s("opening_scene"),
    pace: pick("pace", PACES, base.pace),
    audio_mode: pick("audio_mode", AUDIO_MODES, base.audio_mode),
    music: pick("music", MUSICS_UI, base.music),
    voice: pick("voice", VOICES_UI, base.voice),
    script_mode: pick("script_mode", SCRIPT_MODES, base.script_mode),
    script_text: s("script_text"),
    subtitles: s("subtitles") === "off" ? "off" : "on",
    cta_type: pick("cta_type", CTA_TYPES, base.cta_type),
    cta: s("cta"),
  };
  // Đơn v1 không có audio_mode: suy từ giọng đọc cũ (giọng thật -> có giọng, còn lại nhạc nền).
  if (
    !v2 &&
    type === "video" &&
    OPTIONS_OF(VOICES_UI).has(s("voice")) &&
    s("voice") !== "team_choice"
  )
    form.audio_mode = "voiceover_music";
  if (!v2 && type === "video" && s("cta")) form.cta_type = "custom";
  const m = src.mix_allocation;
  if (m && typeof m === "object" && form.image_role === "mixed") {
    const r = m as Record<string, unknown>;
    form.mix = {
      cover: Number(r.cover) || 0,
      detail: Number(r.detail) || 0,
      lifestyle: Number(r.lifestyle) || 0,
    };
  } else if (form.image_role === "mixed") form.mix = evenSplit(order.quantity);
  return { type, form, quantity: Math.max(1, order.quantity) };
}

// The same Idempotency-Key must be reused for a retry of the SAME body (nothing is charged twice),
// and a new key made once the body changes.
export function reuseKey(
  prev: { key: string; body: string } | null,
  body: string,
  make: () => string,
): { key: string; body: string } {
  return prev && prev.body === body ? prev : { key: make(), body };
}

// ---- Upload slots and input checks (client side) ---------------------------------------------------

// Khe tải file (hợp đồng E): `kind` gửi lên POST /uploads. Server kiểm lại loại và dung lượng.
export type UploadKind = "product" | "reference" | "logo" | "reference_video";
export const UPLOAD_SLOTS: Record<
  UploadKind,
  { types: string[] | null; maxBytes: number | null; typeError: string }
> = {
  product: { types: null, maxBytes: null, typeError: "Chỉ nhận ảnh JPG, PNG hoặc WebP." }, // theo config
  reference: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 10 * 1048576,
    typeError: "Chỉ nhận ảnh JPG, PNG hoặc WebP.",
  },
  logo: {
    types: ["image/png"],
    maxBytes: 5 * 1048576,
    typeError: "Logo cần là file PNG nền trong.",
  },
  reference_video: {
    types: ["video/mp4", "video/quicktime"],
    maxBytes: 100 * 1048576,
    typeError: "Video tham khảo chỉ nhận MP4 hoặc MOV.",
  },
};
export const MAX_REFERENCE_IMAGES = 3;
export const MAX_REFERENCE_VIDEO_SECONDS = 30;

export const HARD_MIN_SIDE_PX = 500;
export const MIN_SIDE_PX = 1000;
export const BLUR_VARIANCE_LIMIT = 40;

export const HEIC_TEXT =
  "Chưa hỗ trợ ảnh HEIC của iPhone. Hãy chọn “Tương thích nhất” trong Cài đặt Camera, chụp lại hoặc xuất ảnh sang JPG, rồi tải lên.";
const isHeic = (type: string, name = "") =>
  /^image\/hei[cf]/i.test(type) || /\.hei[cf]$/i.test(name);

// Cạnh ngắn dưới 500px: chặn cứng. Từ 500 đến dưới 1000px: chỉ cảnh báo mềm (sizeWarnings).
export function sideBlockError(width: number, height: number): string | null {
  return Math.min(width, height) < HARD_MIN_SIDE_PX
    ? `Ảnh quá nhỏ (${width}×${height} px). Cạnh ngắn cần từ ${HARD_MIN_SIDE_PX} px trở lên để làm ra kết quả đẹp.`
    : null;
}

export function sizeWarnings(width: number, height: number): string[] {
  return Math.min(width, height) >= HARD_MIN_SIDE_PX && Math.min(width, height) < MIN_SIDE_PX
    ? [
        `Ảnh khá nhỏ (${width}×${height} px). Ảnh có cạnh ngắn dưới ${MIN_SIDE_PX} px có thể cho kết quả kém nét. Bạn vẫn có thể gửi.`,
      ]
    : [];
}

// Variance of the Laplacian over a grayscale image: low variance = few edges = probably blurry.
export function laplacianVariance(gray: ArrayLike<number>, w: number, h: number): number {
  if (w < 3 || h < 3) return Number.POSITIVE_INFINITY;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      sum += v;
      sumSq += v * v;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

export function blurWarning(variance: number): string[] {
  return variance < BLUR_VARIANCE_LIMIT
    ? ["Ảnh có vẻ bị mờ. Ảnh rõ nét giúp kết quả đẹp hơn. Bạn vẫn có thể gửi."]
    : [];
}

// RGBA bytes: does any pixel have alpha < 255? (a logo without it has a solid background)
export const hasAlphaChannel = (rgba: ArrayLike<number>): boolean => {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true;
  return false;
};
export const NO_ALPHA_TEXT =
  "Logo này có vẻ không có nền trong. Logo nền trong (PNG) sẽ chèn đẹp hơn. Bạn vẫn có thể gửi.";

export function fileTypeError(
  type: string,
  bytes: number,
  config: MediaOrderConfig,
  kind: UploadKind = "product",
  name = "",
): string | null {
  if (isHeic(type, name)) return HEIC_TEXT;
  const slot = UPLOAD_SLOTS[kind];
  const srv = config.uploadKinds[kind];
  const types = srv?.types ?? slot.types ?? config.inputContentTypes;
  const max = srv?.maxBytes ?? slot.maxBytes ?? config.maxInputBytes;
  if (!types.includes(type)) return slot.typeError;
  if (bytes > max)
    return `${kind === "reference_video" ? "Video" : "File"} vượt quá ${Math.floor(max / 1048576)} MB.`;
  if (bytes <= 0) return "File rỗng.";
  return null;
}

// ---- Wallet ---------------------------------------------------------------------------------

export interface UnitBalances {
  photo: number | null;
  video: number | null;
}

// GET /workspaces/{tid}/wallet -> {photo_units:{remaining}, video_units:{remaining}}. Unknown shape -> null (shown as "—").
export function parseBalances(raw: unknown): UnitBalances {
  const pick = (k: string): number | null => {
    const v =
      isObj(raw) && isObj(raw[k]) ? (raw[k] as Record<string, unknown>).remaining : undefined;
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;
  };
  return { photo: pick("photo_units"), video: pick("video_units") };
}

// Settings tab of the Studio holds the plans/top-up (the pricing page is built elsewhere).
export const BUY_PLAN_HREF = "/studio?module=workspace";

// ---- Errors (one sentence per code, in Vietnamese; spread into the app-wide typed error table) ---

export const MEDIA_ORDER_ERROR_CODES: Record<string, string> = {
  PHOTO_UNITS_INSUFFICIENT:
    "Bạn không còn đủ lượt ảnh cho đơn này và chưa có lượt nào bị trừ. Hãy giảm số ảnh hoặc mua thêm gói có lượt ảnh.",
  VIDEO_UNITS_INSUFFICIENT:
    "Bạn không còn đủ lượt video cho đơn này và chưa có lượt nào bị trừ. Hãy giảm số video hoặc mua thêm gói có lượt video.",
  UNITS_UNAVAILABLE:
    "Hệ thống chưa kiểm tra được số lượt của bạn lúc này, chưa có lượt nào bị trừ. Hãy thử lại sau ít phút.",
  MEDIA_ORDERS_DISABLED: "Tính năng đặt ảnh và video làm thủ công chưa mở. Vui lòng quay lại sau.",
  ORDER_STATE_CONFLICT:
    "Trạng thái đơn vừa thay đổi nên chưa thực hiện được thao tác này. Hãy tải lại đơn.",
  FIX_WINDOW_CLOSED: "Đã quá 7 ngày kể từ khi giao nên không còn yêu cầu sửa lỗi được.",
  FIX_ALREADY_REQUESTED: "Đơn này đã có yêu cầu sửa lỗi. Mỗi đơn chỉ được yêu cầu 1 lần.",
  FILE_INVALID: "Có ảnh chưa tải lên được hoặc không hợp lệ. Hãy tải lại ảnh đó rồi thử lại.",
  FILE_EXPIRED: "File này đã hết thời gian lưu trữ nên không tải về được nữa.",
  STORAGE_UNAVAILABLE: "Kho lưu trữ ảnh đang bận. Hãy thử lại sau ít phút.",
  ORDER_ALREADY_CLAIMED: "Đội ngũ đã nhận làm đơn này nên không hủy được nữa.",
};

export const INSUFFICIENT_CODES = new Set(["PHOTO_UNITS_INSUFFICIENT", "VIDEO_UNITS_INSUFFICIENT"]);

// Generic codes stay local (not spread into the app-wide table).
const GENERIC_ERROR_CODES: Record<string, string> = {
  VALIDATION_ERROR: "Thông tin đơn chưa hợp lệ. Hãy kiểm tra lại các ô đã điền rồi thử lại.",
  IDEMPOTENCY_CONFLICT:
    "Yêu cầu này đã được gửi trước đó với nội dung khác. Hãy tải lại trang rồi đặt lại đơn.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này trong không gian làm việc này.",
  NOT_FOUND: "Không tìm thấy đơn hoặc file này.",
  INTERNAL_ERROR: "Hệ thống đang bận. Hãy thử lại sau ít phút.",
  // Raised by the web client itself.
  NETWORK_ERROR: "Không kết nối được hệ thống. Hãy kiểm tra mạng rồi thử lại.",
  SESSION_EXPIRED: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.",
  MEDIA_ORDER_SHAPE: "Dữ liệu đơn trả về không hợp lệ. Hãy thử lại sau.",
};
export const GENERIC_ERROR_TEXT = "Chưa thực hiện được. Hãy thử lại sau.";

// Never shows the server's raw message (English, technical field names).
export function orderErrorText(error: unknown): { text: string; buyPlan: boolean } {
  const code = isObj(error) ? str(error.code) : "";
  return {
    text: MEDIA_ORDER_ERROR_CODES[code] ?? GENERIC_ERROR_CODES[code] ?? GENERIC_ERROR_TEXT,
    buyPlan: INSUFFICIENT_CODES.has(code),
  };
}

export const SAMPLES_PLACEHOLDER =
  "[Đang cập nhật] Ảnh và video mẫu sẽ được đội ngũ LIVENTO bổ sung tại đây.";
export const TERMS_PLACEHOLDER =
  "[Đang cập nhật] Nội dung điều khoản đặt ảnh và video sẽ được đội ngũ LIVENTO bổ sung tại đây.";

// Keep only the codes the server lists for a field (config.options); no list from the server = show them all.
export const onlyServerOptions = <T extends { code: string }>(
  config: Pick<MediaOrderConfig, "options">,
  key: string,
  list: T[],
): T[] =>
  config.options[key]?.length ? list.filter((o) => config.options[key].includes(o.code)) : list;
