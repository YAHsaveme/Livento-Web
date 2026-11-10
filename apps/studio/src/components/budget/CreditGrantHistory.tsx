import { useEffect, useState } from "react";
import { formatCredit } from "@livento/web-contract";
import { api } from "../../api";
import { formatVND } from "../../customer/format";
import { customerApi } from "../../customer/api";
import { orderPlanLabel } from "../../customer/billingText";
import type { PaymentOrder, ServicePlan } from "../../customer/types";

type Page = { orders: PaymentOrder[]; has_more: boolean };

// Only granted orders are proof of delivery. This is purchase history, not a full ledger.
export function CreditGrantHistory({ tenantID }: { tenantID: string }) {
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState(false);
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  useEffect(() => {
    // Names are cosmetic: if the catalogs fail, rows fall back to the plan code.
    void Promise.all([customerApi.listPlans(), customerApi.listTopups()])
      .then(([a, b]) => setPlans([...a, ...b]))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setPage(null);
    setError(false);
    void api
      .request<Page>(
        `/workspaces/${encodeURIComponent(tenantID)}/billing/orders?limit=25&offset=${offset}`,
        { signal: controller.signal },
      )
      .then((data) => {
        if (!controller.signal.aborted) setPage(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [tenantID, offset, attempt]);
  const granted = page?.orders.filter(
    (order) => order.status === "paid" && ["granted", "none"].includes(order.credit_grant_status),
  );
  return (
    <section aria-labelledby="credit-grant-history-title">
      <h3 id="credit-grant-history-title">Lịch sử cộng số dư</h3>
      <p className="budget-caption">
        Các đơn thanh toán đã cộng số dư. Điều chỉnh khác hiển thị riêng bên dưới.
      </p>
      {!page && !error && <p role="status">Đang tải lịch sử cộng số dư…</p>}
      {error && (
        <p>
          Chưa tải được lịch sử cộng số dư.{" "}
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Thử lại
          </button>
        </p>
      )}
      {granted &&
        (granted.length ? (
          <ul>
            {granted.map((order) => (
              <li key={order.id}>
                <strong>
                  {order.credit_grant_ms > 0
                    ? `+${formatCredit(order.credit_grant_ms)} phút`
                    : `Gói ${orderPlanLabel(order, plans)}`}
                </strong>{" "}
                · {formatVND(order.amount_vnd)} ·{" "}
                {new Date(order.paid_at || order.created_at).toLocaleString("vi-VN")}
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có đơn đã cộng số dư trong trang này.</p>
        ))}
      {page && (offset > 0 || page.has_more) && (
        <div className="button-row">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset((value) => Math.max(0, value - 25))}
          >
            Trang trước
          </button>
          <button
            type="button"
            disabled={!page.has_more}
            onClick={() => setOffset((value) => value + 25)}
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
