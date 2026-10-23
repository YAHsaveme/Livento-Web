import type { ModerationQueueEvent, ModerationQueueItem } from "../../types";

// P0-FB-015: a manual approval of a chat item records the decision and, in the
// API, either one pending publication or an audited approved_not_delivered
// event. The decision response never says "delivered", so the UI must not either.
export type ApprovalOutcome =
  | { kind: "none" }
  | { kind: "awaiting_delivery"; label: string; detail: string }
  | { kind: "not_delivered"; reason: string; label: string; detail: string };

export const notDeliveredReasonLabels: Record<string, string> = {
  hard_expired: "bình luận đã quá hạn tính từ thời điểm gốc",
  session_not_live: "phiên chưa hoặc không còn phát trực tiếp",
  binding_inactive: "phiên đang phát không còn khớp với bình luận này",
  missing_original_time: "thiếu thời điểm gốc của bình luận",
  no_canonical_message: "không còn bản gốc của bình luận để chuyển cho người dẫn AI",
};

export function approvalOutcome(
  item: ModerationQueueItem,
  events: ModerationQueueEvent[] | null | undefined,
): ApprovalOutcome {
  if (item.source_type !== "chat_message" || item.status !== "approved") return { kind: "none" };
  const notDelivered = (events ?? []).find(
    (event) => event.event_type === "approved_not_delivered",
  );
  if (notDelivered) {
    const raw = notDelivered.metadata?.reason ?? notDelivered.reason;
    const reason = typeof raw === "string" ? raw : "";
    const why = notDeliveredReasonLabels[reason] ?? "lý do chưa được ghi nhận";
    return {
      kind: "not_delivered",
      reason,
      label: "Đã duyệt · không chuyển cho người dẫn AI",
      detail: `Quyết định duyệt đã được lưu nhưng bình luận không được chuyển cho người dẫn AI: ${why}.`,
    };
  }
  return {
    kind: "awaiting_delivery",
    label: "Đã duyệt · chưa xác nhận đã chuyển",
    detail:
      "Quyết định duyệt đã được lưu. Duyệt không có nghĩa là người dẫn AI đã nhận hay đã trả lời bình luận này.",
  };
}

// Items whose outcome should be (re)read: approved chat items with no
// approved_not_delivered event known yet. Capped; ponytail: 20 most recent per
// visit, add a server-side outcome field on the queue item if that is not enough.
export function itemsNeedingOutcome(
  items: ModerationQueueItem[],
  known: Record<string, ModerationQueueEvent[]>,
  cap = 20,
): ModerationQueueItem[] {
  return items
    .filter((item) => approvalOutcome(item, known[item.id]).kind === "awaiting_delivery")
    .slice(0, cap);
}

export async function fetchApprovalEvents(
  list: (itemID: string) => Promise<ModerationQueueEvent[]>,
  items: ModerationQueueItem[],
): Promise<Record<string, ModerationQueueEvent[]>> {
  const settled = await Promise.allSettled(items.map((item) => list(item.id)));
  const out: Record<string, ModerationQueueEvent[]> = {};
  settled.forEach((result, index) => {
    if (result.status === "fulfilled") out[items[index].id] = result.value;
  });
  return out;
}
