import { adminBase } from "./client.ts";
import { hasPlatformClaim } from "./session.ts";
import {
  parseNoteEnvelope,
  parseNoteList,
  parseTeamOrderEnvelope,
  parseTeamOrderPage,
  type MediaNote,
  resultFileProblem,
  type TeamOrder,
  type TeamOrderPage,
} from "./mediaOrderContracts.ts";
import { creditUUID } from "./creditContracts.ts";

export interface MediaOrderQuery {
  status?: string;
  order_type?: "photo" | "video";
  assignee?: "unassigned" | "me";
  sort?: "oldest" | "newest";
  limit: number;
  offset: number;
}
/** Everything the queue screen needs; the real client and the preview both implement it. */
export interface MediaOrdersApi {
  list(query: MediaOrderQuery, signal: AbortSignal): Promise<TeamOrderPage>;
  get(id: string, signal: AbortSignal): Promise<TeamOrder>;
  /** A fresh short-lived URL for an input or result file. */
  downloadUrl(id: string, fileId: string, signal: AbortSignal): Promise<string>;
  claim(id: string): Promise<TeamOrder>;
  needsInfo(id: string, message: string): Promise<TeamOrder>;
  /** Upload the files (presigned PUT each), attach them, and return the order. */
  uploadResults(
    order: TeamOrder,
    files: File[],
    onProgress: (done: number) => void,
  ): Promise<TeamOrder>;
  deliver(id: string, note: string): Promise<TeamOrder>;
  decideFix(id: string, decision: "accept" | "reject", reason: string): Promise<TeamOrder>;
  refund(id: string, reason: string): Promise<TeamOrder>;
  /** Internal team notes, oldest first. Never visible to customers. */
  listNotes(id: string, signal: AbortSignal): Promise<MediaNote[]>;
  addNote(id: string, text: string): Promise<MediaNote>;
}

export class MediaOrderError extends Error {
  public readonly status: number;
  public readonly code: string;
  constructor(status: number, code: string) {
    super("MEDIA_ORDER_FAILED");
    this.status = status;
    this.code = code;
  }
}
const messages: Record<string, string> = {
  ORDER_ALREADY_CLAIMED: "Đơn này đã có người khác nhận. Tải lại danh sách để xem.",
  ORDER_STATE_CONFLICT: "Trạng thái đơn đã thay đổi. Tải lại đơn rồi thử lại.",
  FILE_INVALID: "File chưa hợp lệ: thiếu, sai loại hoặc quá dung lượng. Kiểm tra rồi tải lại.",
  FILE_EXPIRED: "File đã bị xóa theo chính sách lưu trữ 30 ngày.",
  STORAGE_UNAVAILABLE: "Kho lưu trữ tạm thời chưa sẵn sàng. Thử lại sau ít phút.",
  VALIDATION_ERROR: "Thông tin chưa hợp lệ. Kiểm tra nội dung đã nhập.",
  PLATFORM_ADMIN_INVALID_REQUEST: "Thông tin chưa hợp lệ. Kiểm tra nội dung đã nhập.",
  NOT_FOUND: "Không tìm thấy đơn hoặc file này.",
  PLATFORM_ADMIN_INSUFFICIENT_SCOPE: "Tài khoản này chưa được cấp quyền xử lý đơn ảnh và video.",
  PLATFORM_ADMIN_RATE_LIMITED:
    "Thao tác quá nhanh (giới hạn 30 yêu cầu mỗi phút). Chờ một lát rồi bấm tải lại: các file đã tải xong không phải tải lại.",
  PLATFORM_ADMIN_OWNER_UNAVAILABLE: "Hệ thống đơn hàng tạm thời chưa sẵn sàng. Thử lại sau.",
  PLATFORM_ADMIN_AUDIT_UNAVAILABLE:
    "Chưa ghi được nhật ký truy cập nên chưa thực hiện. Thử lại sau.",
  MEDIA_ORDERS_DISABLED: "Tính năng đặt ảnh và video đang tắt.",
};
export function mediaOrderErrorText(error: unknown): string {
  if (error instanceof MediaOrderError) {
    if (messages[error.code]) return messages[error.code];
    if (error.status === 401 || error.status === 403)
      return "Bạn không có quyền thực hiện thao tác này.";
    if (error.status === 429) return messages.PLATFORM_ADMIN_RATE_LIMITED;
  }
  if (error instanceof Error && error.message.startsWith("FILE_PROBLEM:"))
    return error.message.slice("FILE_PROBLEM:".length);
  return "Chưa thực hiện được. Kiểm tra kết nối rồi thử lại; thao tác ghi có thể chưa hoàn tất, hãy tải lại đơn.";
}

async function call(
  token: string,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!hasPlatformClaim(token)) throw new MediaOrderError(403, "");
  const response = await fetch(`${adminBase()}/platform-admin/media-orders${path}`, {
    method,
    signal,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Livento-Client": "web",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const parsed: unknown = await response.json().catch(() => null);
    const error =
      parsed && typeof parsed === "object" ? (parsed as { error?: unknown }).error : null;
    const code = error && typeof error === "object" ? (error as { code?: unknown }).code : "";
    throw new MediaOrderError(response.status, typeof code === "string" ? code : "");
  }
  // A 2xx whose body cannot be read: the server did act, so callers must not treat it as "not done".
  return response.json().catch(() => {
    throw new MediaOrderError(response.status, "UNREADABLE_RESPONSE");
  });
}
/** The request reached the server and was answered 2xx, but the answer could not be used. */
export const answeredButUnreadable = (e: unknown) =>
  e instanceof MediaOrderError && e.status >= 200 && e.status < 300;
