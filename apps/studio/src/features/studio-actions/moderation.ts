import type React from "react";
import { api } from "../../api";
import type { ModerationQueueItem, RuleEvaluationResult, StreamSession } from "../../types";

interface ModerationContext {
  moderationText: string;
  setToast: React.Dispatch<React.SetStateAction<string>>;
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  activeTenantID: string;
  setModerationResult: React.Dispatch<React.SetStateAction<RuleEvaluationResult | null>>;
  selectedStream: StreamSession;
  setModerationItems: React.Dispatch<React.SetStateAction<ModerationQueueItem[]>>;
}

export function createModerationActions(context: ModerationContext) {
  const {
    moderationText,
    setToast,
    runAction,
    activeTenantID,
    setModerationResult,
    selectedStream,
    setModerationItems,
  } = context;
  async function evaluateModeration() {
    if (moderationText.trim().length < 2) {
      setToast("Vui lòng nhập nội dung cần kiểm duyệt.");
      return;
    }
    await runAction(
      "moderation-evaluate",
      "Kiểm tra kiểm duyệt",
      () => api.evaluateModeration(activeTenantID, moderationText),
      (result) => {
        setModerationResult(result);
        if (!result.passed) {
          const item: ModerationQueueItem = {
            id: `mod-${Date.now()}`,
            tenant_id: activeTenantID,
            session_id: selectedStream.id,
            platform: "tiktok",
            source_type: "chat_message",
            subject_type: "product_claim",
            author_username: "người xem web",
            content_text: moderationText,
            content_language: "vi",
            categories: result.categories,
            severity: result.severity,
            priority: result.priority,
            status: "pending",
            risk_score: result.risk_score,
            policy_reason: result.policy_reason,
            created_at: new Date().toISOString(),
          };
          setModerationItems((current) => [item, ...current]);
        }
      },
    );
  }

  async function approveModeration(item: ModerationQueueItem) {
    await runAction(
      `mod-${item.id}`,
      "Duyệt mục kiểm duyệt",
      () =>
        api.decideModeration(
          activeTenantID,
          item.id,
          "approve",
          "Đã kiểm tra và nội dung an toàn.",
        ),
      (updated) => {
        setModerationItems((current) => current.map((row) => (row.id === item.id ? updated : row)));
      },
    );
  }
  return { evaluateModeration, approveModeration };
}
