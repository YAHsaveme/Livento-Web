import { ApiError } from "../../api/errors.ts";

// The asset endpoints (attach, update, detach a session picture, background or music) and the
// session update that saves the host and the order card answer with English, technical text
// ("Invalid request body"). A shop owner who just moved something gets Vietnamese instead. The
// codes are generic, so they are kept here, not in the app-wide table, and only the actions that
// save the stage use them.
const COMMON_ERROR_TEXT: Record<string, string> = {
  BAD_REQUEST:
    "Máy chủ chưa nhận thay đổi này (có thể máy chủ chưa được cập nhật). Khung giữ nguyên như trước. Nếu lặp lại, hãy báo bộ phận hỗ trợ.",
  VALIDATION_ERROR:
    "Máy chủ không chấp nhận thay đổi này nên khung giữ nguyên như trước. Hãy tải lại trang rồi thử lại.",
  NOT_FOUND: "Không tìm thấy mục này, có thể đã được gỡ ở nơi khác. Hãy tải lại trang.",
  SESSION_NOT_EDITABLE:
    "Phiên đang ở trạng thái không cho sửa phần này nữa. Hãy tải lại trang để xem trạng thái mới.",
  INTERNAL_ERROR: "Hệ thống đang bận. Hãy thử lại sau ít phút.",
};

const ASSET_ERROR_TEXT: Record<string, string> = {
  ...COMMON_ERROR_TEXT,
  DUPLICATE_ATTACHMENT: "Mục này đã có trong phiên. Hãy chọn mục khác.",
  ARTIFACT_NOT_READY: "Tệp này chưa xử lý xong. Hãy đợi một lát rồi thêm lại.",
};

// The session update says INVALID_TRANSITION (409) for a session that has ended or changed state.
const LAYOUT_ERROR_TEXT: Record<string, string> = {
  ...COMMON_ERROR_TEXT,
  INVALID_TRANSITION: COMMON_ERROR_TEXT.SESSION_NOT_EDITABLE,
};

export function assetErrorText(code: string | undefined): string | undefined {
  return code ? ASSET_ERROR_TEXT[code] : undefined;
}

export function layoutErrorText(code: string | undefined): string | undefined {
  return code ? LAYOUT_ERROR_TEXT[code] : undefined;
}

// For `promise.catch(...)`: an API-shaped error (a code and a status) of one of the table's codes
// is rethrown as an ApiError with Vietnamese text, its code, status and details kept; anything else
// (a lost connection, an unknown code, a plain error) is rethrown untouched.
function translating(textOf: (code: string | undefined) => string | undefined) {
  return (error: unknown): never => {
    const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
    const text = typeof code === "string" ? textOf(code) : undefined;
    if (!text || typeof status !== "number") throw error;
    const translated = new ApiError(text, code as string, status);
    const source = error as ApiError;
    translated.data = source.data;
    translated.details = source.details;
    translated.retryAfterS = source.retryAfterS;
    throw translated;
  };
}

export const asVietnameseAssetError = translating(assetErrorText);
export const asVietnameseLayoutError = translating(layoutErrorText);
