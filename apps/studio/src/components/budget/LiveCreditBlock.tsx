import { Timer } from "lucide-react";
import { formatLiveCreditTime, formatSignedLiveCreditTime } from "../../api/liveCredits";
import type { LiveCreditState } from "../../types";
import { Panel } from "../common";

const directionLabels: Record<string, string> = {
  credit: "Cộng thêm",
  grant: "Cộng thêm",
  debit: "Trừ bớt",
};

function when(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString("vi-VN") : "—";
}

// P0-FB-018 S7: read-only. Exact time only: no credit number, price or money (H1).
export function LiveCreditBlock({ state }: { state: LiveCreditState }) {
  if (state.kind === "loading") return null;
  if (state.kind === "off") {
    return (
      <Panel title="Thời gian Live Credit" icon={Timer}>
        <p className="budget-caption" role="status">
          Thời gian Live Credit chưa bật cho không gian làm việc này.
        </p>
      </Panel>
    );
  }
  if (state.kind === "forbidden") {
    return (
      <Panel title="Thời gian Live Credit" icon={Timer}>
        <p className="budget-caption" role="status">
          Bạn không có quyền xem thời gian Live Credit của không gian làm việc này.
        </p>
      </Panel>
    );
  }
  if (state.kind === "unavailable") {
    return (
      <Panel title="Thời gian Live Credit" icon={Timer}>
        <p className="budget-caption" role="status">
          Chưa đọc được thời gian Live Credit lúc này. Dữ liệu sẽ hiện lại khi bạn mở lại mục này.
        </p>
      </Panel>
    );
  }
  const { summary } = state;
  const adjustment = summary.last_adjustment;
  const sessions = summary.sessions.slice(0, 5);
  const overdrawn = summary.balance_ms !== null && summary.balance_ms < 0;
  return (
    <Panel title="Thời gian Live Credit" icon={Timer}>
      <div className="budget-kpis">
        <Kpi
          label={overdrawn ? "Còn lại (đang âm)" : "Còn lại"}
          value={formatSignedLiveCreditTime(summary.balance_ms)}
        />
        <Kpi label="Đã dùng" value={formatLiveCreditTime(summary.used_ms)} />
        <Kpi label="Đã cấp" value={formatLiveCreditTime(summary.granted_ms)} />
        <Kpi
          label="Đang giữ cho phiên live"
          value={formatLiveCreditTime(summary.outstanding_lease_ms)}
        />
      </div>
      <p className="budget-caption">Hiển thị theo giờ:phút:giây, chính xác đến từng mili giây.</p>
      <div className="budget-period">
        <span>Điều chỉnh gần nhất</span>
        {adjustment ? (
          <strong style={{ overflowWrap: "anywhere" }}>
            {directionLabels[adjustment.direction] ?? "Điều chỉnh"}{" "}
            {formatLiveCreditTime(adjustment.amount_ms)} · {when(adjustment.created_at)}
            {adjustment.reason_code ? ` · mã ${adjustment.reason_code}` : ""}
          </strong>
        ) : (
          <strong>Chưa có</strong>
        )}
      </div>
      {sessions.length > 0 && (
        <div>
          <table
            className="live-credit-sessions"
            style={{ width: "100%", tableLayout: "fixed", overflowWrap: "anywhere" }}
          >
            <caption className="budget-caption">Thời gian đã tính theo phiên live</caption>
            <thead>
              <tr>
                <th scope="col">Phiên</th>
                <th scope="col">Đã tính</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={`${s.business_session_id}:${s.generation}`}>
                  <td>{s.business_session_id.slice(0, 8) || "—"}</td>
                  <td>{formatLiveCreditTime(s.billed_ms)}</td>
                  <td>
                    {s.stop_reason === "entitlement_exhausted"
                      ? "Đã dừng: hết thời gian Live Credit"
                      : s.stop_reason
                        ? `Đã dừng (${s.stop_reason})`
                        : s.finalized
                          ? "Đã chốt"
                          : "Đang tính"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="budget-kpi">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
