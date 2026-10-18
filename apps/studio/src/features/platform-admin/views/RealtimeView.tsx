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
  clockMs,
}: {
  state: AdminQueryState<AnalyticsRealtimeV2>;
  livestreamNow: RealtimeLivestreamValue;
  clockMs: number;
}) {
  return (
    <section aria-labelledby="admin-realtime-title">
      <h2 id="admin-realtime-title">Đang hoạt động</h2>
      <p>Mỗi nguồn có cửa sổ thời gian riêng; các con số không được suy ra từ nhau.</p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <p>
            Thời điểm báo cáo:{" "}
            {new Date(state.data.now).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}{" "}
            (giờ Việt Nam). Đã{" "}
            {Math.max(0, Math.floor((clockMs - Date.parse(state.data.now)) / 1000))} giây kể từ lúc
            tổng hợp. Tải lại để xem cửa sổ mới nhất.
          </p>
          <p>
            Thời điểm báo cáo không phải thời điểm heartbeat gần nhất. Xem Chất lượng dữ liệu để
            kiểm tra nguồn và độ mới sự kiện.
          </p>
          <div className="platform-admin__metric-grid">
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
            <MetricCard
              label="Livestream đang live"
              {...livestreamNow}
              helper="Theo trạng thái kinh doanh livestream, không suy từ Website hay Studio."
            />
          </div>
          <details>
            <summary>Định nghĩa và tình trạng nguồn</summary>
            <dl>
              {(
                [
                  ["Website · 5 phút", state.data.website_active_5m],
                  ["Website · 30 phút", state.data.website_active_30m],
                  ["Studio · 2 phút", state.data.studio_online_2m],
                  ["Livestream", livestreamNow],
                ] as const
              ).map(([label, metric]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className="platform-admin__wrap-text">
                    {metric.availability} · {metric.reason || "Nguồn không cung cấp lý do bổ sung."}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
    </section>
  );
}
