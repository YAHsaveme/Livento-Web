// Vietnamese texts for the BYOK avatar error codes. Always switch on the code, never on the
// server message. The AVATAR_* provider codes also come back when a session starts, so
// api/helpers.ts spreads SESSION_AND_FEATURE_CODES into the app-wide typed error table.

import type { AvatarProvider } from "./types";

// Generic helper line (no invented URLs: the only link is the server's help_url).
export const providerHelp = (p: AvatarProvider) =>
  `${p.secret_label} nằm trong phần cài đặt tài khoản hoặc API của ${p.name}. ` +
  `${p.avatar_id_label} lấy ở trang avatar bạn đã tạo hoặc chọn bên ${p.name}.`;

export const PLAN_REQUIRED_TEXT =
  "Avatar riêng chỉ dành cho không gian làm việc đang dùng gói trả phí. Hãy nâng cấp gói để kết nối tài khoản avatar của bạn.";

export const SESSION_AND_FEATURE_CODES: Record<string, string> = {
  AVATAR_PLAN_REQUIRED: PLAN_REQUIRED_TEXT,
  BYOK_AVATAR_DISABLED: "Tính năng avatar riêng chưa được bật.",
  ACCEPT_TERMS_REQUIRED:
    "Bạn cần tích xác nhận quyền sử dụng tài khoản và điều khoản nhà cung cấp.",
  AVATAR_PROVIDER_NOT_AVAILABLE:
    "Nhà cung cấp này hiện chưa được hỗ trợ. Hãy chọn nhà cung cấp khác.",
  AVATAR_CONNECTION_LIMIT: "Đã đủ số kết nối tối đa. Hãy xóa một kết nối cũ trước khi thêm mới.",
  AVATAR_CONNECTION_NOT_FOUND: "Không tìm thấy kết nối này. Có thể nó đã bị xóa.",
  AVATAR_CONNECTION_UNAVAILABLE:
    "Kết nối avatar riêng không còn dùng được. Hãy thêm lại khóa hoặc chọn avatar khác.",
  AVATAR_NOT_FOUND: "Không tìm thấy avatar này ở nhà cung cấp. Hãy kiểm tra lại mã avatar.",
  AVATAR_DUPLICATE: "Avatar này đã được thêm trong không gian làm việc.",
  AVATAR_IN_USE:
    "Avatar đã được dùng trong phiên nên không đổi được mã hoặc kết nối. Hãy tạo avatar mới.",
  AVATAR_PROVIDER_UNAVAILABLE:
    "Nhà cung cấp avatar tạm thời chưa phản hồi. Hãy thử lại sau ít phút.",
  AVATAR_KEY_INVALID:
    "Khóa avatar riêng không hợp lệ hoặc đã bị thu hồi. Hãy thêm lại khóa trong Cài đặt.",
  AVATAR_OUT_OF_CREDIT:
    "Tài khoản avatar riêng đã hết hạn mức. Hãy nạp thêm ở nhà cung cấp rồi chuẩn bị lại phiên.",
  AVATAR_CONCURRENCY_LIMIT:
    "Tài khoản avatar riêng đang chạy tối đa số phiên cho phép. Hãy đợi một phiên kết thúc rồi thử lại.",
};

const FALLBACK = "Chưa thực hiện được. Hãy thử lại sau.";

type ErrLike = { status?: number; code?: string };

export function avatarErrorMessage(error: unknown): string {
  const e = (error ?? {}) as ErrLike;
  const byCode = e.code ? SESSION_AND_FEATURE_CODES[e.code] : undefined;
  if (byCode) return byCode;
  if (e.status === 403 || e.code === "FORBIDDEN")
    return "Chỉ chủ sở hữu hoặc quản trị viên mới thay đổi được kết nối avatar riêng.";
  if (e.status === 429 || e.code === "RATE_LIMITED")
    return "Bạn thao tác quá nhanh. Hãy chờ ít phút rồi thử lại.";
  if (e.code === "VALIDATION_FAILED" || e.status === 400)
    return "Thông tin chưa hợp lệ. Hãy kiểm tra lại các ô đã nhập.";
  if (e.code === "BAD_SHAPE")
    return "Hệ thống trả về dữ liệu không đúng định dạng. Hãy thử lại sau.";
  return FALLBACK;
}

const CHECK_TEXT: Record<string, string> = {
  ok: "Khóa hoạt động bình thường.",
  invalid_key: "Nhà cung cấp từ chối khóa này. Hãy xóa và thêm lại khóa đúng.",
  not_found: "Khóa hợp lệ nhưng không tìm thấy mã avatar đã nhập.",
  unknown: "Chưa xác định được. Khóa vẫn giữ trạng thái cũ.",
  provider_error: "Nhà cung cấp đang lỗi nên chưa kiểm tra được. Hãy thử lại sau.",
};
export const checkText = (code: string) => CHECK_TEXT[code] ?? FALLBACK;

const STATUS_TEXT: Record<string, string> = {
  unverified: "Chưa kiểm tra",
  valid: "Hoạt động",
  invalid: "Khóa không hợp lệ",
  revoked: "Đã thu hồi",
};
export const statusText = (status: string) => STATUS_TEXT[status] ?? status;

const REASON_TEXT: Record<string, string> = {
  connection_deleted: "Kết nối đã bị xóa",
  connection_invalid: "Khóa của kết nối không hợp lệ",
  avatar_hidden: "Avatar đang bị ẩn",
  avatar_retired: "Avatar đã ngừng dùng",
};
export const reasonText = (reason: string | undefined) =>
  (reason && REASON_TEXT[reason]) || "Chưa dùng được";
