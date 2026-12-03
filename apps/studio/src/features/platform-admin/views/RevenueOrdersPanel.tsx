import { useRef, useState } from "react";
import type { AdminRevenueOrder, AdminRevenueOrdersV2 } from "../contracts";
import type { OrderCommandsApi } from "../orderCommandsApi";
import {
  applyPatches,
  canCancel,
  canRefund,
  refundIsResume,
  type OrderPatch,
} from "../orderCommandsContracts";
import { OrderCommandDialog, type OrderCommandKind } from "./OrderCommandDialog";
import { isRevenueOrderID, type RevenueOrdersQuery, type RevenuePlanFilter } from "../query";
import type { RevenueTimeBasis } from "../revenueTimeBasis";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { vnd } from "../components/metricFormatting";

const orderStatuses = {
  paid: "Đã thanh toán",
  pending: "Đang chờ",
  failed: "Thất bại",
  cancelled: "Đã hủy",
  expired: "Hết hạn",
} as const;
const creditStatuses = {
  none: "Không áp dụng",
  pending: "Đang cộng phút và lượt",
  granted: "Đã cộng phút và lượt",
  failed: "Cộng phút và lượt thất bại",
} as const;
const productKinds = { plan: "Gói", topup: "Nạp thêm phút" } as const;
const providerNames = { momo: "MoMo", payos: "PayOS" } as const;
const refundText = (row: AdminRevenueOrder) =>
  row.refund_state === "refunded"
    ? `Đã hoàn tiền${row.refund_amount_vnd ? ` ${vnd(row.refund_amount_vnd)}` : ""}`
    : row.refund_state === "pending"
      ? "Hoàn tiền đã ghi nhận, đang thu hồi phút và lượt"
      : "";
const vietnamTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "Chưa thanh toán";

const windowText = (window: { from: string; to: string }) =>
  `Từ ${vietnamTime(window.from)} đến trước ${vietnamTime(window.to)} (giờ Việt Nam)`;

