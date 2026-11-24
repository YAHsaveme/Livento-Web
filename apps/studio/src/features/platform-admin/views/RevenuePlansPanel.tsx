import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { vnd } from "../components/metricFormatting";
import type { RevenuePlanRow, RevenuePlans } from "../revenuePlansContracts";
import type { AdminQueryState } from "../useAdminQuery";

const kinds: Record<string, string> = { plan: "Gói", topup: "Nạp thêm", "*": "Tất cả" };
const count = (value: number) => value.toLocaleString("vi-VN");

/** Paid revenue by plan for the page's date range; photo and video units are never added to minutes or money. */
export function RevenuePlansPanel({
  state,
  onRetry,
}: {
  state: AdminQueryState<RevenuePlans>;
  onRetry?: () => void;
}) {
  return (
    <section aria-labelledby="admin-revenue-plans-title">
      <h3 id="admin-revenue-plans-title">Doanh thu theo gói</h3>
      {state.kind !== "ready" ? (
        <AdminState
          kind={state.kind === "idle" ? "loading" : state.kind}
          failure={state.kind === "unavailable" ? state.failure : undefined}
          label="doanh thu theo gói"
          onRetry={onRetry}
          text={{
            disabled: {
              title: "Báo cáo theo gói chưa được bật",
              detail: "Máy chủ chưa mở báo cáo doanh thu theo gói.",
            },
          }}
        />
      ) : (
        <>
          <p>
            Đơn đã thanh toán trong kỳ, nhóm theo mã gói. Hoàn tiền chỉ tính khi đã thu hồi xong.
            Lượt đã dùng ròng của mọi khách trong kỳ: {count(state.data.units_used.photo_units)}{" "}
            lượt ảnh, {count(state.data.units_used.video_units)} lượt video.
          </p>
          <DataTable<RevenuePlanRow>
            caption="Doanh thu theo gói"
            label="Doanh thu theo gói"
            rows={[...state.data.items, state.data.totals]}
            rowKey={(row) => `${row.plan_code}|${row.product_kind}`}
            columns={[
              {
                key: "plan",
                label: "Gói",
                render: (r) =>
                  r.plan_code === "*" ? <strong>Tổng</strong> : <code>{r.plan_code}</code>,
              },
              {
                key: "kind",
                label: "Loại",
                render: (r) => kinds[r.product_kind] ?? r.product_kind,
              },
              { key: "paid", label: "Đơn đã thanh toán", render: (r) => count(r.paid_count) },
              { key: "total", label: "Doanh thu", render: (r) => vnd(r.total_vnd) },
              {
                key: "refund",
                label: "Đã hoàn tiền",
                render: (r) => `${vnd(r.refunded_vnd)} (${count(r.refunded_count)} đơn)`,
              },
              { key: "net", label: "Thực thu", render: (r) => vnd(r.net_vnd) },
              { key: "photo", label: "Lượt ảnh đã bán", render: (r) => count(r.photo_units_sold) },
              {
                key: "video",
                label: "Lượt video đã bán",
                render: (r) => count(r.video_units_sold),
              },
            ]}
          />
        </>
      )}
    </section>
  );
}
