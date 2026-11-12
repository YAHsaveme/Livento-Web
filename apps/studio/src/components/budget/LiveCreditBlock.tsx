import type { ReactNode } from "react";
import { formatCredit } from "@livento/web-contract";
import { formatLiveCreditTime } from "../../api/liveCredits";
import type { LiveCreditState } from "../../types";
import { creditPresentation } from "../creditState";
import { usePaged } from "../common/Pager";
function when(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString("vi-VN") : "Đang cập nhật";
}
// The balance itself is WalletPanel (three wallets); this block keeps the per-session minutes and the details.
export function LiveCreditBlock({
  state,
  grantHistory,
}: {
  state: LiveCreditState;
  grantHistory?: ReactNode;
}) {
  const summary = state.kind === "ready" ? state.summary : null;
  const view = creditPresentation(state);
  const adjustment = summary?.last_adjustment;
  // One pager for the per-session table; the collapsed "Chi tiết" repeats the rows of the same page.
  const paged = usePaged(summary?.sessions ?? [], 10);
  return (
    <div className="credit-usage" aria-live="off">
      {state.kind !== "ready" && state.kind !== "loading" && <p role="status">{view.message}</p>}
      <section id="credit-history" className="credit-card" aria-labelledby="credit-history-title">
        <h3 id="credit-history-title">Lịch sử sử dụng</h3>
        {summary ? (
          summary.sessions.length > 0 ? (
            <>
              <table className="live-credit-sessions">
                <thead>
                  <tr>
                    <th scope="col">Phiên</th>
                    <th scope="col">Thời điểm đối soát</th>
                    <th scope="col">Phút live đã dùng</th>
                    <th scope="col">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((session) => (
                    <tr key={session.business_session_id + ":" + session.generation}>
                      <td>{session.business_session_id.slice(0, 8) || "—"}</td>
                      <td>{when(session.settled_through)}</td>
                      <td>{formatCredit(session.billed_ms)} phút</td>
                      <td>
                        <span
                          className={`live-credit-status ${session.finalized ? "is-final" : "is-pending"}`}
                        >
                          {session.finalized ? "Đã chốt" : "Tạm tính"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {paged.pager}
            </>
          ) : (
            <p>Chưa có sử dụng được ghi nhận.</p>
          )
        ) : (
          <p>Lịch sử sẽ hiện khi tải được dữ liệu sử dụng.</p>
        )}
      </section>
      {grantHistory}
      {adjustment && (
        <section className="credit-card" aria-labelledby="credit-adjustment-title">
          <h3 id="credit-adjustment-title">Điều chỉnh số dư gần nhất</h3>
          <p>
            {adjustment.direction === "debit"
              ? "Trừ"
              : ["credit", "grant"].includes(adjustment.direction)
                ? "Cộng"
                : "Điều chỉnh"}{" "}
            {formatCredit(adjustment.amount_ms)} phút · {when(adjustment.created_at)}
          </p>
        </section>
      )}
      {summary && (
        <details>
          <summary>Chi tiết</summary>
          <p>
            Đang giữ cho phiên: {formatCredit(summary.outstanding_lease_ms)} phút. Chưa phải đã
            dùng.
          </p>
          <p>
            Đã cấp: {formatCredit(summary.granted_ms)} phút · Đã dùng:{" "}
            {formatCredit(summary.used_ms)} phút
          </p>
          <p>
            Số hiển thị được rút gọn xuống một chữ số thập phân. Số dư có thể thay đổi sau đối soát.
          </p>
          {paged.rows.map((session) => (
            <p key={session.business_session_id + ":" + session.generation}>
              Phiên {session.business_session_id.slice(0, 8)} · Thời gian tính phí:{" "}
              {formatLiveCreditTime(session.billed_ms)}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