type Filters = Pick<RevenueOrdersQuery, "order_status" | "credit_grant" | "order_id">;
export function RevenueOrdersPanel({
  state: liveState,
  planFilter,
  onClearPlanFilter,
  filters,
  onFiltersChange,
  onPageChange,
  timeBasis = "created_at",
  paidTimeAvailable = false,
  onTimeBasisChange,
  orderCommands,
  onOrdersChanged,
  onRetry,
}: {
  state: AdminQueryState<AdminRevenueOrdersV2>;
  planFilter?: RevenuePlanFilter;
  onClearPlanFilter?: () => void;
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  onPageChange: (offset: number) => void;
  /** Which timestamp the list is windowed by; the revenue figures above count by paid time. */
  timeBasis?: RevenueTimeBasis;
  /** False until the API is confirmed to apply the paid-time basis. */
  paidTimeAvailable?: boolean;
  onTimeBasisChange?: (basis: RevenueTimeBasis) => void;
  /** Cancel / refund commands; without it the list is read-only. */
  orderCommands?: OrderCommandsApi;
  /** Called after a command changed an order, so the list reloads from the server. */
  onOrdersChanged?: () => void;
  /** Reads the list again after a failure. */
  onRetry?: () => void;
}) {
  // Keep the last loaded page on screen while a reload runs (the dialogs and row actions depend on it).
  // Rows from the other basis are never kept: they would sit under the wrong date explanation.
  const planScope = JSON.stringify([
    planFilter?.plan_code,
    planFilter?.product_kind,
    filters.order_id,
  ]);
  const [orderIDInput, setOrderIDInput] = useState(filters.order_id ?? "");
  const [orderIDInvalid, setOrderIDInvalid] = useState(false);
  const orderIDRef = useRef<HTMLInputElement>(null);
  const lastData = useRef<{
    data: AdminRevenueOrdersV2;
    timeBasis: RevenueTimeBasis;
    planScope: string;
  } | null>(null);
  if (liveState.kind === "ready") lastData.current = { data: liveState.data, timeBasis, planScope };
  const state: AdminQueryState<AdminRevenueOrdersV2> =
    liveState.kind === "loading" &&
    !planFilter &&
    lastData.current &&
    lastData.current.timeBasis === timeBasis &&
    lastData.current.planScope === planScope
      ? { key: liveState.key, kind: "ready", data: lastData.current.data }
      : liveState;
  const paidBasis = timeBasis === "paid_at";
  // Rows changed by a command stay consistent until the next page of data arrives.
  const [patched, setPatched] = useState<{
    base: AdminRevenueOrdersV2 | null;
    map: Record<string, OrderPatch>;
  }>({ base: null, map: {} });
  const [dialog, setDialog] = useState<{
    order: AdminRevenueOrder;
    kind: OrderCommandKind;
  } | null>(null);
  const changed = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const current = state.kind === "ready" ? state.data : null;
  const patches = current && patched.base === current ? patched.map : {};
  function applied(orderId: string, patch: OrderPatch) {
    changed.current = true;
    setPatched((previous) => {
      const map = previous.base === current ? previous.map : {};
      return { base: current, map: { ...map, [orderId]: { ...map[orderId], ...patch } } };
    });
  }
  function closeDialog() {
    setDialog(null);
    if (changed.current) {
      changed.current = false;
      onOrdersChanged?.();
    }
    // The row buttons may be gone after a change: do not drop keyboard focus on the page body.
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body)
        titleRef.current?.focus();
    });
  }
  const failedGrantSelected =
    (paidBasis || filters.order_status === "paid") && filters.credit_grant === "failed";
  return (
    <section aria-labelledby="admin-revenue-orders-title">
      <h3 id="admin-revenue-orders-title" ref={titleRef} tabIndex={-1}>
        Giao dịch gần đây
      </h3>
      {planFilter ? (
        <p>
          <code>{planFilter.plan_code}</code> ·{" "}
          {planFilter.product_kind === "plan" ? "Gói" : "Nạp thêm"}{" "}
          <button
            type="button"
            onClick={() => {
              onClearPlanFilter?.();
              titleRef.current?.focus();
            }}
          >
            Bỏ lọc theo gói
          </button>
        </p>
      ) : null}
      <fieldset
        className="platform-admin__filters"
        aria-describedby="admin-revenue-basis-note"
        disabled={Boolean(planFilter)}
      >
        <legend>Lọc theo</legend>
        <label>
          <input
            type="radio"
            name="admin-revenue-orders-basis"
            checked={!paidBasis}
            onChange={() => onTimeBasisChange?.("created_at")}
          />{" "}
          Ngày tạo đơn
        </label>
        <label>
          <input
            type="radio"
            name="admin-revenue-orders-basis"
            checked={paidBasis}
            disabled={!paidTimeAvailable}
            onChange={() => onTimeBasisChange?.("paid_at")}
          />{" "}
          Ngày thanh toán
        </label>
      </fieldset>
      <p id="admin-revenue-basis-note" className="platform-admin__explanation">
        {paidBasis
          ? "Danh sách này lọc theo ngày thanh toán và chỉ gồm đơn đã thanh toán, cùng cách tính với doanh thu và biểu đồ ở trên. Đơn tạo trước kỳ nhưng thanh toán trong kỳ có ở đây; đơn chưa thanh toán thì không."
          : "Danh sách này lọc theo ngày tạo đơn, còn doanh thu và biểu đồ ở trên tính theo ngày thanh toán. Một đơn tạo trước kỳ nhưng thanh toán trong kỳ có trong doanh thu mà không có ở đây, nên không cộng danh sách này để đối chiếu với biểu đồ."}
        {paidTimeAvailable
          ? ""
          : " Chưa bật xem theo ngày thanh toán: máy chủ chưa được xác nhận hỗ trợ, nên chưa thể đối chiếu danh sách với doanh thu."}
        {" Email khách hàng luôn ở dạng đã che."}
      </p>
      {state.kind === "ready" ? <p>{windowText(state.data.window)}</p> : null}
      <form
        className="platform-admin__filters"
        onSubmit={(event) => {
          event.preventDefault();
          const orderID = orderIDInput.trim();
          const invalid = orderID !== "" && !isRevenueOrderID(orderID);
          setOrderIDInvalid(invalid);
          if (invalid) {
            orderIDRef.current?.focus();
            return;
          }
          onFiltersChange({ ...filters, order_id: orderID.toLowerCase() || undefined });
        }}
      >
        <label className="platform-admin__search-field">
          Mã đơn hàng (UUID)
          <input
            ref={orderIDRef}
            value={orderIDInput}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={orderIDInvalid || undefined}
            aria-describedby={orderIDInvalid ? "admin-revenue-order-id-error" : undefined}
            onChange={(event) => {
              setOrderIDInput(event.target.value);
              setOrderIDInvalid(false);
            }}
          />
        </label>
        <button type="submit" className="platform-admin__ghost">
          Tìm đơn
        </button>
        {filters.order_id ? (
          <button
            type="button"
            className="platform-admin__ghost"
            onClick={() => {
              setOrderIDInput("");
              setOrderIDInvalid(false);
              onFiltersChange({ ...filters, order_id: undefined });
              orderIDRef.current?.focus();
            }}
          >
            Bỏ lọc mã đơn
          </button>
        ) : null}
        {orderIDInvalid ? (
          <p id="admin-revenue-order-id-error" role="alert">
            Nhập mã đơn theo định dạng UUID.
          </p>
        ) : null}
      </form>
      <div className="platform-admin__filters">
        <label>
          Trạng thái đơn
          <select
            value={paidBasis ? "paid" : (filters.order_status ?? "")}
            disabled={paidBasis || Boolean(planFilter)}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                order_status: event.target.value as Filters["order_status"],
              })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(orderStatuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Trạng thái cộng phút và lượt
          <select
            value={filters.credit_grant ?? ""}
            disabled={Boolean(planFilter)}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                credit_grant: event.target.value as Filters["credit_grant"],
              })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(creditStatuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="platform-admin__ghost"
          aria-pressed={failedGrantSelected}
          disabled={Boolean(planFilter)}
          onClick={() => {
            if (paidBasis) {
              onFiltersChange({ ...filters, credit_grant: failedGrantSelected ? "" : "failed" });
              return;
            }
            onFiltersChange(
              failedGrantSelected
                ? { ...filters, order_status: "", credit_grant: "" }
                : { ...filters, order_status: "paid", credit_grant: "failed" },
            );
          }}
        >
          Đã thanh toán nhưng chưa cộng phút và lượt
        </button>
      </div>
      {state.kind !== "ready" ? (
        <AdminState
          kind={state.kind === "idle" ? "loading" : state.kind}
          failure={state.kind === "unavailable" ? state.failure : undefined}
          label="danh sách giao dịch"
          onRetry={onRetry}
        />
      ) : (
        <>
          <p aria-live="polite">
            {paidBasis ? "Tổng đơn đã thanh toán trong kỳ" : "Tổng đơn phù hợp"}: {state.data.total}
          </p>
          <DataTable
            caption="Giao dịch thanh toán gần đây"
            label="Bảng giao dịch thanh toán gần đây"
            rows={applyPatches(state.data.items, patches)}
            rowKey={(row) => row.order_id}
            columns={[
              paidBasis
                ? {
                    key: "paid",
                    label: "Thanh toán (giờ Việt Nam)",
                    render: (row) => vietnamTime(row.paid_at),
                  }
                : {
                    key: "created",
                    label: "Tạo đơn (giờ Việt Nam)",
                    render: (row) => vietnamTime(row.created_at),
                  },
              {
                key: "payment",
                label: paidBasis ? "Đơn / ngày tạo" : "Thanh toán / đơn",
                render: (row) => (
                  <span className="platform-admin__wrap-text">
                    <code>{row.order_id}</code>
                    <br />
                    {orderStatuses[row.status]} · {vnd(row.amount_vnd)}
                    <br />
                    {paidBasis
                      ? `Tạo đơn: ${vietnamTime(row.created_at)}`
                      : vietnamTime(row.paid_at)}
                    {refundText(row) ? (
                      <>
                        <br />
                        <strong>{refundText(row)}</strong>
                      </>
                    ) : null}
                  </span>
                ),
              },
              {
                key: "product",
                label: "Sản phẩm / cổng",
                render: (row) => (
                  <span className="platform-admin__wrap-text">
                    {productKinds[row.product_kind]} · {row.plan_code}
                    <br />
                    {providerNames[row.provider]}
                  </span>
                ),
              },
              {
                key: "credit",
                label: "Cộng phút và lượt",
                render: (row) => (
                  <span className="platform-admin__wrap-text">
                    {creditStatuses[row.credit_grant_status]}
                    {row.paid_after_expiry ? " · Thanh toán sau hết hạn" : ""}
                  </span>
                ),
              },
              {
                key: "merchant",
                label: "Cửa hàng / khách hàng",
                render: (row) => (
                  <span className="platform-admin__wrap-text">
                    {row.workspace_name ?? "Chưa có tên cửa hàng"}
                    <br />
                    {row.customer_email_masked ?? "Không có email"}
                  </span>
                ),
              },
              ...(orderCommands
                ? [
                    {
                      key: "actions",
                      label: "Thao tác",
                      render: (row: AdminRevenueOrder) => (
                        <span className="platform-admin__row-actions">
                          {canCancel(row) ? (
                            <button
                              type="button"
                              className="platform-admin__ghost"
                              onClick={() => setDialog({ order: row, kind: "cancel" })}
                            >
                              Hủy đơn
                            </button>
                          ) : null}
                          {canRefund(row) ? (
                            <button
                              type="button"
                              className="platform-admin__ghost"
                              onClick={() => setDialog({ order: row, kind: "refund" })}
                            >
                              {refundIsResume(row) ? "Tiếp tục hoàn tiền" : "Ghi nhận hoàn tiền"}
                            </button>
                          ) : null}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          {!state.data.items.length ? <p>Không có giao dịch phù hợp.</p> : null}
          <nav className="platform-admin__pagination" aria-label="Phân trang giao dịch gần đây">
            <button
              type="button"
              disabled={state.data.offset === 0}
              onClick={() => onPageChange(Math.max(0, state.data.offset - state.data.limit))}
            >
              Trang trước
            </button>
            <span>Trang {Math.floor(state.data.offset / state.data.limit) + 1}</span>
            <button
              type="button"
              disabled={
                state.data.offset + state.data.limit >= state.data.total ||
                state.data.offset + state.data.limit > 10000
              }
              onClick={() => onPageChange(state.data.offset + state.data.limit)}
            >
              Trang sau
            </button>
          </nav>
        </>
      )}
      {dialog && orderCommands ? (
        <OrderCommandDialog
          api={orderCommands}
          order={dialog.order}
          kind={dialog.kind}
          onClose={closeDialog}
          onApplied={applied}
        />
      ) : null}
    </section>
  );
}
