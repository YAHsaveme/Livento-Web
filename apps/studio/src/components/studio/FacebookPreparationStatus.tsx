import { useEffect, useState } from "react";
import { api } from "../../api";
import type { StreamSession } from "../../types";
import {
  facebookDevelopmentLabel,
  guidedErrorMessage,
  loadFacebookPreparationSnapshot,
  readinessMessage,
  type FacebookPreparationSnapshot,
} from "../../features/studio-actions/guidedSession";

export function FacebookPreparationStatus({
  stream,
  onContinue,
  onLaunch,
  onEnd,
  canOperate = true,
  busyAction = null,
  pageName,
  beforeConnect = false,
}: {
  pageName?: string;
  // Script-first: the Live does not exist yet; it is created when the avatar connects.
  beforeConnect?: boolean;
  stream: StreamSession;
  onContinue?: () => void;
  onLaunch?: () => Promise<boolean>;
  onEnd?: () => void;
  canOperate?: boolean;
  busyAction?: string | null;
}) {
  const [confirmLive, setConfirmLive] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [snapshot, setSnapshot] = useState<FacebookPreparationSnapshot | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let canceled = false;
    setSnapshot(null);
    setError("");
    if (beforeConnect) return;
    void loadFacebookPreparationSnapshot(api, stream)
      .then((result) => {
        if (!canceled) setSnapshot(result);
      })
      .catch((cause) => {
        if (!canceled) setError(guidedErrorMessage(cause));
      });
    return () => {
      canceled = true;
    };
  }, [
    stream.tenant_id,
    stream.id,
    stream.status,
    stream.platform_connection_id,
    refresh,
    beforeConnect,
  ]);
  useEffect(() => {
    if (!confirmEnd) return;
    const timer = window.setTimeout(() => setConfirmEnd(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmEnd]);
  useEffect(() => {
    if (!confirmLive) return;
    const timer = window.setTimeout(() => setConfirmLive(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmLive]);
  // Only the server's own verdict unlocks go-live (ready session and verified media). The status
  // held in the page can lag behind the server, so it is not consulted here; the launch itself
  // re-reads the session and refuses anything the server does not call ready.
  const canGoLive = Boolean(
    onLaunch && snapshot?.readiness.dependency_ready && snapshot.readiness.media_ready,
  );
  // A session that is still being prepared holds media resources, so the owner can always end it.
  const canEnd = Boolean(onEnd) && ["preparing", "ready"].includes(stream.status);
  function endPreparation() {
    if (!onEnd) return;
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    setConfirmEnd(false);
    onEnd();
  }
  async function continueLaunch() {
    if (!onLaunch) return;
    if (!confirmLive) {
      setConfirmLive(true);
      return;
    }
    setConfirmLive(false);
    setLaunching(true);
    await onLaunch();
    setLaunching(false);
  }
  if (beforeConnect)
    return (
      <section className="studio-step-surface" aria-labelledby="facebook-preparation-title">
        <h1 id="facebook-preparation-title">Kênh phát: Facebook</h1>
        <p>Page: {pageName || stream.platform_account_id}</p>
        <p role="status">Live sẽ được tạo khi kết nối avatar, ở bước sau.</p>
        <button
          type="button"
          className="studio-primary-button"
          onClick={onContinue}
          disabled={!canOperate || !stream.platform_connection_id || !onContinue}
        >
          Tiếp tục
        </button>
      </section>
    );
  return (
    <section className="studio-step-surface" aria-labelledby="facebook-preparation-title">
      <h1 id="facebook-preparation-title">
        {snapshot?.readiness.dependency_ready
          ? "Phiên đã sẵn sàng — chưa phát tới người xem"
          : "Chuẩn bị phiên Facebook"}
      </h1>
      <p>Page: {pageName || stream.platform_account_id}</p>
      {snapshot && (
        <>
          {snapshot.binding && (
            <p>
              Live đã liên kết: {snapshot.binding.external_session_id || "Đang chờ"} ·{" "}
              {snapshot.binding.state}
            </p>
          )}
          {snapshot.bindingError && <p role="alert">{snapshot.bindingError}</p>}
          {snapshot.development === true && <p>{facebookDevelopmentLabel}</p>}
          {snapshot.development === null && (
            <p className="studio-step-muted">Chưa xác định được chế độ truy cập Meta.</p>
          )}
          <p role="status">{readinessMessage(snapshot.readiness)}</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p role="status">Đang kiểm tra trạng thái trên máy chủ…</p>}
      {onLaunch ? (
        <p>
          {canGoLive
            ? confirmLive
              ? "Nhấn thêm một lần để xác nhận phát trực tiếp lên Page."
              : "Hình ảnh đã tới Facebook. LIVENTO không tự phát nếu chưa có xác nhận của bạn."
            : "Chưa thể phát: máy chủ chưa xác nhận phiên sẵn sàng và hình ảnh đã tới Facebook. Bấm Kiểm tra lại."}
        </p>
      ) : (
        <p>
          Liên kết Live và nội dung đã duyệt chưa xác nhận có hình ảnh cho người xem. Chức năng phát
          hình Facebook chưa khả dụng.
        </p>
      )}
      <button
        type="button"
        className="studio-secondary-button"
        onClick={() => setRefresh((value) => value + 1)}
      >
        Kiểm tra lại
      </button>
      {onLaunch && (
        <button
          type="button"
          className={`studio-primary-button${confirmLive ? " is-confirming" : ""}`}
          onClick={() => void continueLaunch()}
          disabled={!canOperate || !canGoLive || launching || Boolean(busyAction)}
        >
          {launching || busyAction === "studio-go-live"
            ? "Đang đưa lên sóng..."
            : confirmLive
              ? "Xác nhận phát trực tiếp"
              : "Phát trực tiếp"}
        </button>
      )}
      {canEnd && (
        <button
          type="button"
          className="studio-secondary-button"
          onClick={endPreparation}
          disabled={!canOperate || launching || Boolean(busyAction)}
        >
          {confirmEnd ? "Xác nhận kết thúc phiên" : "Kết thúc phiên"}
        </button>
      )}
      {onContinue && (
        <button
          type="button"
          className="studio-primary-button"
          onClick={onContinue}
          disabled={!snapshot?.readiness.platform.live_bound}
        >
          Tiếp tục
        </button>
      )}
    </section>
  );
}
