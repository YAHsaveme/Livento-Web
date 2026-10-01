import { useEffect, useState } from "react";
import { api } from "../../api";
import type { FacebookLiveBinding, StreamReadiness, StreamSession } from "../../types";
import {
  facebookDevelopmentLabel,
  guidedErrorMessage,
  readinessMessage,
} from "../../features/studio-actions/guidedSession";

export function FacebookPreparationStatus({
  stream,
  onContinue,
}: {
  stream: StreamSession;
  onContinue?: () => void;
}) {
  const [snapshot, setSnapshot] = useState<{
    binding: FacebookLiveBinding;
    readiness: StreamReadiness;
    development: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let canceled = false;
    setSnapshot(null);
    setError("");
    void Promise.all([
      api.getFacebookLiveBinding(stream.tenant_id, stream.id),
      api.getStreamReadiness(stream.tenant_id, stream.id),
      api.listPlatformConnections(stream.tenant_id, "facebook"),
    ])
      .then(([binding, readiness, connections]) => {
        if (!canceled)
          setSnapshot({
            binding,
            readiness,
            development:
              connections.find((connection) => connection.id === stream.platform_connection_id)
                ?.facebook_comment_access?.mode === "DEVELOPMENT_TEST",
          });
      })
      .catch((cause) => {
        if (!canceled) setError(guidedErrorMessage(cause));
      });
    return () => {
      canceled = true;
    };
  }, [stream.tenant_id, stream.id, stream.status, stream.platform_connection_id, refresh]);
  return (
    <section className="studio-step-surface" aria-labelledby="facebook-preparation-title">
      <h1 id="facebook-preparation-title">
        {snapshot?.readiness.dependency_ready
          ? "Phiên đã sẵn sàng — chưa phát tới người xem"
          : "Chuẩn bị phiên Facebook"}
      </h1>
      <p>Page: {stream.platform_account_id}</p>
      {snapshot && (
        <>
          <p>
            Live đã liên kết: {snapshot.binding.external_session_id || "Đang chờ"} ·{" "}
            {snapshot.binding.state}
          </p>
          {snapshot.development && <p>{facebookDevelopmentLabel}</p>}
          <p role="status">{readinessMessage(snapshot.readiness)}</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p role="status">Đang kiểm tra trạng thái trên máy chủ…</p>}
      <p>
        Liên kết Live và nội dung đã duyệt chưa xác nhận có hình ảnh cho người xem. Chức năng phát
        hình Facebook chưa khả dụng.
      </p>
      <button
        type="button"
        className="studio-secondary-button"
        onClick={() => setRefresh((value) => value + 1)}
      >
        Kiểm tra lại
      </button>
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
