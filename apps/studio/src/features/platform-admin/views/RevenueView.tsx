import type { AdminRevenueV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";
import { vnd } from "../components/metricFormatting";
import { DataTable } from "../components/DataTable";

const signedVnd = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
    signDisplay: "exceptZero",
  }).format(value);
const signedPercent = (value: number) =>
  `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(value)}%`;
const datetime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export function RevenueView({ state }: { state: AdminQueryState<AdminRevenueV2> }) {
  return (
    <section className="platform-admin__business-data" aria-labelledby="admin-revenue-title">
      <h2 id="admin-revenue-title">Doanh thu</h2>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <p>Số liệu từ giao dịch đã thanh toán trong khoảng thời gian đã chọn.</p>
          <div className="platform-admin__metric-grid">
            <MetricCard
              label="Doanh thu đã thanh toán"
              {...state.data.paid_revenue_vnd}
              format={vnd}
            />
            <MetricCard
              label="Giao dịch đã thanh toán"
              value={state.data.paid_count}
              availability="available"
            />
            <MetricCard
              label="Giá trị trung bình mỗi giao dịch"
              {...state.data.aov_vnd}
              format={vnd}
            />
            <MetricCard
              label="Tỷ lệ thanh toán"
              {...state.data.payment_success_rate}
              unit="%"
              helper="Trạng thái hiện tại của các giao dịch được tạo trong kỳ; không phải tỷ lệ các lần gọi nhà cung cấp."
            />
            <MetricCard label="Người thanh toán lần đầu" {...state.data.first_time_payers} />
            <MetricCard label="Doanh thu định kỳ hàng tháng" {...state.data.mrr} format={vnd} />
            <MetricCard label="Doanh thu định kỳ hàng năm" {...state.data.arr} format={vnd} />
            <MetricCard label="Hoàn tiền" {...state.data.refunds} format={vnd} />
          </div>
          <section aria-labelledby="admin-revenue-comparison">
            <h3 id="admin-revenue-comparison">So với kỳ trước</h3>
            <p>
              {datetime(state.data.previous_period.window.from)} –{" "}
              {datetime(state.data.previous_period.window.to)} (giờ Việt Nam)
            </p>
            <div className="platform-admin__metric-grid">
              <MetricCard
                label="Doanh thu kỳ trước"
                {...state.data.previous_period.paid_revenue_vnd}
                format={vnd}
              />
              <MetricCard
                label="Chênh lệch doanh thu"
                {...state.data.previous_period.delta_vnd}
                format={signedVnd}
              />
              <MetricCard
                label="Thay đổi doanh thu (%)"
                {...state.data.previous_period.delta_percent}
                format={signedPercent}
                helper="Chỉ tính tỷ lệ khi doanh thu kỳ trước lớn hơn 0."
              />
            </div>
          </section>
          <p>
            Trạng thái hiện tại của giao dịch được tạo trong kỳ. Số đã thanh toán ở đây có thể khác
            số giao dịch thanh toán trong kỳ, do dùng mốc thời gian khác nhau.
          </p>
          <DataTable
            caption="Trạng thái giao dịch được tạo trong kỳ"
            label="Bảng trạng thái giao dịch"
            rowKey={(row) => row.label}
            rows={[
              { label: "Đã thanh toán", count: state.data.payment_success_rate.numerator },
              { label: "Đang chờ", count: state.data.pending },
              { label: "Thất bại", count: state.data.failed },
              { label: "Đã hủy", count: state.data.cancelled },
              { label: "Hết hạn", count: state.data.expired },
            ]}
            columns={[
              { key: "label", label: "Trạng thái", render: (row) => row.label },
              {
                key: "count",
                label: "Giao dịch",
                render: (row) => (row.count === null ? "Chưa có dữ liệu" : row.count),
              },
            ]}
          />
          {state.data.series.length ? (
            <TrendChart
              title="Doanh thu đã thanh toán theo thời gian"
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
          {(
            [
              ["Doanh thu theo gói", state.data.by_plan],
              ["Doanh thu theo cửa hàng", state.data.by_merchant],
            ] as const
          ).map(([caption, rows]) => (
            <section key={caption} aria-label={caption}>
              <DataTable
                caption={caption}
                label={`Bảng ${caption.toLowerCase()}`}
                rows={rows}
                rowKey={(row) => row.id}
                columns={[
                  {
                    key: "id",
                    label: "Mã gói / cửa hàng",
                    render: (row) => <span className="platform-admin__wrap-text">{row.id}</span>,
                  },
                  {
                    key: "count",
                    label: "Giao dịch đã thanh toán",
                    render: (row) => row.paid_count,
                  },
                  {
                    key: "revenue",
                    label: "Doanh thu đã thanh toán (VND)",
                    render: (row) => vnd(row.revenue_vnd),
                  },
                ]}
              />
              {!rows.length ? <p>Không có nhóm doanh thu được nguồn trả về trong kỳ này.</p> : null}
            </section>
          ))}
          <details>
            <summary>Thời điểm và cách tính doanh thu</summary>
            <p>
              Ghi nhận lúc {datetime(state.data.observed_at)} · {state.data.time_zone}. Doanh thu
              theo thời điểm thanh toán; trạng thái theo giao dịch được tạo trong kỳ.
            </p>
            <p>
              Mã nhóm do nguồn cung cấp. Danh sách cửa hàng giới hạn {state.data.limit} dòng, từ vị
              trí {state.data.offset}; không khẳng định đây là toàn bộ cửa hàng.
            </p>
            <p>{state.data.transaction_status_semantics}</p>
          </details>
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
