import type { AnalyticsRetentionV2, AnalyticsSurfaceReportV2 } from "../contracts";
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
function retentionMetric(retention: AnalyticsRetentionV2) {
  return {
    availability:
      retention.availability === "available" && retention.rate === null
        ? "unknown"
        : retention.availability,
    value: retention.rate === null ? null : retention.rate * 100,
  };
}
export function ProductUsageView({ state }: { state: AdminQueryState<AnalyticsSurfaceReportV2> }) {
  return (
    <section aria-labelledby="admin-studio-usage-title">
      <h2 id="admin-studio-usage-title">Mức sử dụng Studio</h2>
      <p>
        Chỉ gồm người dùng đã đồng ý đo lường Studio, đã đăng nhập và có hoạt động; không trộn với
        khách truy cập website.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <div className="platform-admin__metric-grid tw:grid tw:gap-4">
            <MetricCard label="Người dùng Studio" {...state.data.summary.users} />
            <MetricCard label="Phiên sử dụng" {...state.data.summary.sessions} />
            <MetricCard label="Phiên mỗi người dùng" {...state.data.summary.sessions_per_user} />
            <MetricCard
              label="Thời gian sử dụng trung bình"
              {...state.data.summary.average_engaged_seconds}
              unit="giây"
            />
            <MetricCard label="DAU Studio" {...state.data.summary.dau} />
            <MetricCard label="WAU Studio" {...state.data.summary.wau} />
            <MetricCard label="MAU Studio" {...state.data.summary.mau} />
            <MetricCard
              label="Giữ chân sau 7 ngày"
              {...retentionMetric(state.data.summary.retention_d7)}
              unit="%"
            />
          </div>
          {state.data.series.availability === "available" ? (
            <TrendChart
              title="Xu hướng người dùng Studio"
              valueLabel="Người dùng"
              points={state.data.series.points.map((point) => ({
                label: label(point.timestamp),
                value: point.users,
              }))}
            />
          ) : (
            <p>Chưa có dữ liệu xu hướng Studio.</p>
          )}
          <div className="platform-admin__growth-rankings">
            {state.data.summary.top_routes.availability === "available" ? (
              <DataTable
                caption="Khu vực Studio được dùng nhiều"
                label="Bảng khu vực Studio được dùng nhiều"
                rows={state.data.summary.top_routes.items}
                rowKey={(row) => row.key}
                columns={[
                  {
                    key: "route",
                    label: "Khu vực",
                    render: (row) => <span className="platform-admin__wrap-text">{row.key}</span>,
                  },
                  { key: "events", label: "Lượt", render: (row) => row.events },
                ]}
              />
            ) : (
              <p>Chưa có dữ liệu khu vực sử dụng.</p>
            )}
            {state.data.summary.top_features.availability === "available" ? (
              <DataTable
                caption="Tính năng được dùng nhiều"
                label="Bảng tính năng được dùng nhiều"
                rows={state.data.summary.top_features.items}
                rowKey={(row) => row.key}
                columns={[
                  {
                    key: "feature",
                    label: "Tính năng",
                    render: (row) => <span className="platform-admin__wrap-text">{row.key}</span>,
                  },
                  { key: "events", label: "Lượt", render: (row) => row.events },
                ]}
              />
            ) : (
              <p>Chưa có dữ liệu tính năng sử dụng.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
