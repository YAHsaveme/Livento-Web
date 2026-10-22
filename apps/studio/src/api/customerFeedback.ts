import type { ApiTransport } from "./transport";

export const customerFeedbackCategories = [
  "product",
  "livestream",
  "ai_quality",
  "billing",
  "usability",
  "support",
  "other",
] as const;

export type CustomerFeedbackCategory = (typeof customerFeedbackCategories)[number];

export interface CustomerFeedbackInput {
  category: CustomerFeedbackCategory;
  rating?: number;
  message: string;
  allow_follow_up: boolean;
}

export interface CustomerFeedback {
  id: string;
  category: CustomerFeedbackCategory;
  rating?: number;
  message: string;
  allow_follow_up: boolean;
  source: "studio";
  created_at: string;
}

export function isCustomerFeedbackInputValid(input: CustomerFeedbackInput): boolean {
  if (!customerFeedbackCategories.includes(input.category)) return false;
  if (
    input.rating !== undefined &&
    (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
  ) {
    return false;
  }
  const length = Array.from(input.message.trim()).length;
  return length >= 2 && length <= 4000;
}

export function createCustomerFeedbackApi(transport: ApiTransport) {
  return {
    submitCustomerFeedback(
      tenantID: string,
      input: CustomerFeedbackInput,
    ): Promise<CustomerFeedback> {
      if (!transport.token) return Promise.reject(new Error("Merchant authentication required"));
      const workspace = tenantID.trim();
      if (!workspace || !isCustomerFeedbackInputValid(input)) {
        return Promise.reject(new Error("Customer feedback is invalid"));
      }
      return transport.request<CustomerFeedback>(
        `/workspaces/${encodeURIComponent(workspace)}/customer/feedback`,
        {
          method: "POST",
          body: {
            category: input.category,
            rating: input.rating,
            message: input.message.trim(),
            allow_follow_up: input.allow_follow_up,
          },
        },
      );
    },
  };
}
