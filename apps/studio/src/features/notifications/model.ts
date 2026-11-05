import type { InboxNotification, InboxPage } from "@livento/web-contract";

export function creditNotificationCopy(
  item: Pick<InboxNotification, "kind" | "title" | "plain_text">,
) {
  if (item.kind === "balance_low")
    return { title: "Credit sắp hết", body: "Xem số dư và nạp thêm credit để tiếp tục live." };
  if (item.kind === "credit_exhausted")
    return {
      title: "Credit đã hết",
      body: "Nạp thêm credit để tiếp tục live. Xem trạng thái phiên trong Studio.",
    };
  return { title: item.title, body: item.plain_text };
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const kinds = [
  "payment_received",
  "credit_granted",
  "balance_low",
  "credit_exhausted",
  "session_ended",
  "facebook_expiring",
  "facebook_expired",
];
const actions = ["billing", "usage", "history", "connections"];
function itemValid(value: unknown): value is InboxNotification {
  if (!value || typeof value !== "object") return false;
  const n = value as InboxNotification;
  return (
    uuid.test(n.id) &&
    kinds.includes(n.kind) &&
    [
      "",
      "completed",
      "failed_to_start",
      "stopped",
      "canceled",
      "credit_exhausted",
      "interrupted",
      "terminal_unknown",
    ].includes(n.outcome) &&
    typeof n.title === "string" &&
    n.title.length <= 200 &&
    typeof n.plain_text === "string" &&
    n.plain_text.length <= 2000 &&
    ["info", "warning", "error"].includes(n.severity) &&
    n.data_origin === "operational" &&
    typeof n.created_at === "string" &&
    Number.isFinite(Date.parse(n.created_at)) &&
    typeof n.expires_at === "string" &&
    Number.isFinite(Date.parse(n.expires_at)) &&
    (n.read_at === null ||
      (typeof n.read_at === "string" && Number.isFinite(Date.parse(n.read_at)))) &&
    !!n.action &&
    actions.includes(n.action.kind) &&
    (n.action.resource_id === null || uuid.test(n.action.resource_id))
  );
}
export function inboxPage(value: unknown): InboxPage {
  if (!value || typeof value !== "object") throw new Error("Dữ liệu thông báo chưa hợp lệ.");
  const page = value as InboxPage;
  if (
    !Array.isArray(page.items) ||
    page.items.length > 100 ||
    !page.items.every(itemValid) ||
    !Number.isSafeInteger(page.unread_count) ||
    page.unread_count < 0 ||
    typeof page.next_cursor !== "string" ||
    page.next_cursor.length > 256
  )
    throw new Error("Dữ liệu thông báo chưa hợp lệ.");
  return page;
}
export function badgeText(count: number | null): string {
  return count === null ? "" : count > 99 ? "99+" : count > 0 ? String(count) : "";
}
export function notificationTime(value: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}
