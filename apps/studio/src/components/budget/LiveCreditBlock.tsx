import { CreditExpiry } from "../CreditExpiry";
import { Coins } from "lucide-react";
import type { ReactNode } from "react";
import { creditConversionText, formatCredit } from "@livento/web-contract";
import { formatLiveCreditTime } from "../../api/liveCredits";
import type { LiveCreditState } from "../../types";
import { Panel } from "../common";
import { creditPresentation } from "../creditState";
function when(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString("vi-VN") : "Đang cập nhật";
}
export function LiveCreditBlock({
  state,
  workspaceName = "workspace này",
  onReload,
  grantHistory,
}: {
  state: LiveCreditState;
  workspaceName?: string;
  merchantOutcomes?: boolean;
  onReload?: () => void;
  grantHistory?: ReactNode;
}) {
  const view = creditPresentation(state);
  const summary = state.kind === "ready" ? state.summary : null;
  const adjustment = summary?.last_adjustment;
  return (
    <div className="credit-usage" aria-live="off">
      <Panel title="Số dư credit" icon={Coins}>
        {view.tone === "loading" ? (
          <p role="status">Đang tải số dư credit…</p>
        ) : (
          <>
            <div className="credit-balance">
              {view.amount}
              {view.amount !== "—" && " phút"}
            </div>
            {view.message !== "Số dư" && <p role="status">{view.message}</p>}
          </>
        )}
        {view.tone === "error" && (
          <button type="button" onClick={onReload}>
            Thử lại
          </button>
        )}
        {summary && <CreditExpiry summary={summary} />}
        <p>{creditConversionText}</p>
        <p>Dùng chung trong {workspaceName}</p>
        <div className="button-row">
          <a className="site-button site-button-primary" href="#nap-them-credit">
            Nạp thêm
          </a>
          <button type="button" onClick={onReload}>
            Cập nhật số dư
          </button>
        </div>
      </Panel>
      <section id="credit-history" aria-labelledby="credit-history-title">
        <h3 id="credit-history-title">Lịch sử sử dụng</h3>
        {summary ? (
          summary.sessions.length > 0 ? (
            <table className="live-credit-sessions">
              <thead>
                <tr>
                  <th scope="col">Phiên</th>
                  <th scope="col">Thời điểm đối soát</th>
                  <th scope="col">Credit đã dùng</th>
                  <th scope="col">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {summary.sessions.map((session) => (
                  <tr key={session.business_session_id + ":" + session.generation}>
                    <td>{session.business_session_id.slice(0, 8) || "—"}</td>
                    <td>{when(session.settled_through)}</td>
                    <td>{formatCredit(session.billed_ms)} credit</td>
                    <td>{session.finalized ? "Đã chốt" : "Tạm tính"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>Chưa có sử dụng được ghi nhận.</p>
          )
        ) : (
          <p>Lịch sử sẽ hiện khi tải được dữ liệu credit.</p>
        )}
      </section>
      {grantHistory}
      {adjustment && (
        <section aria-labelledby="credit-adjustment-title">
          <h3 id="credit-adjustment-title">Điều chỉnh credit gần nhất</h3>
          <p>
            {adjustment.direction === "debit"
              ? "Trừ"
              : ["credit", "grant"].includes(adjustment.direction)
                ? "Cộng"
                : "Điều chỉnh"}{" "}
            {formatCredit(adjustment.amount_ms)} credit · {when(adjustment.created_at)}
          </p>
        </section>
      )}
      {summary && (
        <details>
          <summary>Chi tiết</summary>
          <p>
            Đang giữ cho phiên: {formatCredit(summary.outstanding_lease_ms)} credit. Chưa phải đã
            dùng.
          </p>
          <p>
            Đã cấp: {formatCredit(summary.granted_ms)} credit · Đã dùng:{" "}
            {formatCredit(summary.used_ms)} credit
          </p>
          <p>
            Số hiển thị được rút gọn xuống một chữ số thập phân. Số dư có thể thay đổi sau đối soát.
          </p>
          {summary.sessions.map((session) => (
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
