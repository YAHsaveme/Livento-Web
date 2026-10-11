import {
  LegacyOperationalMetricGrid,
  type LegacyDashboardViewState,
} from "./LegacyOperationalMetricGrid";

const metrics = [
  { id: "moderation_approved", label: "Nội dung được duyệt" },
  { id: "moderation_blocked", label: "Nội dung bị chặn" },
  { id: "moderation_rejected", label: "Nội dung bị từ chối" },
  { id: "llm_error_rate", label: "Tỷ lệ lỗi xử lý nội dung" },
  { id: "tts_error_rate", label: "Tỷ lệ lỗi giọng nói" },
  { id: "lemonslice_error_rate", label: "Tỷ lệ lỗi avatar" },
  { id: "fallbacks", label: "Lượt dùng phương án dự phòng" },
] as const;

export function AIQualityView({ state }: { state: LegacyDashboardViewState }) {
  return (
    <section aria-labelledby="admin-ai-quality-title">
      <h2 id="admin-ai-quality-title">Chất lượng AI</h2>
      <p>Chỉ hiển thị chỉ số có nguồn đo. Chưa có nguồn đo được ghi rõ thay vì hiển thị 0.</p>
      <LegacyOperationalMetricGrid state={state} items={metrics} />
    </section>
  );
}
