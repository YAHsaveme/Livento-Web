import {
  LegacyOperationalMetricGrid,
  type LegacyDashboardViewState,
} from "./LegacyOperationalMetricGrid";

const metrics = [
  {
    id: "live_sessions_now",
    label: "Phiên đang ở trạng thái live",
    helper: "Theo trạng thái kinh doanh đã ghi nhận; không tự suy ra tín hiệu phát bên ngoài.",
  },
  { id: "terminal_failed", label: "Lượt thực thi lỗi" },
  { id: "control_lost", label: "Lượt mất điều khiển" },
  { id: "runtime_lost", label: "Lượt mất runtime" },
  { id: "supervisor_interventions", label: "Can thiệp bảo vệ" },
  {
    id: "orphan_egress_count",
    label: "Egress cần kiểm tra",
    helper: "Bản ghi chưa đóng, không khẳng định luồng vẫn đang phát.",
  },
] as const;

export function LivestreamOperationsView({ state }: { state: LegacyDashboardViewState }) {
  return (
    <section aria-labelledby="admin-livestream-title">
      <h2 id="admin-livestream-title">Livestream</h2>
      <p>
        Tình trạng vận hành trong tối đa 31 ngày gần nhất. Các số liệu chỉ phản ánh bằng chứng hệ
        thống đã ghi nhận.
      </p>
      <LegacyOperationalMetricGrid state={state} items={metrics} />
    </section>
  );
}
