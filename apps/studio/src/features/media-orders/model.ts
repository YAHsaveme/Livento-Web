// Đơn ảnh/video làm thủ công (khách). Pure logic, no React and no network, so node --test can run it.
// Contract: Livento-API docs/openapi/customer-media-orders.openapi.yaml. Always switch on the error
// code, never on the server's English message. No customer-visible text may say "credit".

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
};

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

export const unitLabel = (kind: OrderType): string =>
  kind === "photo" ? "lượt ảnh" : "lượt video";
export const typeLabel = (type: OrderType): string => (type === "photo" ? "Ảnh" : "Video");

// Units charged = quantity; photo orders take photo units, video orders take video units.
export const unitsFor = (_type: OrderType, quantity: number): number => quantity;

// ---- Delivery promise (business hours; the clock stops while the order needs more info) --------

export function deliveryPromise(type: OrderType, quantity: number): { hours: 24 | 48 | 72 } {
  if (type === "photo") return { hours: quantity <= 10 ? 24 : 48 };
  return { hours: quantity <= 2 ? 48 : 72 };
}

export function deliveryText(type: OrderType, quantity: number): string {
  const { hours } = deliveryPromise(type, quantity);
  return `Cam kết giao trong ${hours} giờ làm việc. Thời gian giao hàng được tính lại từ lúc bạn gửi bổ sung.`;
}

export const FIX_RULE_TEXT =
  "Mỗi đơn được yêu cầu sửa lỗi 1 lần, trong vòng 7 ngày kể từ khi giao, và chỉ với lỗi khách quan.";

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

// ---- Order form -----------------------------------------------------------------------------

// Trường chọn (mã khớp API, rỗng = khách không chọn, không gửi) và trường chọn nhiều (mảng mã).
export interface OrderForm {
  product_name: string;
  product_type: string; // ngành hàng
  selling_points: string;
  colors_materials: string;
  purpose: string;
  aspect_ratio: string;
  image_role: string; // photo
  input_angles: string[]; // photo
  key_message: string; // video
  voiceover_or_text: string; // video
  cta: string; // video
  duration_seconds: string; // video
  pace: string; // video
  music: string; // video
  voice: string; // video
  subtitles: string; // video
  opening_scene: string; // video
  background: string;
  lighting: string;
  tone: string;
  model_type: string;
  reference_url: string; // một đường dẫn mẫu tham khảo, gửi thành reference_urls
  overlay_text: string;
  overlay_position: string;
  logo_mode: string;
  style_notes: string;
  must_keep_notes: string;
  avoid_options: string[];
  must_avoid_notes: string;
}

