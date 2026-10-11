import type { AnalyticsSurfaceReportV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";

const label = (value: string) =>
  new Date(value).toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
  });
export function WebAnalyticsView({ state }: { state: AdminQueryState<AnalyticsSurfaceReportV2> }) {
  return (
    <section aria-labelledby="admin-web-title">
      <h2 id="admin-web-title">Website</h2>
      <p>
        Chỉ số first-party từ các lượt truy cập đã đồng ý đo lường. Khách truy cập website không
        được tính là người dùng Studio.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <div className="platform-admin__metric-grid tw:grid tw:gap-4">
            <MetricCard label="Khách truy cập website" {...state.data.summary.users} />
            <MetricCard label="Phiên truy cập" {...state.data.summary.sessions} />
            <MetricCard label="Phiên mỗi khách" {...state.data.summary.sessions_per_user} />
            <MetricCard
              label="Thời gian tương tác trung bình"
              {...state.data.summary.average_engaged_seconds}
              unit="giây"
            />
            <MetricCard label="Đang hoạt động trong 30 phút" {...state.data.summary.active_30m} />
          </div>
          {state.data.series.availability === "available" ? (
            <TrendChart
              title="Xu hướng khách truy cập website"
              valueLabel="Khách truy cập"
              points={state.data.series.points.map((point) => ({
                label: label(point.timestamp),
                value: point.users,
              }))}
            />
          ) : (
            <p>Chưa có dữ liệu xu hướng website.</p>
          )}
          {state.data.summary.top_routes.availability === "available" &&
          state.data.summary.top_routes.items.length ? (
            <DataTable
              caption="Trang website được xem nhiều"
              label="Bảng trang website được xem nhiều"
              rows={state.data.summary.top_routes.items}
              rowKey={(row) => row.key}
              columns={[
                {
                  key: "route",
                  label: "Trang",
                  render: (row) => <span className="platform-admin__wrap-text">{row.key}</span>,
                },
                { key: "events", label: "Lượt", render: (row) => row.events },
              ]}
            />
          ) : (
            <p>Chưa có dữ liệu trang nổi bật.</p>
          )}
        </>
      )}
    </section>
  );
}
