import { defaultTenantID, moderationItems, workspaces } from "../mockData";
import type { ModerationQueueEvent, ModerationQueueItem, RuleEvaluationResult } from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createModerationApi(transport: ApiTransport) {
  const actions = {
    async evaluateModeration(tenantID: string, contentText: string): Promise<RuleEvaluationResult> {
      const normalized = contentText.toLowerCase();
      const risk =
        normalized.includes("chữa khỏi") ||
        normalized.includes("cam kết") ||
        normalized.includes("bảo đảm")
          ? 0.88
          : 0.16;
      return transport.request<RuleEvaluationResult>(
        `/workspaces/${tenantID}/moderation/evaluate`,
        {
          method: "POST",
          body: {
            platform: "tiktok",
            source_type: "chat_message",
            subject_type: "product_claim",
            content_text: contentText,
            content_language: "vi",
          },
          mock: {
            version: "mock-rules-v1",
            action: risk > 0.7 ? "review" : "allow",
            status: risk > 0.7 ? "pending" : "approved",
            severity: risk > 0.7 ? "high" : "low",
            priority: Math.round(risk * 100),
            risk_score: risk,
            categories: risk > 0.7 ? ["claim cần kiểm duyệt"] : ["phản hồi an toàn"],
            policy_reason:
              risk > 0.7
                ? "Có claim cần kiểm duyệt trước khi AI trả lời."
                : "Nội dung an toàn để phản hồi.",
            passed: risk <= 0.7,
          },
        },
      );
    },

    async listModerationQueue(
      tenantID = defaultTenantID,
    ): Promise<{ items: ModerationQueueItem[]; limit: number; offset: number }> {
      const result = await transport.request<{
        items: ModerationQueueItem[] | null;
        limit: number;
        offset: number;
      }>(`/workspaces/${tenantID}/moderation/queue/`, {
        mock: { items: moderationItems, limit: 50, offset: 0 },
      });
      return { ...result, items: asArray(result.items) };
    },

    // Audit trail of one item. The only place a manual chat approval that was
    // never delivered (approved_not_delivered) becomes visible.
    async listModerationQueueEvents(
      tenantID: string,
      itemID: string,
    ): Promise<ModerationQueueEvent[]> {
      const result = await transport.request<{ events?: ModerationQueueEvent[] | null }>(
        `/workspaces/${tenantID}/moderation/queue/${itemID}/events?limit=200`,
        { mock: { events: [] }, fallbackOnError: false },
      );
      return asArray(result.events);
    },

    async decideModeration(
      tenantID: string,
      itemID: string,
      action: string,
      reason: string,
    ): Promise<ModerationQueueItem> {
      return transport.request<ModerationQueueItem>(
        `/workspaces/${tenantID}/moderation/queue/${itemID}/decision`,
        {
          method: "POST",
          body: { action, reason, reviewer_id: transport.userID },
          mock: {
            ...moderationItems[0],
            id: itemID,
            status:
              action === "approve" ? "approved" : action === "block" ? "blocked" : "escalated",
            decision_reason: reason,
          } as ModerationQueueItem,
        },
      );
    },
  };
  return actions;
}
