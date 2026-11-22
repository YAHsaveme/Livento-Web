import type { ApiEnvelope } from "../types";
import { SESSION_AND_FEATURE_CODES } from "../features/avatar-connections/messages";
import { MEDIA_ORDER_ERROR_CODES } from "../features/media-orders/model";

export function httpErrorMessage(status: number): string {
  switch (status) {
    case 400:
      return "Dữ liệu gửi lên chưa hợp lệ.";
    case 401:
      return "Email hoặc mật khẩu không chính xác.";
    case 403:
      return "Bạn không có quyền thực hiện thao tác này.";
    case 404:
      return "Dịch vụ backend chưa sẵn sàng. Vui lòng thử lại sau.";
    case 409:
      return "Dữ liệu đã tồn tại hoặc vừa được thay đổi.";
    case 429:
      return "Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.";
    default:
      return status >= 500
        ? "Hệ thống đang bận. Vui lòng thử lại sau."
        : "Yêu cầu chưa thể hoàn tất.";
  }
}

// P0-FB-015: typed API rejections shown in Vietnamese instead of the server's
// English text. Unknown codes keep the server message.
const typedErrorMessages: Record<string, string> = {
  // BYOK avatar: feature routes and the provider codes a session start can return.
  ...SESSION_AND_FEATURE_CODES,
  ...MEDIA_ORDER_ERROR_CODES,
  DIRECT_INPUT_DISABLED:
    "Phiên AI P0 không nhận nội dung nhập trực tiếp. Bình luận của người xem chỉ đến người dẫn AI sau khi được kiểm duyệt.",
  CHAT_APPROVAL_REQUIRES_DECISION:
    "Bình luận chỉ được duyệt bằng thao tác Duyệt trong hàng đợi kiểm duyệt, không đổi trạng thái trực tiếp.",
  CHAT_APPROVAL_UNAVAILABLE:
    "Chưa ghi nhận được quyết định duyệt vì kho lưu trữ chưa sẵn sàng. Hãy thử lại sau.",
  TENANT_ACCESS_DENIED: "Bạn không có quyền xem số dư của không gian làm việc này.",
  LIVE_CREDIT_INVALID: "Yêu cầu về số dư không hợp lệ.",
  PRODUCT_SKU_TAKEN: "Mã sản phẩm này đã được dùng trong không gian làm việc. Hãy chọn mã khác.",
  PRODUCT_SESSION_LOCKED:
    "Phiên này đã bắt đầu chuẩn bị nội dung nên chưa đổi được sản phẩm. Hãy chọn sản phẩm trước khi bắt đầu chuẩn bị, hoặc tạo phiên mới.",
  PRODUCT_IN_USE:
    "Sản phẩm này đang được dùng trong một phiên đã bắt đầu chuẩn bị nội dung nên chưa sửa được. Hãy kết thúc phiên đó hoặc tạo phiên mới.",
  PRODUCT_CLAIM_STALE: "Nội dung vừa được thay đổi ở nơi khác. Hãy tải lại rồi đọc và duyệt lại.",
  PRODUCT_INVALID: "Thông tin sản phẩm chưa hợp lệ. Hãy kiểm tra tên, giá và tồn kho.",
  PRODUCT_NOT_FOUND: "Không tìm thấy sản phẩm. Hãy lưu sản phẩm trước rồi thử lại.",
  VALIDATION_FAILED: "Thông tin gửi lên chưa hợp lệ. Kiểm tra lại rồi thử lại.",
  AI_RUNTIME_INVALID_STATE:
    "Thao tác này chưa làm được ở trạng thái hiện tại. Tải lại trang rồi thử lại.",
  INTAKE_BUSY_TRY_AGAIN: "Hệ thống đang tách thông tin của sản phẩm này. Đợi một lát rồi thử lại.",
  PRODUCT_FAILED: "Hệ thống chưa lưu được sản phẩm. Hãy thử lại sau.",
  ENTITLEMENT_EXHAUSTED: "Bạn đã hết phút live. Mua thêm gói để chuẩn bị phiên.",
  PREPARE_LIMIT_REACHED:
    "Hôm nay bạn đã chuẩn bị 3 phiên mà chưa lên sóng. Hãy thử lại vào ngày mai hoặc lên sóng phiên đã chuẩn bị.",
  LIVE_CREDIT_INTERNAL_ERROR: "Hệ thống chưa đọc được số dư. Hãy thử lại sau.",
};

const preserveVietnameseCodes = new Set([
  "VALIDATION_FAILED",
  "AI_RUNTIME_INVALID_STATE",
  "PRODUCT_NOT_FOUND",
  "INTAKE_BUSY_TRY_AGAIN",
]);

export function typedErrorMessage(code: string, serverMessage = ""): string | undefined {
  // Normalize decomposed accents too; ordinary ASCII letters do not identify Vietnamese copy.
  if (
    preserveVietnameseCodes.has(code) &&
    /[đ\u0300\u0301\u0302\u0303\u0306\u0309\u031b\u0323]/iu.test(serverMessage.normalize("NFD"))
  )
    return serverMessage;
  return typedErrorMessages[code];
}

export function isEnvelope<T>(value: ApiEnvelope<T> | T): value is ApiEnvelope<T> {
  return typeof value === "object" && value !== null && "success" in value;
}

export function asArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

export function createMockCommentRelayToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const binary = Array.from(bytes, (value) => String.fromCharCode(value)).join("");
  return `lcr_${window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

export function delay<T>(value: T, ms = 260): Promise<T> {
  return new Promise((resolve) => window.setTimeout(() => resolve(value), ms));
}
