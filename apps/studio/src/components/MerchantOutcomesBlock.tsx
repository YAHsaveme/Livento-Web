import { ActionButton, StatusPill } from "./common";
import { Play } from "lucide-react";
import { reconciliation, type OutcomesView } from "../features/merchant-outcomes/availability";
import { commandText, type CommandView } from "../features/merchant-outcomes/commandView";
import {
  cleanupLabel,
  failureLabel,
  outcomeLabel,
  reasonLabel,
  safeMachineCode,
} from "../features/merchant-outcomes/labels";
import { broadcastText } from "../features/merchant-outcomes/text";
import type { MerchantOutcomes } from "../features/merchant-outcomes/types";

const when = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString("vi-VN") : "—";
};

const stateText: Record<string, string> = {
  loading: "Đang tải kết quả phiên…",
  disabled: "Kết quả phiên chưa được bật cho không gian làm việc này.",
  forbidden: "Bạn không có quyền xem kết quả phiên.",
  unsupported: "Hệ thống chưa hỗ trợ đọc kết quả phiên.",
  not_recorded: "Chưa có bản ghi kết thúc cho phiên này (không có nghĩa là phiên đã kết thúc).",
  unavailable: "Chưa cập nhật được kết quả phiên.",
};

function Terminal({ data }: { data: MerchantOutcomes }) {
  if (data.terminal.availability === "not_recorded")
    return <p className="budget-caption">{stateText.not_recorded}</p>;
  if (data.terminal.availability !== "available")
    return (
      <p className="budget-caption">
        {data.terminal.availability === "unsupported"
          ? "Hệ thống chưa hỗ trợ bản ghi kết thúc."
          : "Chưa đọc được bản ghi kết thúc."}
      </p>
    );
  const t = data.terminal.data;
  const code = safeMachineCode(t.reason_code);
  const rec = reconciliation(data);
  const biz = data.business_status;
  return (
    <>
      <div className="inline-controls">
        <StatusPill
          label={outcomeLabel(t.business_outcome)}
          tone={t.business_outcome === "FAILED" ? "danger" : "info"}
        />
        <span>
          Lý do dừng: {reasonLabel(t.reason_code)}
          {code ? ` (mã ${code})` : ""}
        </span>
        {t.failure_class ? <span>Sự cố: {failureLabel(t.failure_class)}</span> : null}
      </div>
      <div className="inline-controls">
        <span>Dừng lúc: {when(t.terminal_at)}</span>
        <span>Ghi nhận: {when(t.recorded_at)}</span>
        <span>
          Dọn dẹp: {cleanupLabel(t.cleanup.status)} ({t.cleanup.attempts} lần)
        </span>
      </div>
      {t.cleanup.status === "failed" ? (
        <p className="budget-caption" role="alert">
          Dọn dẹp tài nguyên chưa thành công. Kết quả phiên không thay đổi; hãy liên hệ hỗ trợ.
        </p>
      ) : null}
      <div className="inline-controls">
        <span>
          Trạng thái phiên (kinh doanh):{" "}
          {biz.availability === "available" && biz.data.status !== "unknown"
            ? biz.data.status
            : "chưa đọc được"}
        </span>
        <span>
          {rec.kind === "syncing"
            ? "Đang đồng bộ trạng thái phiên"
            : rec.kind === "reconciled"
              ? `Đã đồng bộ lúc ${when(rec.at)}`
              : ""}
        </span>
      </div>
    </>
  );
}

export function MerchantOutcomesBlock({
  view,
  commands,
  onReload,
  onCheckCommand,
}: {
  view: OutcomesView;
  commands: CommandView[];
  onReload: () => void;
  onCheckCommand: (id: string, command: string) => void;
}) {
  const data = view.data;
  const exec = data?.execution.availability === "available" ? data.execution.data : null;
  const showState = view.status !== "available" && view.status !== "stale";
  return (
    <div data-testid="merchant-outcomes" className="merchant-outcomes">
      {showState ? (
        <p className="budget-caption" role="status">
          {stateText[view.status]}
        </p>
      ) : null}
      {view.status === "stale" || view.status === "unavailable" ? (
        <div className="inline-controls">
          <span role="status">
            Chưa cập nhật được
            {data
              ? ` · đang hiện dữ liệu cũ lúc ${when(data.terminal_observed_at ?? data.read_at)}`
              : ""}
          </span>
          <ActionButton
            icon={Play}
            label="Thử lại"
            variant="secondary"
            compact
            onClick={onReload}
          />
        </div>
      ) : null}
      {data ? (
        <>
          <div className="inline-controls">
            <span>
              {exec
                ? broadcastText(exec)
                : data.terminal.availability === "available"
                  ? "Phiên AI đã có bản ghi kết thúc."
                  : "Chưa đọc được trạng thái thực thi."}
            </span>
          </div>
          <Terminal data={data} />
          <p className="budget-caption">
            Người xem, đơn hàng, doanh thu: chưa có số liệu (không phải 0). Bình luận đã được đọc
            lên: chưa có dữ liệu.
          </p>
        </>
      ) : null}
      {commands.map((c) => (
        <div className="inline-controls" key={c.id} data-command-state={c.state}>
          <span>{commandText(c)}</span>
          {c.state === "unknown" ||
          c.state === "pending" ||
          c.state === "accepted" ||
          c.state === "unavailable" ? (
            <ActionButton
              icon={Play}
              label="Kiểm tra lại"
              variant="secondary"
              compact
              onClick={() => onCheckCommand(c.id, c.command)}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}