/** The server refused the request outright (4xx other than rate limit): nothing was stored. */
export const refusedByServer = (e: unknown) =>
  e instanceof MediaOrderError && e.status >= 400 && e.status < 500 && e.status !== 429;

/** The API takes 1 to 60 result files per attach call. */
export const maxResultFiles = 60;
export function createMediaOrdersApi(token: string): MediaOrdersApi {
  // Files already stored for an order, so a retry after a failure in the middle of a batch does not upload them again.
  // Keyed by the File object itself: metadata cannot tell two files with different content apart.
  const stored = new WeakMap<File, { orderId: string; fileId: string }>();
  const forget = (orderId: string, files: File[]) => {
    for (const f of files) if (stored.get(f)?.orderId === orderId) stored.delete(f);
  };
  const order = async (path: string, body?: unknown) =>
    parseTeamOrderEnvelope(await call(token, "POST", path, body ?? {}));
  const id = (value: string) => creditUUID(value);
  return {
    async list(query, signal) {
      const params = new URLSearchParams({
        limit: String(query.limit),
        offset: String(query.offset),
      });
      for (const key of ["status", "order_type", "assignee", "sort"] as const)
        if (query[key]) params.set(key, query[key]);
      return parseTeamOrderPage(await call(token, "GET", `?${params}`, undefined, signal));
    },
    async get(orderId, signal) {
      const data = parseTeamOrderEnvelope(
        await call(token, "GET", `/${id(orderId)}`, undefined, signal),
      );
      if (data.id !== id(orderId)) throw Error("MISMATCHED_RESPONSE_SCOPE");
      return data;
    },
    async downloadUrl(orderId, fileId, signal) {
      const v = (await call(
        token,
        "GET",
        `/${id(orderId)}/files/${id(fileId)}/download`,
        undefined,
        signal,
      )) as { data?: { url?: unknown } };
      const url = typeof v?.data?.url === "string" ? v.data.url : "";
      if (!/^https:\/\//i.test(url)) throw Error("INVALID_DOWNLOAD_URL");
      return url;
    },
    claim: (orderId) => order(`/${id(orderId)}/claim`),
    needsInfo: (orderId, message) => order(`/${id(orderId)}/needs-info`, { message }),
    deliver: (orderId, note) => order(`/${id(orderId)}/deliver`, note ? { note } : {}),
    decideFix: (orderId, decision, reason) =>
      order(`/${id(orderId)}/fix-decision`, { decision, ...(reason ? { reason } : {}) }),
    refund: (orderId, reason) => order(`/${id(orderId)}/refund`, { reason }),
    async listNotes(orderId, signal) {
      return parseNoteList(await call(token, "GET", `/${id(orderId)}/notes`, undefined, signal));
    },
    async addNote(orderId, text) {
      const raw = await call(token, "POST", `/${id(orderId)}/notes`, { text });
      try {
        return parseNoteEnvelope(raw);
      } catch {
        throw new MediaOrderError(201, "UNREADABLE_RESPONSE");
      }
    },
    async uploadResults(target, files, onProgress) {
      // Check every file first so nothing is uploaded when one of them cannot be accepted.
      if (files.length < 1 || files.length > maxResultFiles)
        throw Error(`FILE_PROBLEM:Mỗi lần tải lên nhận từ 1 đến ${maxResultFiles} file.`);
      for (const file of files) {
        const problem = resultFileProblem(target.order_type, file);
        if (problem) throw Error(`FILE_PROBLEM:${problem}`);
      }
      const fileIds: string[] = [];
      for (const file of files) {
        const known = stored.get(file);
        if (known && known.orderId === target.id) {
          fileIds.push(known.fileId);
          onProgress(fileIds.length);
          continue;
        }
        const ticket = (await call(token, "POST", `/${id(target.id)}/result-uploads`, {
          file_name: file.name.slice(0, 200),
          content_type: file.type,
          size_bytes: file.size,
        })) as { data?: { file_id?: unknown; upload_url?: unknown; headers?: unknown } };
        const t = ticket.data;
        if (typeof t?.upload_url !== "string" || !/^https:\/\//i.test(t.upload_url))
          throw Error("INVALID_UPLOAD_TICKET");
        const put = await fetch(t.upload_url, {
          method: "PUT",
          credentials: "omit",
          headers:
            t.headers && typeof t.headers === "object"
              ? (t.headers as Record<string, string>)
              : { "Content-Type": file.type },
          body: file,
        });
        if (!put.ok) throw new MediaOrderError(put.status, "STORAGE_UNAVAILABLE");
        const fileId = creditUUID(t.file_id);
        stored.set(file, { orderId: target.id, fileId });
        fileIds.push(fileId);
        onProgress(fileIds.length);
      }
      try {
        const result = await order(`/${id(target.id)}/results`, { file_ids: fileIds });
        forget(target.id, files);
        return result;
      } catch (error) {
        // The server refused the stored objects: forget them so the next try uploads fresh copies.
        if (error instanceof MediaOrderError && error.code === "FILE_INVALID")
          forget(target.id, files);
        throw error;
      }
    },
  };
}
