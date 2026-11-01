import { parseSettings, parseTracking } from "../features/order-tracking/adapter";
import type {
  OrderSettings,
  OrderSettingsBody,
  OrderTracking,
} from "../features/order-tracking/types";
import type { ApiTransport } from "./transport";

// "Chốt qua comment". Never a demo fallback (no mock): a failed read is an error, never zeros.
export function createOrderTrackingApi(transport: ApiTransport) {
  const base = (tenantID: string, sessionID: string) =>
    `/workspaces/${encodeURIComponent(tenantID)}/ai-runtime/sessions/${encodeURIComponent(sessionID)}/order-tracking`;
  return {
    async getOrderTracking(
      tenantID: string,
      sessionID: string,
      signal?: AbortSignal,
    ): Promise<OrderTracking> {
      const raw = await transport.request<unknown>(base(tenantID, sessionID), {
        fallbackOnError: false,
        optional: true,
        signal,
      });
      return parseTracking(raw);
    },

    async getOrderSettings(
      tenantID: string,
      sessionID: string,
      signal?: AbortSignal,
    ): Promise<OrderSettings> {
      const raw = await transport.request<unknown>(`${base(tenantID, sessionID)}/settings`, {
        fallbackOnError: false,
        optional: true,
        signal,
      });
      return parseSettings(raw);
    },

    async setOrderSettings(
      tenantID: string,
      sessionID: string,
      body: OrderSettingsBody,
    ): Promise<OrderSettings> {
      const raw = await transport.request<unknown>(`${base(tenantID, sessionID)}/settings`, {
        method: "PUT",
        body,
        fallbackOnError: false,
        optional: true,
      });
      return parseSettings(raw);
    },
  };
}
