// Copy and joins for "follow the AI host": pure functions, no state. The Runtime sends codes
// and ids only; every sentence the shop owner reads is chosen here.

export const UNCONFIRMED = "Chưa xác nhận";
const FACEBOOK_NOTE = "Có thể xuất hiện trên Facebook muộn hơn";

const TOPIC_TEXT: Record<string, string> = {
  price: "giá",
  shipping: "giao hàng",
  stock: "tồn kho",
  size_color: "kích cỡ/màu",
  order: "đặt hàng",
  promotion: "khuyến mãi",
  comparison: "so sánh",
  usage: "cách dùng",
  complaint: "phản hồi/khiếu nại",
  product_question: "sản phẩm",
};

export function topicText(code: unknown): string {
  return (typeof code === "string" && TOPIC_TEXT[code]) || "sản phẩm";
}

const SKIP_REASON_TEXT: Record<string, string> = {
  topic_recently_answered: "Chủ đề vừa được trả lời",
  unclassified: "Chưa nhận diện câu hỏi",
  expired: "Đã quá hạn",
  non_actionable: "Không phù hợp chủ đề",
  // The Runtime skips these on purpose (no model call): without a text they showed as "Chưa xác nhận".
  non_question: "Không phải câu hỏi",
  not_answerable_non_commerce: "Câu hỏi ngoài lề",
  deflection_rate_limited: "Vừa phản hồi câu tương tự",
  avatar_not_ready: "Avatar chưa sẵn sàng",
  duplicate_content: "Bình luận lặp",
  session_closing: "Phiên đang kết thúc",
  session_closed: "Phiên đã kết thúc",
  capacity_exceeded: "Quá nhiều bình luận",
  turn_cancelled: "Lượt trả lời bị ngắt",
  turn_failed: "Lượt trả lời bị ngắt",
  delivery_failed: "Chưa chuyển được tới AI",
  social_cooldown: "Vừa đáp xã giao",
  social_capacity: "Giới hạn xã giao",
  social_expired: "Đã quá lượt xã giao",
  social_disabled: "Đang tắt đáp xã giao",
  social_unrecognized: "Chưa nhận diện lời xã giao",
};

export function normalizeReason(code: unknown): string {
  const value = typeof code === "string" ? code.trim().toLowerCase() : "";
  return value === "safety_filtered" ||
    Object.prototype.hasOwnProperty.call(SKIP_REASON_TEXT, value)
    ? value
    : "unknown";
}

export type LabelTone = "wait" | "work" | "done" | "skip" | "warn" | "unknown";

export interface CommentLabel {
  tone: LabelTone;
  text: string;
  detail?: string;
}

export const UNCONFIRMED_LABEL: CommentLabel = { tone: "unknown", text: UNCONFIRMED };

export interface CommentOutcomeInput {
  state: "pending" | "deferred" | "selected" | "answered" | "skipped" | "incomplete";
  reason?: string;
  final?: boolean;
  responseKind?: string;
  memberCount?: number;
  topic?: string;
  // The selected turn is the one the host is saying right now (media has started).
  speakingNow?: boolean;
}

// One label per comment. Only a completed turn that contained the comment may say "answered";
// anything the Runtime did not state as final stays "waiting" or "unconfirmed".
export function commentLabel(input: CommentOutcomeInput): CommentLabel {
  switch (input.state) {
    case "pending":
      return { tone: "wait", text: "Đang chờ AI" };
    case "deferred": {
      const reason = normalizeReason(input.reason);
      if (reason === "turn_cancelled" || reason === "turn_failed")
        return { tone: "warn", text: "Trả lời chưa hoàn tất" };
      if (reason === "topic_recently_answered")
        return { tone: "wait", text: `Đang chờ AI · ${SKIP_REASON_TEXT[reason]}` };
      return { tone: "wait", text: "Đang chờ AI" };
    }
    case "selected":
      return input.speakingNow
        ? { tone: "work", text: "AI đang trả lời chung" }
        : { tone: "work", text: "AI đang chuẩn bị trả lời chung" };
    case "incomplete":
      return { tone: "warn", text: "Trả lời chưa hoàn tất" };
    case "answered": {
      if (input.responseKind === "chitchat")
        return { tone: "done", text: "Đã đáp xã giao", detail: FACEBOOK_NOTE };
      if (input.responseKind === "deflection")
        return { tone: "done", text: "AI đã phản hồi · Chưa đủ thông tin", detail: FACEBOOK_NOTE };
      const n = input.memberCount ?? 0;
      if (input.responseKind === "answer" && n > 1)
        return {
          tone: "done",
          text: "AI đã trả lời chung",
          detail: `Cùng ${n} bình luận về ${topicText(input.topic)} · ${FACEBOOK_NOTE}`,
        };
      return { tone: "done", text: "AI đã phản hồi", detail: FACEBOOK_NOTE };
    }
    case "skipped": {
      if (!input.final) return { tone: "wait", text: "Đang chờ AI" };
      const reason = normalizeReason(input.reason);
      if (reason === "safety_filtered")
        return { tone: "skip", text: "Đã lọc · Nội dung không phù hợp" };
      if (reason === "unknown") return UNCONFIRMED_LABEL;
      return { tone: "skip", text: `Không trả lời · ${SKIP_REASON_TEXT[reason]}` };
    }
    default:
      return UNCONFIRMED_LABEL;
  }
}

