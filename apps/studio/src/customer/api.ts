import { api, ApiError } from "../api";
import type { ApiEnvelope } from "../types";
import { checkoutAttempt, saveCheckoutAttempt } from "./checkoutAttempt";
import { validatePaymentCapabilities } from "./checkoutProvider";
import type {
  CheckoutSession,
  Inquiry,
  InquiryInput,
  PaymentOrder,
  PaymentProvider,
  PaymentCapabilities,
  PlanCatalog,
  ServicePlan,
  Subscription,
  SupportSession,
} from "./types";

const legacySupportTokenKey = "livento.support_token";
const conversationKey = "livento.support_conversation";
let supportAccessToken = "";

const CHECKOUT_TIMEOUT_MS = 30_000;
// One checkout chain per purchase identity at a time in this tab; later callers share its result.
const inflight = new Map<string, Promise<CheckoutSession>>();

export class CustomerApi {
  async getPaymentCapabilities(): Promise<PaymentCapabilities> {
    return validatePaymentCapabilities(
      await this.request<unknown>("/customer/payments/capabilities", {
        signal: AbortSignal.timeout(10_000),
      }),
    );
  }

  async listPlans(): Promise<ServicePlan[]> {
    return this.request<ServicePlan[]>("/customer/plans");
  }

  /** Credit-only packs ("nạp thêm phút"): never part of the plan catalog. */
  async listTopups(): Promise<ServicePlan[]> {
    return this.request<ServicePlan[]>("/customer/topups");
  }

  async getPlanCatalog(): Promise<PlanCatalog> {
    return this.request<PlanCatalog>("/customer/plans/catalog");
  }

  async createInquiry(input: InquiryInput): Promise<Inquiry> {
    return this.request<Inquiry>("/customer/inquiries", { method: "POST", body: input });
  }

  async startConversation(
    message: string,
    profile?: { fullName?: string; email?: string },
  ): Promise<SupportSession> {
    const session = await this.request<SupportSession>("/customer/support/conversations", {
      method: "POST",
      body: { message, full_name: profile?.fullName || "", email: profile?.email || "" },
    });
    supportAccessToken = session.access_token || "";
    window.sessionStorage.removeItem(legacySupportTokenKey);
    window.sessionStorage.setItem(conversationKey, session.conversation_id);
    return session;
  }

  async replyConversation(message: string): Promise<SupportSession> {
    const conversationID = window.sessionStorage.getItem(conversationKey) || "";
    const supportToken = supportAccessToken;
    window.sessionStorage.removeItem(legacySupportTokenKey);
    if (!conversationID || !supportToken)
      throw new ApiError(
        "Phiên hỗ trợ đã hết hạn. Vui lòng bắt đầu cuộc trò chuyện mới.",
        "SUPPORT_SESSION_EXPIRED",
        401,
      );
    return this.request<SupportSession>(
      `/customer/support/conversations/${encodeURIComponent(conversationID)}/messages`,
      {
        method: "POST",
        body: { message },
        headers: { "X-Support-Token": supportToken },
      },
    );
  }

  async createCheckout(
    tenantID: string,
    planCode: string,
    provider: PaymentProvider,
    fresh = false,
  ): Promise<CheckoutSession> {
    const identity = JSON.stringify([api.userID, tenantID, planCode, provider]);
    const storage = window.sessionStorage;
    if (fresh) saveCheckoutAttempt(storage, identity, null);
    // Concurrent callers for one purchase share the WHOLE chain (send, key rotation, one retry),
    // so a dead key is rotated once for the group.
    const shared = inflight.get(identity);
    if (shared) return shared;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The deadline covers everything, including a hung sign-in refresh that fetch's signal cannot reach.
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(Object.assign(new Error("Checkout timed out"), { name: "AbortError" }));
      }, CHECKOUT_TIMEOUT_MS);
    });
    const send = (key: string) =>
      this.request<CheckoutSession>(
        `/workspaces/${encodeURIComponent(tenantID)}/billing/checkout`,
        {
          method: "POST",
          body: { plan_code: planCode, provider },
          headers: { "Idempotency-Key": key },
          authenticated: true,
          signal: controller.signal,
        },
      );
    const run = async (): Promise<CheckoutSession> => {
      let attempt = checkoutAttempt(storage, identity);
      let session: CheckoutSession;
      try {
        session = await send(attempt.key);
      } catch (error) {
        // 400 = the key's order is failed/expired/cancelled or has no link: it can never succeed,
        // so start over once with a new key. Network/5xx/timeout keep the key (outcome unknown).
        // ponytail: 400 is not exclusive to dead keys; a dedicated API error code would be exact.
        if (!(error instanceof ApiError) || error.status !== 400 || controller.signal.aborted)
          throw error;
        saveCheckoutAttempt(storage, identity, null);
        attempt = checkoutAttempt(storage, identity);
        session = await send(attempt.key);
      }
      // A chain that already timed out must not write state or look successful.
      if (controller.signal.aborted) throw new DOMException("Checkout timed out", "AbortError");
      if (session.provider !== provider)
        throw new Error("Cổng thanh toán trả về không khớp lựa chọn. Vui lòng thử lại.");
      saveCheckoutAttempt(storage, identity, { ...attempt, orderID: session.order_id });
      return session;
    };
    const chain = run();
    chain.catch(() => {}); // a loser of the race must not become an unhandled rejection
    const flight = Promise.race([chain, deadline]).finally(() => {
      clearTimeout(timer);
      inflight.delete(identity);
    });
    inflight.set(identity, flight);
    return flight;
  }

  async getPaymentOrder(tenantID: string, orderID: string): Promise<PaymentOrder> {
    return this.request<PaymentOrder>(
      `/workspaces/${encodeURIComponent(tenantID)}/billing/orders/${encodeURIComponent(orderID)}`,
      { authenticated: true },
    );
  }

  async getEntitlements(tenantID: string): Promise<Subscription> {
    return this.request<Subscription>(
      `/workspaces/${encodeURIComponent(tenantID)}/billing/entitlements`,
      { authenticated: true },
    );
  }

  private async request<T>(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      headers?: Record<string, string>;
      authenticated?: boolean;
      signal?: AbortSignal;
    } = {},
  ): Promise<T> {
    const execute = () => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Livento-Client": "web",
        ...options.headers,
      };
      if (api.token) headers.Authorization = `Bearer ${api.token}`;
      return fetch(`${api.baseURL}${path}`, {
        method: options.method || "GET",
        credentials: "include",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
      });
    };

    let response = await execute();
    if (response.status === 401 && options.authenticated && (await api.refreshSession()))
      response = await execute();
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? ((await response.json()) as ApiEnvelope<T> | T)
      : null;
    if (!response.ok) {
      const envelope =
        payload && typeof payload === "object" && "success" in payload
          ? (payload as ApiEnvelope<T>)
          : null;
      throw new ApiError(
        envelope?.error?.message || "Hệ thống chưa thể hoàn tất yêu cầu.",
        envelope?.error?.code || "HTTP_ERROR",
        response.status,
      );
    }
    if (!payload)
      throw new ApiError("API trả về định dạng không hợp lệ.", "INVALID_RESPONSE", response.status);
    if (typeof payload === "object" && "success" in payload) {
      const envelope = payload as ApiEnvelope<T>;
      if (!envelope.success || envelope.data === undefined)
        throw new ApiError(
          envelope.error?.message || "Yêu cầu thất bại.",
          envelope.error?.code || "API_ERROR",
          response.status,
        );
      return envelope.data;
    }
    return payload as T;
  }
}

export const customerApi = new CustomerApi();
