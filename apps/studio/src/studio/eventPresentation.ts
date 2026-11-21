import { commentKeyFromPayload } from "../features/live-follow/liveFollowCopy.ts";
import type { LiveChatEntry, Platform, RealtimeEvent } from "../types";

const chatTypes = new Set([
  "livestream.chat.message.received",
  "stream.chat.message.received",
  "platform.comment.received",
  "platform.reply.sent",
  "ai.response.received",
  "platform.comment.moderated",
]);

export function realtimeEventToChat(event: RealtimeEvent): LiveChatEntry | null {
  if (!chatTypes.has(event.event_type)) return null;
  const payload = event.payload || {};
  const message = objectValue(payload.message);
  const user = objectValue(payload.user) || objectValue(message?.user);
  const text = firstString(
    payload.text,
    payload.comment,
    payload.reply,
    payload.normalized_text,
    message?.text,
    message?.comment,
    message?.reply,
    message?.normalized_text,
    objectValue(payload.output)?.text,
  );
  if (!text) return null;

  const isAI =
    event.event_type === "ai.response.received" || event.event_type === "platform.reply.sent";
  const moderated = event.event_type === "platform.comment.moderated";
  return {
    id: event.event_id,
    kind: isAI ? "ai" : moderated ? "moderation" : "viewer",
    platform: platformValue(payload.platform),
    author: isAI ? "Người dẫn AI" : authorName(payload, message, user) || "Khách xem",
    text,
    occurred_at: event.occurred_at,
    comment_key: isAI || moderated ? undefined : (commentKeyFromPayload(payload) ?? undefined),
    priority: numberValue(payload.priority),
    sentiment: firstString(payload.sentiment, message?.sentiment),
    amount: firstString(payload.amount_display, payload.gift_value, message?.amount_display),
  };
}

export function eventTitle(event: RealtimeEvent) {
  const known: Record<string, string> = {
    "ai.runtime.control.event": "AI Runtime đổi trạng thái",
    "ai.response.received": "AI đã phản hồi",
    "ai.artifact.ready": "Tài sản AI sẵn sàng",
    "ai.generation.failed": "Tạo nội dung AI thất bại",
    "stream.session.started": "Phiên đã bắt đầu",
    "stream.session.ready": "Phiên sẵn sàng",
    "stream.session.paused": "Phiên tạm dừng",
    "stream.session.ended": "Phiên đã kết thúc",
    "livestream.chat.message.received": "Tin nhắn mới",
    "platform.comment.moderated": "Bình luận đã kiểm duyệt",
  };
  return known[event.event_type] || event.event_type.replaceAll(".", " ");
}

function objectValue(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

// Realtime chat events carry the commenter as `user_name` (platform-connector NormalizedChatMessage);
// Explicit name fields may be numeric; only ambiguous author/username fields can be platform ids.
function authorName(
  payload: Record<string, unknown>,
  message?: Record<string, unknown>,
  user?: Record<string, unknown>,
) {
  const from = objectValue(payload.from) || objectValue(message?.from);
  const candidates: Array<[unknown, boolean]> = [
    [payload.user_name, false],
    [message?.user_name, false],
    [payload.author_name, false],
    [message?.author_name, false],
    [payload.author, true],
    [payload.author_username, true],
    [payload.username, true],
    [payload.display_name, false],
    [user?.name, false],
    [user?.user_name, false],
    [user?.nickname, false],
    [user?.display_name, false],
    [user?.username, true],
    [from?.name, false],
  ];
  for (const [value, mayBeID] of candidates) {
    if (typeof value !== "string") continue;
    const name = value.trim();
    if (name && !(mayBeID && /^\d{6,}$/.test(name))) return name;
  }
  return "";
}

function firstString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function numberValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function platformValue(value: unknown): Platform | undefined {
  return typeof value === "string" && value.trim() ? (value.trim() as Platform) : undefined;
}
