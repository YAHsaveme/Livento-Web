import type { OrderCommandsApi } from "./orderCommandsApi.ts";
import { OrderCommandError, parseRefundResult } from "./orderCommandsContracts.ts";

// Preview and test double. Order ...0003 has units already used (needs acknowledge_used_units);
// order ...0004 has a customer who is live (the first refund attempt is refused, the repeat works).
export const mockUsedUnitsOrderId = "81000000-0000-4000-8000-000000000003";
export const mockLiveOrderId = "81000000-0000-4000-8000-000000000004";
export function createMockOrderCommandsApi(): OrderCommandsApi {
  const liveAttempts = new Set<string>();
  return {
    async cancel(orderId) {
      return { order_id: orderId, status: "cancelled", replayed: false };
    },
    async refund(orderId, body) {
      if (orderId === mockUsedUnitsOrderId && !body.acknowledge_used_units)
        throw new OrderCommandError(409, "REFUND_UNITS_ALREADY_USED");
      if (orderId === mockLiveOrderId && !liveAttempts.has(orderId)) {
        liveAttempts.add(orderId);
        throw new OrderCommandError(409, "TENANT_LIVE_SESSION_ACTIVE");
      }
      const used = orderId === mockUsedUnitsOrderId;
      return parseRefundResult({
        order_id: orderId,
        state: "refunded",
        amount_vnd: body.amount_vnd,
        reason: body.reason,
        operator: "preview",
        provider_reference: body.provider_reference ?? null,
        requested_at: "2026-11-09T02:00:00Z",
        completed_at: "2026-11-09T02:00:01Z",
        partial_clawback: used,
        minutes_ms: {
          granted: 3600000,
          recovered: used ? 2400000 : 3600000,
          unrecovered: used ? 1200000 : 0,
        },
        photo_units: { granted: 10, recovered: used ? 6 : 10, unrecovered: used ? 4 : 0 },
        video_units: { granted: 2, recovered: 2, unrecovered: 0 },
        replayed: false,
      });
    },
  };
}
