import type { AdminRevenueV2, AdminRevenueOrdersV2 } from "../contracts";
import type { RevenueOrdersQuery, RevenuePlanFilter } from "../query";
import type { RevenueTimeBasis } from "../revenueTimeBasis";
import type { OrderCommandsApi } from "../orderCommandsApi";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";
import { vnd } from "../components/metricFormatting";
import { DataTable } from "../components/DataTable";
import { RevenueOrdersPanel } from "./RevenueOrdersPanel";
import { RevenuePlansPanel } from "./RevenuePlansPanel";
import type { RevenuePlans } from "../revenuePlansContracts";

const signedVnd = (value: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
    signDisplay: "exceptZero",
  }).format(value);
const signedPercent = (value: number) =>
  `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(value)}%`;
const providerNames: Record<string, string> = { payos: "PayOS" };
const kindNames: Record<string, string> = { plan: "Gói dịch vụ", topup: "Nạp thêm phút" };
// Unknown provider ids are shown as inert, bounded text, never trusted markup.
const providerLabel = (id: string) => {
  const known = providerNames[id.toLowerCase()];
  if (known) return known;
  return `${id.replace(/[^\p{L}\p{N}._-]/gu, "?").slice(0, 32)} (nhà cung cấp khác)`;
};
const datetime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export function RevenueView({
  state,
  orders,
  orderCommands,
  onOrdersChanged,
  plans,
  planFilter,
  onPlanFilterChange,
  orderFilters,
  onOrderFiltersChange,
  onOrderPageChange,
  orderTimeBasis,
  paidTimeAvailable,
  onOrderTimeBasisChange,
  onRetry,
}: {
  state: AdminQueryState<AdminRevenueV2>;
  orders?: AdminQueryState<AdminRevenueOrdersV2>;
  orderCommands?: OrderCommandsApi;
  onOrdersChanged?: () => void;
  plans?: AdminQueryState<RevenuePlans>;
  planFilter?: RevenuePlanFilter;
  onPlanFilterChange?: (filter?: RevenuePlanFilter) => void;
  orderFilters?: Pick<RevenueOrdersQuery, "order_status" | "credit_grant" | "order_id">;
  onOrderFiltersChange?: (
    filters: Pick<RevenueOrdersQuery, "order_status" | "credit_grant" | "order_id">,
  ) => void;
  onOrderPageChange?: (offset: number) => void;
  orderTimeBasis?: RevenueTimeBasis;
  paidTimeAvailable?: boolean;
  onOrderTimeBasisChange?: (basis: RevenueTimeBasis) => void;
  // Reads the revenue sources again (the dashboard's reload).
  onRetry?: () => void;
}) {
  return (
    <section className="platform-admin__business-data" aria-labelledby="admin-revenue-title">
      <h2 id="admin-revenue-title">Doanh thu</h2>
      {state.kind !== "ready" ? (
        <AdminState
          kind={state.kind === "idle" ? "loading" : state.kind}
          failure={state.kind === "unavailable" ? state.failure : undefined}
          label="doanh thu"
          onRetry={onRetry}
        />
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
              label="Đơn đã thanh toán / đơn tạo trong kỳ"
              {...state.data.payment_success_rate}
              unit="%"
              helper="Trạng thái hiện tại của các giao dịch được tạo trong kỳ; không phải tỷ lệ các lần gọi nhà cung cấp."
            />
            <MetricCard label="Người thanh toán lần đầu" {...state.data.first_time_payers} />
            {/* Shown only once the API can produce them: a card that always says "no data" reads as broken. */}
            {state.data.mrr.availability === "available" ? (
              <MetricCard label="Doanh thu định kỳ hàng tháng" {...state.data.mrr} format={vnd} />
            ) : null}
            {state.data.arr.availability === "available" ? (
              <MetricCard label="Doanh thu định kỳ hàng năm" {...state.data.arr} format={vnd} />
            ) : null}
            {state.data.refunds.availability === "available" ? (
              <MetricCard
                label="Hoàn tiền của đơn đã thanh toán trong kỳ"
                {...state.data.refunds}
                format={vnd}
                helper="Tổng tiền hoàn toàn phần đã ghi nhận hoàn tất cho các đơn thanh toán trong kỳ; không phải tiền đã đối soát với nhà cung cấp hay tiền hoàn phát sinh trong kỳ."
              />
            ) : null}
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
              ...(state.data.by_kind
                ? ([["Doanh thu theo loại", state.data.by_kind, "Loại"]] as const)
                : []),
              ["Doanh thu theo gói", state.data.by_plan, "Mã gói"],
              ["Doanh thu theo cửa hàng", state.data.by_merchant, "Mã cửa hàng"],
              ...(state.data.by_provider
                ? ([
                    ["Doanh thu theo cổng thanh toán", state.data.by_provider, "Cổng thanh toán"],
                  ] as const)
                : []),
            ] as const
          ).map(([caption, rows, idLabel]) => (
            <section key={caption} aria-label={caption}>
              <DataTable
                caption={caption}
                label={`Bảng ${caption.toLowerCase()}`}
                rows={rows}
                rowKey={(row) => row.id}
                columns={[
                  {
                    key: "id",
                    label: idLabel,
                    render: (row) => (
                      <span className="platform-admin__wrap-text">
                        {idLabel === "Cổng thanh toán"
                          ? providerLabel(row.id)
                          : idLabel === "Loại"
                            ? (kindNames[row.id] ?? row.id)
                            : (row.label ?? row.id)}
                      </span>
                    ),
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
          {state.data.payment_operations ? (
            <section aria-labelledby="admin-payment-operations">
              <h3 id="admin-payment-operations">Vận hành thanh toán</h3>
              <p>
                Số đơn theo trạng thái hiện tại của đơn tạo trong kỳ. Đây là số liệu vận hành, không
                phải doanh thu; số 0 là kết quả được đo.
              </p>
              <div className="platform-admin__metric-grid">
                {(
                  [
                    [
                      "Đơn chưa đối soát thanh toán",
                      state.data.payment_operations.unsettled_orders,
                    ],
                    [
                      "Đã thanh toán, đang chờ cộng phút và lượt",
                      state.data.payment_operations.credit_grant_pending,
                    ],
                    [
                      "Đã thanh toán, cộng phút và lượt thất bại",
                      state.data.payment_operations.credit_grant_failed,
                    ],
                    [
                      "Thanh toán sau khi đơn hết hạn",
                      state.data.payment_operations.paid_after_expiry,
                    ],
                    ["Đơn đã đối soát", state.data.payment_operations.reconciled_orders],
                  ] as const
                ).map(([label, value]) => (
                  <MetricCard key={label} label={label} value={value} availability="available" />
                ))}
              </div>
              {state.data.payment_operations.credit_grant_failed > 0 ||
              state.data.payment_operations.paid_after_expiry > 0 ? (
                <p role="alert">
                  Cần kiểm tra vận hành: có đơn đã thanh toán nhưng cộng phút và lượt thất bại hoặc
                  thanh toán sau khi hết hạn.
                </p>
              ) : null}
            </section>
          ) : (
            <p>Chưa có dữ liệu vận hành thanh toán từ nguồn.</p>
          )}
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
            <h3 id="admin-revenue-estimates">Chi phí ước tính và phút live</h3>
            <p>
              Chi phí được cấu hình là ước tính. Phút live là số phút khách được dùng để lên sóng.
              Các khoản này được xem riêng với doanh thu đã thanh toán.
            </p>
          </section>
        </>
      )}
      {plans ? (
        <RevenuePlansPanel
          state={plans}
          onRetry={onRetry}
          onSelect={
            onPlanFilterChange &&
            ((filter) => {
              onPlanFilterChange(filter);
              document.getElementById("admin-revenue-orders-title")?.focus();
            })
          }
        />
      ) : null}
      {orders ? (
        <RevenueOrdersPanel
          onRetry={onRetry}
          state={orders}
          planFilter={planFilter}
          onClearPlanFilter={onPlanFilterChange && (() => onPlanFilterChange())}
          filters={planFilter ? { order_id: orderFilters?.order_id } : (orderFilters ?? {})}
          onFiltersChange={(filters) => onOrderFiltersChange?.({ ...orderFilters, ...filters })}
          onPageChange={onOrderPageChange ?? (() => {})}
          timeBasis={orderTimeBasis}
          paidTimeAvailable={paidTimeAvailable}
          onTimeBasisChange={onOrderTimeBasisChange}
          orderCommands={orderCommands}
          onOrdersChanged={onOrdersChanged}
        />
      ) : null}
    </section>
  );
}
