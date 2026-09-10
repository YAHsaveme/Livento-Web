import { CheckCircle2, CircleAlert, Clock3, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../api";
import { customerApi } from "../../customer/api";
import { formatVND } from "../../customer/format";
import type { PaymentOrder } from "../../customer/types";
import { SiteFrame } from "../components/SiteFrame";
import { useDocumentTitle } from "../useDocumentTitle";
import { isUUID, paymentOrderKey, paymentTenantKey } from "./storage";

export function PaymentResultPage() {
  useDocumentTitle("Kết quả thanh toán LIVENTO");
  const queryOrderID = new URLSearchParams(window.location.search).get("livento_order_id") || "";
  const orderID = isUUID(queryOrderID)
    ? queryOrderID
    : window.sessionStorage.getItem(paymentOrderKey) || "";
  const tenantID = window.sessionStorage.getItem(paymentTenantKey) || "";
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer = 0;
    let attempts = 0;
    async function load() {
      if (!isUUID(orderID) || !isUUID(tenantID)) {
        setError("Không tìm thấy mã đơn thanh toán hợp lệ trên thiết bị này.");
        return;
      }
      try {
        if (!api.token && !(await api.refreshSession()))
          throw new Error("Phiên đăng nhập đã hết hạn.");
        const next = await customerApi.getPaymentOrder(tenantID, orderID);
        if (!active) return;
        setOrder(next);
        if (next.status === "pending" && attempts++ < 20) timer = window.setTimeout(load, 3000);
      } catch (loadError) {
        if (active)
          setError(
            loadError instanceof Error ? loadError.message : "Chưa thể kiểm tra đơn thanh toán.",
          );
      }
    }
    void load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [orderID, tenantID]);

  const status = order?.status;
  return (
    <SiteFrame>
      <section className="payment-result">
        <div className="payment-result-panel">
          {!order && !error && (
            <>
              <LoaderCircle className="spin" size={34} />
              <h1>Đang xác minh thanh toán</h1>
              <p>Hệ thống đang chờ thông báo có chữ ký từ nhà cung cấp thanh toán.</p>
            </>
          )}
          {order && status === "paid" && (
            <>
              <CheckCircle2 className="payment-success-icon" size={38} />
              <h1>Thanh toán đã được xác nhận</h1>
              <p>
                Gói <strong>{order.plan_code}</strong> đã được kích hoạt cho workspace.
              </p>
              <strong className="payment-amount">{formatVND(order.amount_vnd)}</strong>
              <a className="site-button site-button-primary" href="/studio">
                Vào LIVENTO Studio
              </a>
            </>
          )}
          {status === "pending" && (
            <>
              <Clock3 className="payment-pending-icon" size={38} />
              <h1>Đang chờ xác nhận</h1>
              <p>Không đóng trang này. LIVENTO đang kiểm tra trạng thái trực tiếp từ backend.</p>
            </>
          )}
          {status && status !== "paid" && status !== "pending" && (
            <>
              <CircleAlert className="payment-error-icon" size={38} />
              <h1>Thanh toán chưa hoàn tất</h1>
              <p>
                Đơn đang ở trạng thái <strong>{status}</strong>. Thuê bao chưa được kích hoạt.
              </p>
              <a className="site-button site-button-outline" href="/lien-he">
                Liên hệ hỗ trợ
              </a>
            </>
          )}
          {error && (
            <>
              <CircleAlert className="payment-error-icon" size={38} />
              <h1>Chưa thể xác minh</h1>
              <p>{error}</p>
              <a className="site-button site-button-outline" href="/lien-he">
                Liên hệ hỗ trợ
              </a>
            </>
          )}
        </div>
      </section>
    </SiteFrame>
  );
}
