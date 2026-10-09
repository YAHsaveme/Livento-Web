import type { AdminRevenueV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";
import { vnd } from "../components/metricFormatting";

export function RevenueView({ state }: { state: AdminQueryState<AdminRevenueV2> }) {
  return <section aria-labelledby="admin-revenue-title">
    <h2 id="admin-revenue-title">Doanh thu</h2>
    {state.kind !== "ready" ? <AdminState kind={state.kind === "idle" ? "loading" : state.kind} /> : <>
      <p>Số liệu từ giao dịch đã thanh toán trong khoảng thời gian đã chọn.</p>
      <div className="platform-admin__metric-grid">
        <MetricCard label="Doanh thu đã thanh toán" {...state.data.paid_revenue_vnd} format={vnd} />
        <MetricCard label="Giao dịch đã thanh toán" value={state.data.paid_count} availability="available" />
        <MetricCard label="Giá trị trung bình mỗi giao dịch" {...state.data.aov_vnd} format={vnd} />
        <MetricCard label="Doanh thu định kỳ hàng tháng" {...state.data.mrr} format={vnd} />
        <MetricCard label="Doanh thu định kỳ hàng năm" {...state.data.arr} format={vnd} />
        <MetricCard label="Hoàn tiền" {...state.data.refunds} format={vnd} />
      </div>
      {state.data.series.length ? <TrendChart title="Doanh thu đã thanh toán theo thời gian" valueLabel="Doanh thu (VND)" format={vnd}
        points={state.data.series.map(point => ({ label: new Date(point.at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }), value: point.revenue_vnd }))} /> : <p>Chưa có dữ liệu xu hướng doanh thu.</p>}
      <section aria-labelledby="admin-revenue-estimates"><h3 id="admin-revenue-estimates">Chi phí ước tính và Live Credit</h3>
        <p>Chi phí được cấu hình là ước tính. Live Credit là tín dụng sử dụng dịch vụ. Các khoản này được xem riêng với doanh thu đã thanh toán.</p>
      </section>
    </>}
  </section>;
}
