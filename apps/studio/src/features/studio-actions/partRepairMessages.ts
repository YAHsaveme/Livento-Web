export const PART_REPAIR_FAILED = "Chưa viết lại được. Nội dung hiện tại được giữ.";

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
];

export function partRepairMessage(raw?: string): string {
  const code = partErrorCode(raw);
  if (code === "part_facts_changed")
    return "Thông tin sản phẩm đã đổi. Hãy cập nhật kịch bản trước khi tạo lại phần này.";
  if (code === "stale_revision")
    return "Kịch bản đã được cập nhật ở nơi khác. Tải lại để tiếp tục.";
  if (["part_source_changed", "part_source_missing", "part_not_found"].includes(code))
    return "Kịch bản đã thay đổi. Nội dung hiện tại được giữ; tải lại để chọn phần cần soạn.";
  return PART_REPAIR_FAILED;
}
