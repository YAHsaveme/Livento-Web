import type { AnalyticsRealtimeV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import type { AdminUIAvailability } from "../components/metricFormatting";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";

export interface RealtimeLivestreamValue {
  availability: AdminUIAvailability;
  value: number | null;
  reason?: string;
}
export function RealtimeView({
  state,
  livestreamNow,
}: {
  state: AdminQueryState<AnalyticsRealtimeV2>;
  livestreamNow: RealtimeLivestreamValue;
}) {
  return (
    <section aria-labelledby="admin-realtime-title">
      <h2 id="admin-realtime-title">Đang hoạt động</h2>
      <p>Mỗi nguồn có cửa sổ thời gian riêng; các con số không được suy ra từ nhau.</p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <div className="platform-admin__metric-grid tw:grid tw:gap-4">
          <MetricCard
            label="Website · 5 phút"
            {...state.data.website_active_5m}
            helper="Khách website có hoạt động trong 5 phút gần nhất."
          />
          <MetricCard
            label="Website · 30 phút"
            {...state.data.website_active_30m}
            helper="Khách website có hoạt động trong 30 phút gần nhất."
          />
          <MetricCard
            label="Studio · 2 phút"
            {...state.data.studio_online_2m}
            helper="Người dùng Studio có heartbeat trong 2 phút gần nhất."
          />
        </div>
      )}
      <MetricCard
        label="Livestream đang live"
        {...livestreamNow}
        helper="Theo trạng thái kinh doanh livestream, không phải số người xem; không suy từ Website hay Studio."
      />
    </section>
  );
}