// RFC 3986 unreserved characters only, exactly Python quote(x, safe=""): encodeURIComponent
// additionally keeps ! ' ( ) * so those are escaped by hand.
export function quoteKeyPart(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function objectOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

// platform/connected_account_id/external_session_id/source_message_id from a raw chat payload.
// Any missing part means no key: the comment stays "Chưa xác nhận" (never joined by text/name).
export function commentKeyFromPayload(payload: Record<string, unknown> | undefined): string | null {
  if (!payload) return null;
  for (const scope of [payload, objectOf(payload.message)]) {
    if (!scope) continue;
    const metadata = objectOf(scope.metadata) ?? objectOf(payload.metadata);
    const parts = [
      text(scope.platform) || text(payload.platform),
      text(scope.platform_account_id) || text(metadata?.platform_account_id),
      text(metadata?.external_session_id),
      text(scope.platform_message_id),
    ];
    if (parts.every(Boolean)) {
      try {
        return parts.map(quoteKeyPart).join("/");
      } catch {
        return null;
      }
    }
  }
  return null;
}

export interface FollowPosition {
  phase?: string;
  turn_id?: string | null;
  turn_kind?: string | null;
  product_id?: string | null;
  unit_index?: number | null;
  unit_count?: number | null;
  unit_text_sha256?: string | null;
  segment?: {
    script_set_id?: string | null;
    envelope_hash?: string | null;
    approved_version_id?: string | null;
  } | null;
  script_cursor?: { next_unit_index?: number | null; unit_count?: number | null } | null;
  topic_code?: string | null;
  media_started?: boolean;
}

export interface PositionView {
  headline: string;
  // 1-based "Phần n/m".
  part: { n: number; m: number } | null;
  // answering: the script place kept for after the answer.
  resume: { n: number; m: number } | null;
  productId: string | null;
  // Present only when the current unit's text can be proven to be the approved one.
  unit: { productId: string; unitIndex: number; sha: string; versionId: string } | null;
  // Changes only when the owner should hear about it (part change, answering, hold).
  announce: string;
}

function whole(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function partOf(index: unknown, count: unknown) {
  const i = whole(index);
  const m = whole(count);
  return i !== null && m !== null && m > 0 && i < m ? { n: i + 1, m } : null;
}

export function positionView(position: FollowPosition | null | undefined): PositionView | null {
  if (!position || typeof position.phase !== "string") return null;
  const cursor = position.script_cursor;
  const count = position.unit_count ?? cursor?.unit_count;
  const base = { productId: position.product_id || null, unit: null, resume: null, part: null };
  switch (position.phase) {
    case "preparing":
    case "speaking": {
      const index = whole(position.unit_index) ?? whole(cursor?.next_unit_index);
      const part = partOf(index, count);
      // Only "media_started" proves the first audio window passed; speak_started alone does not.
      const speaking = position.phase === "speaking" && position.media_started === true;
      const versionId = position.segment?.approved_version_id;
      const verifiable =
        whole(position.unit_index) !== null &&
        position.unit_text_sha256 &&
        versionId &&
        position.product_id;
      return {
        ...base,
        headline: speaking ? "Đang nói" : "Đang chuẩn bị nói",
        part,
        unit: verifiable
          ? {
              productId: position.product_id as string,
              unitIndex: position.unit_index as number,
              sha: position.unit_text_sha256 as string,
              versionId: versionId as string,
            }
          : null,
        announce: part ? `Người dẫn AI ở phần ${part.n} trên ${part.m}` : "",
      };
    }
    case "answering_comment": {
      if (position.turn_kind === "chitchat")
        return {
          ...base,
          headline: "Đang đáp xã giao",
          resume: partOf(cursor?.next_unit_index, count),
          announce: "Người dẫn AI đang đáp xã giao",
        };
      const topic = topicText(position.topic_code);
      return {
        ...base,
        headline: `Đang trả lời câu hỏi về ${topic}`,
        resume: partOf(cursor?.next_unit_index, count),
        announce: `Người dẫn AI đang trả lời câu hỏi về ${topic}`,
      };
    }
    case "holding":
      return { ...base, headline: "AI đang tạm giữ", announce: "Người dẫn AI đang tạm giữ" };
    case "idle":
      return { ...base, headline: "Đang chờ", announce: "" };
    default:
      return null;
  }
}
