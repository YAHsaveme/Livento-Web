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
const stateText = {
  disabled: { title: "Chưa bật đo lường", detail: "Website chưa gửi số liệu truy cập về LIVENTO." },
  forbidden: { title: "Bạn không có quyền xem.", detail: "" },
  unavailable: { title: "Không tải được dữ liệu", detail: "" },
};
export function WebAnalyticsView({
  state,
  onRetry,
}: {
  state: AdminQueryState<AnalyticsSurfaceReportV2>;
  onRetry?: () => void;
}) {
  // Measured zero visitors and zero sessions is "nothing in this period"; an unmeasured value is not 0.
  const empty =
    state.kind === "ready" &&
    state.data.summary.users.availability === "available" &&
    state.data.summary.users.value === 0 &&
    state.data.summary.sessions.availability === "available" &&
    state.data.summary.sessions.value === 0;
  return (
    <section aria-labelledby="admin-web-title">
      <h2 id="admin-web-title">Website</h2>
      <p>Chỉ tính lượt truy cập đã đồng ý đo lường.</p>
      {state.kind !== "ready" ? (
        <AdminState
          kind={state.kind === "idle" ? "loading" : state.kind}
          text={stateText}
          onRetry={onRetry}
        />
      ) : empty ? (
        <p className="platform-admin__empty" role="status">
          Chưa có lượt truy cập trong kỳ
        </p>
      ) : (
        <>
          <div className="platform-admin__metric-grid">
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
            <p>Chưa có dữ liệu xu hướng website. {state.data.series.reason}</p>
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
          <details>
            <summary>Thời điểm tổng hợp và phạm vi Website</summary>
            <p>
              Báo cáo tổng hợp lúc{" "}
              {new Date(state.data.summary.now).toLocaleString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
              })}{" "}
              (giờ Việt Nam). Thời điểm này không chứng minh độ mới của sự kiện nguồn. Xem Chất
              lượng dữ liệu để kiểm tra lần nhận, lần xảy ra sự kiện và độ phủ.
            </p>
            <dl>
              {(
                [
                  ["Khách truy cập", state.data.summary.users],
                  ["Phiên", state.data.summary.sessions],
                  ["Phiên mỗi khách", state.data.summary.sessions_per_user],
                  ["Thời gian tương tác", state.data.summary.average_engaged_seconds],
                  ["Hoạt động 30 phút", state.data.summary.active_30m],
                  ["Trang nổi bật", state.data.summary.top_routes],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>
                    {label}: {value.availability}
                  </dt>
                  <dd className="platform-admin__wrap-text">
                    {value.reason || "Nguồn không cung cấp lý do bổ sung."}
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
