import type { AdminRevenueV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";
import { vnd } from "../components/metricFormatting";

export function RevenueView({
  state,
  periodLabel,
}: {
  state: AdminQueryState<AdminRevenueV2>;
  periodLabel: string;
}) {
  return (
    <section aria-labelledby="admin-revenue-title">
      <h2 id="admin-revenue-title">Doanh thu</h2>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <p>
            Phân tích doanh thu: <strong>{periodLabel}</strong>. Khoản thu dịch vụ LIVENTO, tách
            biệt với GMV doanh nghiệp. Chưa xác nhận quy tắc hoàn tiền và thời điểm ghi nhận.
          </p>
          <div className="platform-admin__metric-grid tw:grid tw:gap-4">
            <MetricCard
              label="Doanh thu đã thanh toán"
              {...state.data.paid_revenue_vnd}
              format={vnd}
            />
            <MetricCard
              label="Tổng giao dịch"
              value={state.data.transactions}
              availability={state.data.transactions === null ? "unknown" : "available"}
            />
            <MetricCard
              label="Đã thanh toán"
              value={state.data.paid_count}
              availability={state.data.paid_count === null ? "unknown" : "available"}
            />
            <MetricCard
              label="Đang chờ"
              value={state.data.pending}
              availability={state.data.pending === null ? "unknown" : "available"}
            />
            <MetricCard
              label="Thất bại"
              value={state.data.failed}
              availability={state.data.failed === null ? "unknown" : "available"}
            />
            <MetricCard
              label="Đã hủy"
              value={state.data.cancelled}
              availability={state.data.cancelled === null ? "unknown" : "available"}
            />
            <MetricCard
              label="Hết hạn"
              value={state.data.expired}
              availability={state.data.expired === null ? "unknown" : "available"}
            />
            <MetricCard
              label="Giá trị trung bình mỗi giao dịch"
              {...state.data.aov_vnd}
              format={vnd}
            />
            <MetricCard label="Doanh thu định kỳ hàng tháng" {...state.data.mrr} format={vnd} />
            <MetricCard label="Doanh thu định kỳ hàng năm" {...state.data.arr} format={vnd} />
            <MetricCard label="Hoàn tiền" {...state.data.refunds} format={vnd} />
          </div>
          {state.data.series.length ? (
            <TrendChart
              title={`Xu hướng doanh thu · ${periodLabel}`}
              valueLabel="Doanh thu (VND)"
              format={vnd}
              points={state.data.series.map((point) => ({
                label: new Date(point.at).toLocaleDateString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                }),
                value: point.revenue_vnd,
              }))}
            />
          ) : (
            <p>Chưa có dữ liệu xu hướng doanh thu.</p>
          )}
          <section aria-labelledby="admin-revenue-estimates">
            <h3 id="admin-revenue-estimates">Chi phí ước tính và Live Credit</h3>
            <p>
              Chi phí được cấu hình là ước tính. Live Credit là tín dụng sử dụng dịch vụ. Các khoản
              này được xem riêng với doanh thu đã thanh toán.
            </p>
          </section>
        </>
      )}
    </section>
  );
}
