import { adminBase } from "./client.ts";
import { hasPlatformClaim } from "./session.ts";
import {
  OrderCommandError,
  canonicalOrderId,
  parseCancelResult,
  parseRefundResult,
  type CancelBody,
  type OrderCancelResult,
  type OrderRefundResult,
  type RefundBody,
} from "./orderCommandsContracts.ts";

/** Everything the orders list needs to act on an order; the real client and the preview both implement it. */
export interface OrderCommandsApi {
  cancel(orderId: string, body: CancelBody): Promise<OrderCancelResult>;
  refund(orderId: string, body: RefundBody): Promise<OrderRefundResult>;
}

async function post(
  token: string,
  orderId: string,
  action: "cancel" | "refund",
  body: CancelBody | RefundBody,
): Promise<unknown> {
  if (!hasPlatformClaim(token)) throw new OrderCommandError(403);
  const id = canonicalOrderId(orderId);
  const response = await fetch(
    `${adminBase()}/platform-admin/orders/${encodeURIComponent(id)}/${action}`,
    {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Livento-Client": "web",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) {
    const parsed: unknown = await response.json().catch(() => null);
    const error =
      parsed && typeof parsed === "object" ? (parsed as { error?: unknown }).error : null;
    const code = error && typeof error === "object" ? (error as { code?: unknown }).code : "";
    throw new OrderCommandError(response.status, typeof code === "string" ? code : "");
  }
  // 2xx but unreadable: the server did act, so callers must not treat it as "not done".
  return response.json().catch(() => {
    throw new OrderCommandError(response.status, "UNREADABLE_RESPONSE");
  });
}

export function createOrderCommandsApi(token: string): OrderCommandsApi {
  return {
    async cancel(orderId, body) {
      return parseCancelResult(await post(token, orderId, "cancel", body));
    },
    async refund(orderId, body) {
      return parseRefundResult(await post(token, orderId, "refund", body));
    },
  };
}
