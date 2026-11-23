export const PART_REPAIR_FAILED = "Chưa viết lại được. Nội dung hiện tại được giữ.";
export const FACTS_CHANGED_TITLE = "Sản phẩm đã thay đổi sau khi soạn kịch bản";
export const UPDATE_SCRIPT_LABEL = "Cập nhật kịch bản";
export const FACTS_CHANGED_MESSAGE = `Giá, khuyến mãi, thông tin hoặc danh sách sản phẩm đã đổi. Bấm “${UPDATE_SCRIPT_LABEL}” để dùng thông tin mới; nội dung đã lưu được giữ lại, bạn chỉ cần kiểm tra và duyệt lại.`;

// The API answers SCRIPT_<CODE> and keeps the upstream code in its message; the job status uses the
// lowercase code. Both mean the same thing.
export function partErrorCode(code?: string, message?: string): string {
  const fromCode = (code || "").replace(/^SCRIPT_/, "").toLowerCase();
  if (KNOWN.includes(fromCode)) return fromCode;
  return KNOWN.find((known) => (message || "").includes(known)) || fromCode;
}
const KNOWN = [
  "part_brief_unavailable",
  "part_facts_changed",
  "stale_revision",
  "illegal_transition",
  "idempotency_conflict",
  "invalid_parts",
  "part_content_rejected",
  "part_generation_limit",
  "part_failure_limit",
];

// Codes whose server wording is already a Vietnamese reason for the owner (e.g. "Phần này chưa đạt vì
// thiếu: ..."). The generic line left the owner clicking again with no idea why.
const SERVER_REASON = ["part_content_rejected", "part_generation_limit"];
const MESSAGES: Record<string, string> = {
  part_content_rejected: "AI viết lại nhưng bản mới chưa đạt kiểm tra. Nội dung hiện tại được giữ.",
  part_model_budget_exhausted:
    "Phần này đã hết lượt gọi AI. Nội dung hiện tại được giữ, bạn có thể sửa trực tiếp.",
  part_failure_limit:
    "Phiên này đã thử tạo lại nhiều lần mà chưa được. Bạn có thể sửa trực tiếp nội dung.",
  part_generation_limit:
    "Phiên này đã hết lượt AI soạn lại từng phần. Nội dung hiện tại được giữ, bạn có thể sửa trực tiếp.",
  part_provider_unavailable:
    "AI đang bận, chưa soạn lại được. Hãy thử lại sau ít phút. Nội dung hiện tại được giữ.",
  part_budget_unavailable:
    "Chưa kiểm tra được lượt soạn lại. Hãy thử lại sau ít phút. Nội dung hiện tại được giữ.",
};

export const PART_NOT_CHARGED = "Chưa viết lại được phần này, bạn không bị tính lượt.";

// The failed workflow answer. When the API refunded the try (quota_refunded) say so, so the owner
// does not think a try was lost. Older APIs have no such field: the normal message is used.
export function partWorkflowFailure(status: {
  error_code?: string;
  error_message?: string;
  message?: string;
  quota_refunded?: boolean;
}): string {
  if (partErrorCode(status.error_code, status.error_message) === "part_failure_limit")
    return MESSAGES.part_failure_limit;
  const reason = partRepairMessage(status.error_code, status.error_message);
  if (!status.quota_refunded) return reason;
  // Keep the real reason (e.g. "Phần này chưa đạt vì thiếu: ...") and add that the try was refunded;
  // the API's generic refund line alone left the owner guessing what to change.
  // Only a content rejection is worth another click; the other reasons already say what to do.
  if (reason !== PART_REPAIR_FAILED)
    return partErrorCode(status.error_code) === "part_content_rejected"
      ? `${reason} Bạn không bị tính lượt, hãy thử lại hoặc sửa tay.`
      : `${reason} Bạn không bị tính lượt.`;
  return `${status.message?.trim() || PART_NOT_CHARGED} Hãy thử lại hoặc sửa tay.`;
}

export function partRepairMessage(raw?: string, detail?: string): string {
  const code = partErrorCode(raw);
  const reason = detail?.trim();
  if (reason && SERVER_REASON.includes(code)) return reason;
  if (MESSAGES[code]) return MESSAGES[code];
  if (code === "part_facts_changed") return `${FACTS_CHANGED_TITLE}. ${FACTS_CHANGED_MESSAGE}`;
  if (code === "stale_revision")
    return "Kịch bản đã được cập nhật ở nơi khác. Tải lại để tiếp tục.";
  if (["part_source_changed", "part_source_missing", "part_not_found"].includes(code))
    return "Kịch bản đã thay đổi. Nội dung hiện tại được giữ; tải lại để chọn phần cần soạn.";
  return PART_REPAIR_FAILED;
}
