import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { vnd } from "../components/metricFormatting";
import type { RevenuePlanRow, RevenuePlans } from "../revenuePlansContracts";
import { isRevenuePlanCode, type RevenuePlanFilter } from "../query";
import type { AdminQueryState } from "../useAdminQuery";

const kinds: Record<string, string> = { plan: "Gói", topup: "Nạp thêm", "*": "Tất cả" };
const count = (value: number) => value.toLocaleString("vi-VN");

/** Paid revenue by plan for the page's date range; photo and video units are never added to minutes or money. */
export function RevenuePlansPanel({
  state,
  onRetry,
  onSelect,
}: {
  state: AdminQueryState<RevenuePlans>;
  onRetry?: () => void;
  onSelect?: (filter: RevenuePlanFilter) => void;
}) {
  const data = state.kind === "ready" ? state.data : undefined;
  const legacyAtCap = data?.total_groups === undefined && data?.items.length === 500;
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
          {legacyAtCap ? (
            <p role="status">
              Máy chủ trả tối đa 500 nhóm. Chưa thể xác minh tổng doanh thu của tất cả nhóm.
            </p>
          ) : state.data.total_groups !== undefined &&
            state.data.total_groups > state.data.items.length ? (
            <p role="status">
              Hiển thị {count(state.data.items.length)} / {count(state.data.total_groups)} nhóm.
              Dòng tổng tính tất cả nhóm.
            </p>
          ) : null}
          <DataTable<RevenuePlanRow>
            caption="Doanh thu theo gói"
            label="Doanh thu theo gói"
            rows={legacyAtCap ? state.data.items : [...state.data.items, state.data.totals]}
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
              ...(onSelect
                ? [
                    {
                      key: "orders",
                      label: "Giao dịch",
                      render: ({ plan_code, product_kind }: RevenuePlanRow) =>
                        isRevenuePlanCode(plan_code) &&
                        (product_kind === "plan" || product_kind === "topup") ? (
                          <button
                            type="button"
                            aria-label={`Xem giao dịch: ${plan_code}, ${kinds[product_kind]}`}
                            onClick={() => onSelect({ plan_code, product_kind })}
                          >
                            Xem giao dịch
                          </button>
                        ) : null,
                    },
                  ]
                : []),
              { key: "paid", label: "Đơn đã thanh toán", render: (r) => count(r.paid_count) },
              { key: "total", label: "Đã thanh toán", render: (r) => vnd(r.total_vnd) },
              {
                key: "refund",
                label: "Đã hoàn tiền",
                render: (r) => `${vnd(r.refunded_vnd)} (${count(r.refunded_count)} đơn)`,
              },
              { key: "net", label: "Sau hoàn tiền", render: (r) => vnd(r.net_vnd) },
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
