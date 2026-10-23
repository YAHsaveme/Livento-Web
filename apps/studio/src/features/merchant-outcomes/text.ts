import { phaseLabel } from "./labels";
import type { ExecutionData } from "./types";

// Preparation is never "viewer-live". first_ai_broadcast is an internal media fact, not
// proof that a Facebook viewer saw anything.
export function broadcastText(e: ExecutionData): string {
  if (e.phase === "preparing" || e.phase === "ready")
    return "Đang chuẩn bị: chưa phát cho người xem.";
  if (e.phase === "warming" || e.phase === "selling")
    return e.first_ai_broadcast
      ? "Người dẫn AI đã phát (ghi nhận nội bộ). Chưa xác nhận người xem trên Facebook."
      : "Đang khởi động: chưa ghi nhận phát sóng AI.";
  return phaseLabel(e.phase);
}

export function holdText(e: ExecutionData | null): string {
  if (!e || e.hold === null) return "Chưa rõ trạng thái tạm giữ AI";
  return e.hold.held ? "AI đang tạm giữ" : "AI không tạm giữ";
}
