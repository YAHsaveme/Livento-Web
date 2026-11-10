import { useEffect, useRef, useState } from "react";
import {
  forceEndLiveSession,
  liveSessionStatusLabel,
  opsErrorMessage,
  readLiveSessions,
  type LiveSession,
} from "../opsApi";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { useAdminQuery } from "../useAdminQuery";
import { FaultCard, OptionalDataCard } from "../../../studio/StudioFaults";

const defaultReason = "Phiên bị treo, quản trị viên kết thúc";
const minutesSince = (iso: string, now = Date.now()) =>
  Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
const sinceLabel = (iso: string) => {
  const m = minutesSince(iso);
  return m < 60
    ? `${m} phút trước`
    : m < 2880
      ? `${Math.round(m / 60)} giờ trước`
      : `${Math.round(m / 1440)} ngày trước`;
};

// Sessions that have not finished, across all workspaces. A merchant normally ends their own live; this is for the ones
// that hang (no media, no one watching) and block the workspace. Ending goes through the same emergency stop a merchant has.
export function LiveSessionsView({ token, mock }: { token: string; mock: boolean }) {
  const [reload, setReload] = useState(0);
  const [target, setTarget] = useState<LiveSession | null>(null);
  const [reason, setReason] = useState(defaultReason);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const state = useAdminQuery({
    token,
    key: `live-sessions|${mock}|${reload}`,
    enabled: !mock,
    load: (signal) => readLiveSessions(token, signal),
  });
  const refresh = () => setReload((n) => n + 1);
  const rows = state.kind === "ready" ? state.data : [];

  const end = async () => {
    if (!target || busy) return;
    controller.current?.abort();
    controller.current = new AbortController();
    setBusy(true);
    setMessage("");
    try {
      await forceEndLiveSession(token, target, reason.trim(), controller.current.signal);
      setMessage(
        `Đã gửi lệnh kết thúc phiên “${target.title || target.id.slice(0, 8)}”. Hệ thống sẽ dọn nốt phần còn lại.`,
      );
      setTarget(null);
      setReason(defaultReason);
      refresh();
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        setMessage(opsErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="admin-live-sessions-title">
      <h2 id="admin-live-sessions-title">Phiên live chưa kết thúc</h2>
      <p>
        Danh sách phiên đang chuẩn bị, đang live, tạm dừng hoặc đang kết thúc ở mọi không gian làm
        việc. Phiên nằm ở đây rất lâu mà khách không còn phát nữa là phiên treo: bấm “Kết thúc
        phiên” để dừng và dọn.
      </p>
      {mock ? <p role="note">Bản xem trước: không có dữ liệu thật.</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {mock ? null : state.kind === "idle" || state.kind === "loading" ? (
        <AdminState kind="loading" />
      ) : state.kind === "forbidden" ? (
        <FaultCard title="Không có quyền" body="Bạn không có quyền xem phiên live." />
      ) : state.kind === "disabled" ? (
        <FaultCard title="Chưa bật" body="Chức năng này chưa được bật trên máy chủ." />
      ) : state.kind === "unavailable" ? (
        <OptionalDataCard label="danh sách phiên live" onRetry={refresh} />
      ) : (
        <>
          <button type="button" className="platform-admin__ghost" onClick={refresh}>
            Tải lại danh sách
          </button>
          {rows.length === 0 ? (
            <p role="status">Không có phiên nào đang mở. Hệ thống sạch.</p>
          ) : (
            <DataTable
              caption="Phiên live chưa kết thúc"
              label="Bảng phiên live"
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: "title",
                  label: "Phiên",
                  render: (row) => (
                    <span className="platform-admin__wrap-text">
                      <strong>{row.title || "(chưa đặt tên)"}</strong>
                      <br />
                      <small>
                        {row.id.slice(0, 8)} · không gian làm việc {row.tenant_id.slice(0, 8)}
                      </small>
                    </span>
                  ),
                },
                {
                  key: "status",
                  label: "Trạng thái",
                  render: (row) => liveSessionStatusLabel[row.status],
                },
                {
                  key: "since",
                  label: "Cập nhật lần cuối",
                  render: (row) => sinceLabel(row.updated_at),
                },
                {
                  key: "action",
                  label: "Thao tác",
                  render: (row) => (
                    <button
                      type="button"
                      className="platform-admin__ghost"
                      aria-label={`Kết thúc phiên ${row.title || row.id.slice(0, 8)}`}
                      onClick={() => {
                        setTarget(row);
                        setReason(defaultReason);
                        setMessage("");
                      }}
                    >
                      Kết thúc phiên
                    </button>
                  ),
                },
              ]}
            />
          )}
        </>
      )}
      {target ? (
        <div
          role="alertdialog"
          aria-labelledby="live-end-title"
          className="platform-admin__confirm"
        >
          <h3 id="live-end-title">Kết thúc phiên này?</h3>
          <p>
            “{target.title || target.id.slice(0, 8)}” đang ở trạng thái{" "}
            <strong>{liveSessionStatusLabel[target.status]}</strong>, cập nhật{" "}
            {sinceLabel(target.updated_at)}.
            {target.status === "live" || target.status === "paused"
              ? " Chỉ kết thúc được nếu phiên đã treo; phiên đang chạy thật sẽ bị từ chối."
              : ""}{" "}
            Việc này không hoàn tác được.
          </p>
          <label>
            Lý do (ghi vào nhật ký)
            <input
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="platform-admin__primary"
            disabled={busy || reason.trim().length < 3}
            onClick={() => void end()}
          >
            {busy ? "Đang gửi…" : "Xác nhận kết thúc"}
          </button>
          <button
            type="button"
            className="platform-admin__ghost"
            disabled={busy}
            onClick={() => setTarget(null)}
          >
            Không, giữ lại
          </button>
        </div>
      ) : null}
    </section>
  );
}
