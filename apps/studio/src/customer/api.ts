import { api, ApiError } from "../api";
import type { ApiEnvelope } from "../types";
import { CHECKOUT_PROVIDER } from "./checkoutProvider";
import { checkoutAttempt, saveCheckoutAttempt } from "./checkoutAttempt";
import type {
  CheckoutSession,
  Inquiry,
  InquiryInput,
  PaymentOrder,
  PaymentProvider,
  PlanCatalog,
  ServicePlan,
  Subscription,
  SupportSession,
} from "./types";

const legacySupportTokenKey = "livento.support_token";
const conversationKey = "livento.support_conversation";
let supportAccessToken = "";

export class CustomerApi {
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
    provider: PaymentProvider = CHECKOUT_PROVIDER,
  ): Promise<CheckoutSession> {
    const identity = JSON.stringify([api.userID, tenantID, planCode, provider]);
    const storage = window.sessionStorage;
    let attempt = checkoutAttempt(storage, identity);
    if (attempt.orderID) {
      // Only a confirmed terminal order permits a new purchase. A failed lookup keeps the old key.
      const order = await this.getPaymentOrder(tenantID, attempt.orderID);
      if (["paid", "failed", "cancelled", "expired"].includes(order.status)) {
        saveCheckoutAttempt(storage, identity, null);
        attempt = checkoutAttempt(storage, identity);
      }
    }
    const session = await this.request<CheckoutSession>(
      `/workspaces/${encodeURIComponent(tenantID)}/billing/checkout`,
      {
        method: "POST",
        body: { plan_code: planCode, provider },
        headers: { "Idempotency-Key": attempt.key },
        authenticated: true,
      },
    );
    saveCheckoutAttempt(storage, identity, { ...attempt, orderID: session.order_id });
    return session;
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
