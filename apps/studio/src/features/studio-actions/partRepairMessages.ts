export const PART_REPAIR_FAILED = "Chưa viết lại được. Nội dung hiện tại được giữ.";

export function partRepairMessage(code?: string): string {
  if (["part_source_changed", "part_source_missing", "part_not_found"].includes(code || ""))
    return "Kịch bản đã thay đổi. Nội dung hiện tại được giữ; tải lại để chọn phần cần soạn.";
  return PART_REPAIR_FAILED;
}
