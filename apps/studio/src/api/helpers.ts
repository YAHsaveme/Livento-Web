import type { ApiEnvelope } from "../types";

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