export const emptyForm = (type: OrderType): OrderForm => ({
  product_name: "",
  product_type: "",
  selling_points: "",
  colors_materials: "",
  purpose: "shopee",
  aspect_ratio: type === "video" ? "9:16" : "1:1",
  image_role: "cover",
  input_angles: [],
  key_message: "",
  voiceover_or_text: "",
  cta: "",
  duration_seconds: "15",
  pace: "",
  music: "",
  voice: "",
  subtitles: "",
  opening_scene: "",
  background: "",
  lighting: "",
  tone: "",
  model_type: "",
  reference_url: "",
  overlay_text: "",
  overlay_position: "",
  logo_mode: "",
  style_notes: "",
  must_keep_notes: "",
  avoid_options: [],
  must_avoid_notes: "",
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

const RATIO = /^[1-9][0-9]?:[1-9][0-9]?$/;

// Common ratios for the dropdown. The API accepts any "W:H" (same RATIO pattern), so "Khác" stays free text.
export const ASPECT_RATIO_PRESETS = ["1:1", "4:5", "3:4", "9:16", "16:9"] as const;

export function validateOrder(
  type: OrderType,
  form: OrderForm,
  quantity: number,
  fileCount: number,
  config: MediaOrderConfig,
): Record<string, string> {
  const e: Record<string, string> = {};
  const maxQty = type === "photo" ? config.maxPhotoQuantity : config.maxVideoQuantity;
  const maxFiles = type === "photo" ? config.maxPhotoInputs : config.maxVideoInputs;
  if (!form.product_name.trim()) e.product_name = "Hãy nhập tên sản phẩm.";
  if (!form.product_type.trim()) e.product_type = "Hãy chọn ngành hàng.";
  if (!form.selling_points.trim()) e.selling_points = "Hãy nhập điểm bán chính của sản phẩm.";
  if (!form.colors_materials.trim()) e.colors_materials = "Hãy nhập màu sắc và chất liệu thật.";
  if (type === "video" && !form.key_message.trim())
    e.key_message = "Hãy nhập thông điệp chính của video.";
  if (form.reference_url.trim() && !isReferenceUrl(form.reference_url.trim()))
    e.reference_url =
      "Đường dẫn mẫu cần bắt đầu bằng http:// hoặc https://, không kèm tên đăng nhập, tối đa 500 ký tự.";
  for (const [k, v] of Object.entries(form))
    if (!e[k] && typeof v === "string" && hasControlChars(v)) e[k] = CONTROL_CHARS_TEXT;
  if (!RATIO.test(form.aspect_ratio.trim()))
    e.aspect_ratio = "Tỉ lệ khung dạng 1:1, 4:5 hoặc 9:16.";
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQty)
    e.quantity = `Số lượng từ 1 đến ${maxQty}.`;
  if (fileCount < 1) e.files = "Hãy tải lên ít nhất 1 ảnh sản phẩm.";
  if (fileCount > maxFiles) e.files = `Tối đa ${maxFiles} ảnh sản phẩm cho đơn này.`;
  return e;
}

// Body for POST /media-orders. Optional empty fields are left out.
export function buildCreateBody(
  type: OrderType,
  form: OrderForm,
  quantity: number,
  fileIDs: string[],
) {
  const opt = (o: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(o)
        .filter(([, v]) => v.trim() !== "")
        .map(([k, v]) => [k, v.trim()]),
    );
  const ref = form.reference_url.trim();
  const shared = {
    ...opt({
      selling_points: form.selling_points,
      colors_materials: form.colors_materials,
      background: form.background,
      lighting: form.lighting,
      tone: form.tone,
      model_type: form.model_type,
      overlay_text: form.overlay_text,
      // Vị trí chữ chỉ có nghĩa khi có chữ chèn.
      overlay_position: form.overlay_text.trim() ? form.overlay_position : "",
      logo_mode: form.logo_mode,
      style_notes: form.style_notes,
      must_keep_notes: form.must_keep_notes,
      must_avoid_notes: form.must_avoid_notes,
    }),
    ...(form.avoid_options.length ? { avoid_options: form.avoid_options } : {}),
    ...(ref ? { reference_urls: [ref] } : {}),
  };
  const body =
    type === "photo"
      ? {
          product_name: form.product_name.trim(),
          product_type: form.product_type.trim(),
          purpose: form.purpose,
          aspect_ratio: form.aspect_ratio.trim(),
          ...opt({ image_role: form.image_role }),
          ...(form.input_angles.length ? { input_angles: form.input_angles } : {}),
          ...shared,
        }
      : {
          product_name: form.product_name.trim(),
          product_type: form.product_type.trim(),
          key_message: form.key_message.trim(),
          aspect_ratio: form.aspect_ratio.trim(),
          purpose: form.purpose,
          duration_seconds: Number(form.duration_seconds) || 15,
          ...opt({
            voiceover_or_text: form.voiceover_or_text,
            cta: form.cta,
            pace: form.pace,
            music: form.music,
            voice: form.voice,
            subtitles: form.subtitles,
            opening_scene: form.opening_scene,
          }),
          ...shared,
        };
  return { order_type: type, quantity, form: body, file_ids: fileIDs };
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

// ---- Input photo checks (client side, soft warnings only) ----------------------------------------

export const MIN_SIDE_PX = 800;
export const BLUR_VARIANCE_LIMIT = 40;

export function sizeWarnings(width: number, height: number): string[] {
  return Math.min(width, height) < MIN_SIDE_PX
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

export function fileTypeError(
  type: string,
  bytes: number,
  config: MediaOrderConfig,
): string | null {
  if (!config.inputContentTypes.includes(type)) return "Chỉ nhận ảnh JPG, PNG hoặc WebP.";
  if (bytes > config.maxInputBytes)
    return `Ảnh vượt quá ${Math.floor(config.maxInputBytes / 1048576)} MB.`;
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
