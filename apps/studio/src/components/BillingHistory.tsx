import { FileText } from "lucide-react";
import { Panel } from "./common";
import { useEffect, useState } from "react";
import { api } from "../api";
import { customerApi } from "../customer/api";
import { creditGrantText, orderPlanLabel } from "../customer/billingText";
import type { PaymentOrder, ServicePlan } from "../customer/types";
import { formatVND } from "../customer/format";
import { downloadOwnData } from "../customer/download";
import { exportPaymentsCSV, exportWorkspaceData } from "../customer/exportData";

type Order = {
  id: string;
  plan_code: string;
  amount_vnd: number;
  status: PaymentOrder["status"];
  created_at: string;
  paid_at: string | null;
  credit_grant_ms: number;
  credit_grant_status: PaymentOrder["credit_grant_status"];
};
type Page = { orders: Order[]; has_more: boolean };
const labels: Record<string, string> = {
  pending: "Đang chờ thanh toán",
  paid: "Đã thanh toán",
  expired: "Đã hết hạn",
  failed: "Không thành công",
  cancelled: "Đã hủy",
};
export function BillingHistory({
  tenantID,
  canExportWorkspace = false,
}: {
  tenantID: string;
  canExportWorkspace?: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  useEffect(() => {
    // Names are cosmetic: if the catalogs fail, rows fall back to the plan code.
    void Promise.all([customerApi.listPlans(), customerApi.listTopups()])
      .then(([a, b]) => setPlans([...a, ...b]))
      .catch(() => undefined);
  }, []);
  const [notice, setNotice] = useState("");
  const [downloading, setDownloading] = useState(false);
  useEffect(() => {
    setOffset(0);
    setNotice("");
  }, [tenantID]);
  useEffect(() => {
    const controller = new AbortController();
    setPage(null);
    setError("");
    void api
      .request<Page>(
        `/workspaces/${encodeURIComponent(tenantID)}/billing/orders?limit=25&offset=${offset}`,
        { signal: controller.signal },
      )
      .then((result) => {
        if (!controller.signal.aborted) setPage(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Chưa tải được lịch sử thanh toán.");
      });
    return () => controller.abort();
  }, [tenantID, offset, attempt]);
  async function download(path: string, filename: string, mime: string) {
    setDownloading(true);
    setNotice("");
    try {
      await downloadOwnData(path, filename, mime);
      setNotice("Đã tải tệp về thiết bị.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa tải được tệp.");
    } finally {
      setDownloading(false);
    }
  }
  async function exportData(task: () => Promise<void>) {
    setDownloading(true);
    setNotice("");
    try {
      await task();
      setNotice("Đã tải tệp về thiết bị.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa xuất được dữ liệu.");
    } finally {
      setDownloading(false);
    }
  }
  return (
    <div className="billing-history" id="billing-history">
      <Panel title="Lịch sử thanh toán" icon={FileText}>
        <p>
          Biên nhận giao dịch không phải hóa đơn VAT. Hiệu chỉnh số dư không phải hoàn tiền mặt.
        </p>
        {!page && !error && <p role="status">Đang tải giao dịch…</p>}
        {error && (
          <div role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setAttempt((a) => a + 1)}>
              Thử lại
            </button>
          </div>
        )}
        {page && (
          <>
            {page.orders.length === 0 ? (
              <p>Chưa có giao dịch trong trang này.</p>
            ) : (
              <ul className="billing-history-list">
                {page.orders.map((order) => (
                  <li key={order.id}>
                    <strong>
                      {orderPlanLabel(order, plans)} · {formatVND(order.amount_vnd)}
                    </strong>
                    <p>
                      {labels[order.status] || "Trạng thái chưa xác định"} ·{" "}
                      {new Date(order.created_at).toLocaleString("vi-VN")}
                    </p>
                    <p>
                      Mã giao dịch: <code>{order.id}</code>
                    </p>
                    <p>{creditGrantText(order)}</p>
                    {order.status === "paid" &&
                      ["pending", "failed"].includes(order.credit_grant_status) && (
                        <a href="/lien-he">Liên hệ hỗ trợ đối soát</a>
                      )}
                    {order.status === "paid" && order.paid_at && (
                      <button
                        type="button"
                        disabled={downloading}
                        onClick={() =>
                          void download(
                            `/workspaces/${encodeURIComponent(tenantID)}/billing/orders/${encodeURIComponent(order.id)}/receipt`,
                            `livento-receipt-${order.id}.html`,
                            "text/html",
                          )
                        }
                      >
                        Tải biên nhận
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="button-row">
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                Kiểm tra lại giao dịch
              </button>
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((n) => Math.max(0, n - 25))}
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={!page.has_more}
                onClick={() => setOffset((n) => n + 25)}
              >
                Trang sau
              </button>
            </div>
          </>
        )}
        <p>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void exportData(() => exportPaymentsCSV(tenantID))}
          >
            Xuất lịch sử thanh toán CSV
          </button>
        </p>
        <hr />
        <h3>Dữ liệu tài khoản của bạn</h3>
        <p>
          Tải hồ sơ, danh sách không gian bạn tham gia và các lần đồng ý điều khoản. Tệp này không
          bao gồm sản phẩm, kịch bản hay dữ liệu của thành viên khác.
        </p>
        <button
          type="button"
          disabled={downloading}
          onClick={() =>
            void download("/auth/me/export", "livento-account-data.json", "application/json")
          }
        >
          Xuất dữ liệu tài khoản
        </button>
        {canExportWorkspace && (
          <>
            <h3>Dữ liệu không gian làm việc</h3>
            <p>
              Xuất danh mục sản phẩm, biến thể, thông tin sản phẩm, kịch bản đã lưu và danh sách
              phiên. Không bao gồm tệp media hay dữ liệu riêng của thành viên khác. Dữ liệu được đọc
              theo từng trang trong lúc xuất.
            </p>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void exportData(() => exportWorkspaceData(tenantID))}
            >
              Xuất dữ liệu không gian làm việc
            </button>
          </>
        )}
        {notice && <p role="status">{notice}</p>}
      </Panel>
    </div>
  );
}
