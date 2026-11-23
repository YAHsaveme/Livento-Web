import { ApiError } from "../../api/errors.ts";

// The asset endpoints (attach, update, detach a session picture, background or music) answer with
// English, technical text ("Invalid request body"). A shop owner who just moved a picture gets
// Vietnamese instead. The codes are generic, so they are kept here, not in the app-wide table.
const ASSET_ERROR_TEXT: Record<string, string> = {
  BAD_REQUEST:
    "Máy chủ chưa nhận thay đổi này (có thể máy chủ chưa được cập nhật). Khung giữ nguyên như trước. Nếu lặp lại, hãy báo bộ phận hỗ trợ.",
  VALIDATION_ERROR:
    "Máy chủ không chấp nhận thay đổi này nên khung giữ nguyên như trước. Hãy tải lại trang rồi thử lại.",
  NOT_FOUND: "Không tìm thấy mục này, có thể đã được gỡ ở nơi khác. Hãy tải lại trang.",
  SESSION_NOT_EDITABLE:
    "Phiên đang ở trạng thái không cho sửa phần này nữa. Hãy tải lại trang để xem trạng thái mới.",
  DUPLICATE_ATTACHMENT: "Mục này đã có trong phiên. Hãy chọn mục khác.",
  ARTIFACT_NOT_READY: "Tệp này chưa xử lý xong. Hãy đợi một lát rồi thêm lại.",
  INTERNAL_ERROR: "Hệ thống đang bận. Hãy thử lại sau ít phút.",
};

export function assetErrorText(code: string | undefined): string | undefined {
  return code ? ASSET_ERROR_TEXT[code] : undefined;
}

// For `promise.catch(asVietnameseAssetError)`: an API-shaped error (a code and a status) of one of
// the asset codes is rethrown as an ApiError with Vietnamese text, its code, status and details
// kept; anything else (a lost connection, an unknown code, a plain error) is rethrown untouched.
export function asVietnameseAssetError(error: unknown): never {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  const text = typeof code === "string" ? assetErrorText(code) : undefined;
  if (!text || typeof status !== "number") throw error;
  const translated = new ApiError(text, code as string, status);
  const source = error as ApiError;
  translated.data = source.data;
  translated.details = source.details;
  translated.retryAfterS = source.retryAfterS;
  throw translated;
}
