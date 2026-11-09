import { creditConversionText, formatCredit } from "@livento/web-contract";
import type { LiveCreditState, StreamSession } from "../types";
export function CreditSessionSummary({
  state,
  stream,
}: {
  state: LiveCreditState;
  stream: StreamSession;
}) {
  const session =
    state.kind === "ready"
      ? state.summary.sessions.find((item) => item.business_session_id === stream.id)
      : null;
  const live = ["live", "paused", "ending"].includes(stream.status);
  return (
    <div className="credit-session-summary" aria-live="off">
      {live ? (
        session &&
        session.billed_ms !== null && (
          <p>
            Phút live của phiên này: {formatCredit(session.billed_ms)} ·{" "}
            {session.finalized ? "Đã chốt" : "Tạm tính"}
          </p>
        )
      ) : (
        <>
          <p>
            Số dư:{" "}
            {state.kind === "ready"
              ? formatCredit(state.summary.balance_ms) + " phút"
              : state.kind === "loading"
                ? "Đang tải…"
                : "Chưa tải được số dư"}
          </p>
          <small>{creditConversionText}</small>
        </>
      )}
      {live &&
        state.kind === "ready" &&
        state.summary.balance_ms !== null &&
        state.summary.balance_ms <= 60000 && (
          <p role="status">
            {state.summary.balance_ms <= 0 ? "Đã hết phút live" : "Phút live sắp hết"} ·{" "}
            <a href="?module=usage#nap-them-credit">Nạp thêm</a>
          </p>
        )}
    </div>
  );
}
