import { useEffect, useState } from "react";
import { api } from "../../api";
import {
  facebookConnectionStatus,
  isRemovedFacebookConnection,
} from "../../features/facebook/connectionStatus";
import type { GuidedSessionIdentity, PlatformOAuthConnection } from "../../types";
import {
  eligibleGuidedConnections,
  facebookDevelopmentLabel,
  guidedErrorMessage,
  guidedIdentity,
} from "../../features/studio-actions/guidedSession";

export function GuidedPlatformIdentity({
  tenantID,
  disabled,
  onChange,
  onOpenPlatforms,
}: {
  tenantID: string;
  disabled: boolean;
  onChange: (identity: GuidedSessionIdentity | null) => void;
  onOpenPlatforms: () => void;
}) {
  const [connections, setConnections] = useState<PlatformOAuthConnection[]>([]);
  const [selectedID, setSelectedID] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let canceled = false;
    setLoading(true);
    setError("");
    setSelectedID("");
    onChange(null);
    void Promise.allSettled([
      api.listPlatformConnections(tenantID, "facebook"),
      api.listPlatformConnections(tenantID, "tiktok"),
    ])
      .then((results) => {
        if (canceled) return;
        setConnections(
          results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
        );
        const failure = results.find((result) => result.status === "rejected");
        if (failure?.status === "rejected") setError(guidedErrorMessage(failure.reason));
      })
      .catch((cause) => {
        if (!canceled) setError(guidedErrorMessage(cause));
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [tenantID, onChange]);
  const eligible = eligibleGuidedConnections(connections, tenantID);
  const selected = eligible.find((connection) => connection.id === selectedID);
  return (
    <section className="studio-step-surface" aria-labelledby="guided-platform-title">
      <h2 id="guided-platform-title">Chọn Page hoặc tài khoản cho phiên</h2>
      <label>
        <span>Kênh đã xác minh</span>
        <select
          aria-label="Page hoặc tài khoản"
          value={selectedID}
          disabled={disabled || loading}
          onChange={(event) => {
            setSelectedID(event.target.value);
            const connection = eligible.find((item) => item.id === event.target.value);
            onChange(connection ? guidedIdentity(connection) : null);
          }}
        >
          <option value="">{loading ? "Đang tải kết nối…" : "Chọn một kênh đã kết nối"}</option>
          {eligible.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.platform === "facebook" ? "Facebook" : "TikTok"} ·{" "}
              {connection.account_name} · {connection.external_account_id}
            </option>
          ))}
          {connections
            .filter(
              (connection) =>
                connection.tenant_id === tenantID &&
                connection.platform === "facebook" &&
                !isRemovedFacebookConnection(connection) &&
                !eligible.some((item) => item.id === connection.id),
            )
            .map((connection) => (
              <option key={connection.id} disabled value={connection.id}>
                Facebook · {connection.account_name} ·{" "}
                {connection.status !== "active" ||
                (connection.token_expires_at &&
                  !(Date.parse(connection.token_expires_at) > Date.now()))
                  ? "Kết nối đã hết hiệu lực; hãy kết nối lại"
                  : facebookConnectionStatus(connection).message}
              </option>
            ))}
        </select>
      </label>
      {selected?.facebook_comment_access?.mode === "DEVELOPMENT_TEST" && (
        <p role="status">{facebookDevelopmentLabel}</p>
      )}
      {error && <p role="alert">{error}</p>}
      {!loading && eligible.length === 0 && (
        <p>
          Chưa có kết nối còn hiệu lực và đủ quyền. Hãy kết nối hoặc cấp lại quyền trước khi tạo
          phiên.
        </p>
      )}
      <button type="button" className="studio-secondary-button" onClick={onOpenPlatforms}>
        Quản lý kết nối
      </button>
    </section>
  );
}
