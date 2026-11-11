import {
  OFF_CONFIG,
  parseConfig,
  parseOrder,
  type MediaOrder,
  type MediaOrderConfig,
  type buildCreateBody,
  type UploadKind,
} from "../features/media-orders/model.ts";
import { ApiError } from "./errors.ts";
import type { ApiTransport } from "./transport";

// Customer manual photo/video orders. Contract: customer-media-orders.openapi.yaml.
// Never a demo fallback: a failed read is an error, never an empty list.
export function createMediaOrdersApi(transport: Pick<ApiTransport, "request">) {
  const base = (tenantID: string) => `/workspaces/${encodeURIComponent(tenantID)}/media-orders`;
  const one = (tenantID: string, orderID: string) =>
    `${base(tenantID)}/${encodeURIComponent(orderID)}`;
  const call = <T>(path: string, o: Record<string, unknown> = {}) =>
    transport.request<T>(path, { fallbackOnError: false, optional: true, ...o });
  const order = (raw: unknown): MediaOrder => {
    const parsed = parseOrder(raw);
    if (!parsed) throw new ApiError("Dữ liệu đơn không hợp lệ.", "MEDIA_ORDER_SHAPE", 502);
    return parsed;
  };

  return {
    // Safe by design: off, forbidden, missing route, network error all mean "feature hidden".
    async getMediaOrderConfig(tenantID: string, signal?: AbortSignal): Promise<MediaOrderConfig> {
      try {
        return parseConfig(await call<unknown>(`${base(tenantID)}/config`, { signal }));
      } catch {
        return OFF_CONFIG;
      }
    },

    async listMediaOrders(tenantID: string, offset = 0, signal?: AbortSignal) {
      const raw = await call<{ orders?: unknown; has_more?: unknown }>(
        `${base(tenantID)}?limit=25&offset=${offset}`,
        { signal },
      );
      // A list that is not an array of valid orders is an error, never "no orders yet".
      if (!raw || !Array.isArray(raw.orders))
        throw new ApiError("Dữ liệu đơn không hợp lệ.", "MEDIA_ORDER_SHAPE", 502);
      return { orders: raw.orders.map(order), hasMore: raw.has_more === true };
    },

    async getMediaOrder(tenantID: string, orderID: string, signal?: AbortSignal) {
      return order(await call<unknown>(one(tenantID, orderID), { signal }));
    },

    // Ticket, then PUT the bytes straight to storage (no cookies, no auth header), then return the file id.
    async uploadMediaOrderFile(tenantID: string, file: File, kind?: UploadKind): Promise<string> {
      const ticket = await call<{
        file_id: string;
        upload_url: string;
        headers?: Record<string, string>;
      }>(`${base(tenantID)}/uploads`, {
        method: "POST",
        body: {
          file_name: file.name.slice(0, 200),
          content_type: file.type,
          size_bytes: file.size,
          // Khe tải (hợp đồng E): mặc định product thì không gửi, giữ nguyên body cho API cũ.
          ...(kind && kind !== "product" ? { kind } : {}),
        },
      });
      let response: Response;
      try {
        response = await fetch(ticket.upload_url, {
          method: "PUT",
          headers: ticket.headers ?? { "Content-Type": file.type },
          body: file,
        });
      } catch {
        throw new ApiError("Chưa tải được ảnh lên. Hãy thử lại.", "FILE_INVALID", 503);
      }
      if (!response.ok)
        throw new ApiError("Chưa tải được ảnh lên. Hãy thử lại.", "FILE_INVALID", 503);
      return ticket.file_id;
    },

    async createMediaOrder(
      tenantID: string,
      body: ReturnType<typeof buildCreateBody>,
      idempotencyKey: string,
    ) {
      return order(await call<unknown>(base(tenantID), { method: "POST", body, idempotencyKey }));
    },

    async cancelMediaOrder(tenantID: string, orderID: string) {
      return order(await call<unknown>(`${one(tenantID, orderID)}/cancel`, { method: "POST" }));
    },

    async replyMediaOrder(tenantID: string, orderID: string, message: string, fileIDs: string[]) {
      return order(
        await call<unknown>(`${one(tenantID, orderID)}/reply`, {
          method: "POST",
          body: { message, ...(fileIDs.length ? { file_ids: fileIDs } : {}) },
        }),
      );
    },

    async requestMediaOrderFix(
      tenantID: string,
      orderID: string,
      body: { reason: string; file_ids: string[]; note?: string },
    ) {
      return order(
        await call<unknown>(`${one(tenantID, orderID)}/fix-request`, { method: "POST", body }),
      );
    },

    async mediaOrderDownloadURL(tenantID: string, orderID: string, fileID: string) {
      return call<{ url: string; file_name: string }>(
        `${one(tenantID, orderID)}/files/${encodeURIComponent(fileID)}/download`,
      );
    },

    // Best-effort balances for the "còn X lượt" line; null when the wallet route is missing or fails.
    async getUnitBalances(tenantID: string, signal?: AbortSignal): Promise<unknown> {
      try {
        return await call<unknown>(`/workspaces/${encodeURIComponent(tenantID)}/wallet`, {
          signal,
        });
      } catch {
        return null;
      }
    },
  };
}
