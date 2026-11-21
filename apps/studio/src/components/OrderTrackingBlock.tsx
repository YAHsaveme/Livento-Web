import { ShoppingBag } from "lucide-react";
import {
  NOT_SOLD_LABEL,
  countLabel,
  needsCheckTotal,
  orderTrackingFlag,
} from "../features/order-tracking/adapter";
import { useOrderTracking } from "../features/order-tracking/useOrderTracking";
import { OrderClosersList } from "./OrderClosersList";
import { usePaged } from "./common/Pager";

const ON = orderTrackingFlag();
const num = new Intl.NumberFormat("vi-VN");

const clock = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    : "";
};

const errorText: Record<string, string> = {
  forbidden: "Bạn không có quyền xem số chốt qua comment của phiên này.",
  not_found: "Không tìm thấy phiên để đọc số chốt qua comment.",
  expired: "Số chốt qua comment của phiên này đã hết hạn lưu (90 ngày).",
  unavailable: "Chưa tải được số chốt qua comment.",
};

// "Chốt qua comment": per code, how many closed and how much. Not a sale. Loading and errors
// never show a number; the flag off renders nothing and calls nothing.
export function OrderTrackingBlock(props: {
  tenantID: string;
  sessionID: string;
  poll: boolean;
  canErase?: boolean;
}) {
  return ON ? <OrderTrackingInner {...props} /> : null;
}

function OrderTrackingInner({
  tenantID,
  sessionID,
  poll,
  canErase = false,
}: {
  tenantID: string;
  sessionID: string;
  poll: boolean;
  canErase?: boolean;
}) {
  const { view, reload } = useOrderTracking({ enabled: true, tenantID, sessionID, poll });
  const data = view.data;
  const pagedCodes = usePaged(data?.per_code ?? [], 10, sessionID);
  // Feature off on the API, or never enabled for this session: nothing to show.
  if (view.status === "disabled" || (data && data.coverage.state === "not_started")) return null;
  const label = data ? countLabel(data.count_mode) : "";
  const check = data ? needsCheckTotal(data) : null;

  return (
    <section
      className={`order-tracking${view.status === "stale" ? " is-stale" : ""}`}
      aria-label="Chốt qua comment"
      data-testid="order-tracking"
      data-state={view.status}
    >
      <header className="order-tracking-head">
        <strong>
          <ShoppingBag size={15} aria-hidden="true" /> Chốt qua comment
        </strong>
        <span className="order-tracking-badge">{NOT_SOLD_LABEL}</span>
      </header>

      {view.status === "loading" && <p role="status">Đang tải số chốt qua comment…</p>}
      {!data && view.status in errorText && (
        <p role="alert">
          {errorText[view.status]}
          {view.status === "unavailable" && (
            <button type="button" onClick={reload}>
              Thử lại
            </button>
          )}
        </p>
      )}

      {data && (
        <>
          <p className="order-tracking-total">
            <strong>{num.format(data.primary_count)}</strong> {label} ·{" "}
            <strong>{num.format(data.quantity_total)}</strong> sản phẩm đã chốt
          </p>
          {data.count_mode === "comments" && (
            <p className="order-tracking-note">
              Facebook ẩn người bình luận nên đang đếm theo lượt chốt, không theo số người.
            </p>
          )}
          {data.per_code.length > 0 && (
            <ul className="order-tracking-list">
              {pagedCodes.rows.map((row) => (
                <li key={row.code}>
                  <span className="order-tracking-code">{row.code}</span>
                  <span className="order-tracking-name">{row.product_name || "Sản phẩm"}</span>
                  <span className="order-tracking-nums">
                    {num.format(row.count)} {label} · SL {num.format(row.quantity)}
                    {row.needs_info + row.needs_review > 0 &&
                      ` · ${num.format(row.needs_info + row.needs_review)} cần kiểm tra`}
                    {!row.accepting && " · Hết hàng (không tính)"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {pagedCodes.pager}
          <p className="order-tracking-note">
            {check === null
              ? "Chưa có số lượt thiếu/cần kiểm tra."
              : `${num.format(check)} lượt thiếu/cần kiểm tra.`}{" "}
            Chưa tách theo size/màu. Shop tự xác nhận theo tổng.
          </p>
          {data.coverage.state === "paused" && (
            <p className="order-tracking-note">Ghi nhận đang tắt cho phiên này.</p>
          )}
          {data.coverage.state === "draining" && (
            <p className="order-tracking-note">
              Phiên đã kết thúc; bình luận đến muộn vẫn được tính trong 24 giờ.
            </p>
          )}
          {view.status === "stale" ? (
            <p className="order-tracking-note" role="status">
              Chưa cập nhật được · đang hiện số lúc {clock(data.read_at)}{" "}
              <button type="button" onClick={reload}>
                Thử lại
              </button>
            </p>
          ) : (
            <p className="order-tracking-note">Cập nhật lúc {clock(data.read_at)}</p>
          )}
        </>
      )}
      {data && (
        <OrderClosersList
          tenantID={tenantID}
          sessionID={sessionID}
          poll={poll || data.coverage.state === "draining"}
          canErase={canErase}
        />
      )}
    </section>
  );
}
