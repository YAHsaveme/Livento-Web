import { connectedPlatformCount } from "./platform/connectionSummary";
import { TikTokContentPanel } from "../features/tiktok/TikTokContentPanel";
import { FacebookConnectionDetails } from "../features/facebook/FacebookConnectionDetails";
import { withoutRemovedFacebookConnections } from "../features/facebook/connectionStatus";
import {
  BadgeCheck,
  Database,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Router,
  Send,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { platformLabel } from "../labels";
import type {
  Platform,
  PlatformIntegrationStatus,
  PlatformOAuthConnection,
  PlatformRouteResponse,
} from "../types";
import { ActionButton, EmptyState, Panel } from "./common";
import {
  PlatformIntegrationCatalog,
  platformIntegrationStateLabel,
} from "./platform/PlatformIntegrationCatalog";

export function PlatformPanel({
  tenantID,
  canOperate,
  connectionsLoading,
  connectionsError,
  onReloadConnections,
  platform,
  integrations,
  comment,
  result,
  busyAction,
  onPlatform,
  onComment,
  onRoute,
  onReadiness,
  onConnectPlatform,
  connections,
  onRefreshConnection,
  onDisconnectConnection,
}: {
  tenantID: string;
  canOperate: boolean;
  connectionsLoading: boolean;
  connectionsError: string;
  onReloadConnections: () => void;
  platform: Platform;
  integrations: PlatformIntegrationStatus[];
  comment: string;
  result: PlatformRouteResponse | null;
  busyAction: string | null;
  onPlatform: (platform: Platform) => void;
  onComment: (value: string) => void;
  onRoute: () => void;
  onReadiness: () => void;
  onConnectPlatform: (platform: Platform) => void;
  connections: PlatformOAuthConnection[];
  onRefreshConnection: (connectionID: string) => void;
  onDisconnectConnection: (connectionID: string) => void;
}) {
  // Only Facebook is offered to customers for now; the other channels are announced as "coming later".
  const offered = integrations.filter((item) => item.platform.id === "facebook");
  const selected = offered.find((item) => item.platform.id === platform) || offered[0];
  const options = offered.map((item) => item.platform.id);

  return (
    <div className="platform-layout">
      <section className="platform-catalog-section" aria-labelledby="platform-catalog-title">
        <div className="platform-section-heading">
          <div>
            <span>Kênh bán hàng</span>
            <h2 id="platform-catalog-title">Các nền tảng livestream</h2>
          </div>
          <p>{connectedPlatformCount(offered)} nền tảng đã kết nối</p>
        </div>
        <PlatformIntegrationCatalog items={offered} selected={platform} onSelect={onPlatform} />
      </section>

      <div className="two-column">
        {import.meta.env.DEV && canOperate && (
          <Panel title="Kiểm tra bình luận mẫu" icon={Router}>
            <div className="form-grid">
              <label>
                Nền tảng
                <select
                  value={platform}
                  onChange={(event) => onPlatform(event.target.value as Platform)}
                >
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {platformLabel(option)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Bình luận người xem
                <input value={comment} onChange={(event) => onComment(event.target.value)} />
              </label>
            </div>
            <div className="button-row">
              <ActionButton
                icon={Send}
                label="Gửi bình luận thử"
                busy={busyAction === "platform-route"}
                onClick={onRoute}
              />
              <ActionButton
                icon={BadgeCheck}
                label="Kiểm tra kết nối"
                busy={busyAction === "platform-readiness"}
                onClick={onReadiness}
                variant="secondary"
              />
            </div>
          </Panel>
        )}

        <Panel
          title={`Mức sẵn sàng ${selected?.platform.name || platformLabel(platform)}`}
          icon={BadgeCheck}
        >
          {selected ? (
            <div className="platform-readiness">
              <div className="platform-readiness-kpis">
                <div>
                  <small>Trạng thái</small>
                  <strong>{platformIntegrationStateLabel(selected.state)}</strong>
                </div>
                <div>
                  <small>Kết nối hoạt động</small>
                  <strong>{selected.active_connection_count}</strong>
                </div>
                <div>
                  <small>Nhận cập nhật tự động</small>
                  <strong>{selected.webhook_configured ? "Đã cấu hình" : "Chưa cấu hình"}</strong>
                </div>
              </div>
              {canOperate && selected.oauth_adapter_available && (
                <div className="button-row">
                  <ActionButton
                    icon={KeyRound}
                    label={
                      selected.active_connection_count > 0
                        ? "Kết nối thêm tài khoản"
                        : `Kết nối ${selected.platform.name}`
                    }
                    busy={busyAction === `platform-connect-${selected.platform.id}`}
                    onClick={() => onConnectPlatform(selected.platform.id)}
                    disabled={!selected.configured}
                  />
                  <span className="policy-copy">
                    LIVENTO chỉ xin những quyền cần thiết để vận hành kênh bạn chọn.
                  </span>
                </div>
              )}
              {selected.platform.documentation_url && !selected.oauth_adapter_available && (
                <a
                  className="inline-link"
                  href={selected.platform.documentation_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Xem điều kiện của nền tảng <ExternalLink size={15} />
                </a>
              )}
              {selected.required_actions?.[0] && (
                <p className="policy-copy">{selected.required_actions[0]}</p>
              )}
              {selected.missing_configuration && selected.missing_configuration.length > 0 && (
                <p className="platform-missing-config">
                  Cần bổ sung thông tin kết nối. Đội LIVENTO có thể hỗ trợ bạn.
                </p>
              )}
              {connectionsLoading && <p role="status">Đang tải tài khoản đã kết nối…</p>}
              {connectionsError && (
                <div role="alert">
                  <p>{connectionsError}</p>
                  <ActionButton
                    icon={RefreshCw}
                    label="Tải lại tài khoản"
                    onClick={onReloadConnections}
                    variant="secondary"
                  />
                </div>
              )}
              {withoutRemovedFacebookConnections(connections).length > 0 && (
                <div
                  className="platform-account-list"
                  aria-label={`Tài khoản ${selected.platform.name} đã kết nối`}
                >
                  {withoutRemovedFacebookConnections(connections).map((connection) => (
                    <div className="platform-account-row" key={connection.id}>
                      <span>
                        <strong>{connection.account_name || selected.platform.name}</strong>
                        {connection.platform === "facebook" ? (
                          <FacebookConnectionDetails connection={connection} />
                        ) : (
                          <small>
                            {connection.status === "active" ? "Đang hoạt động" : "Cần kết nối lại"}
                          </small>
                        )}
                      </span>
                      {canOperate && (
                        <span className="platform-account-actions">
                          {connection.platform === "facebook" && (
                            <ActionButton
                              icon={KeyRound}
                              label="Kết nối lại Facebook"
                              busy={busyAction === "platform-connect-facebook"}
                              onClick={() => onConnectPlatform("facebook")}
                              disabled={!selected.configured || !selected.oauth_adapter_available}
                              variant="secondary"
                            />
                          )}
                          {connection.platform === "tiktok_shop" &&
                          connection.status !== "active" ? (
                            <ActionButton
                              icon={KeyRound}
                              label="Kết nối lại"
                              busy={busyAction === "platform-connect-tiktok_shop"}
                              onClick={() => onConnectPlatform("tiktok_shop")}
                              disabled={!selected.configured}
                              variant="secondary"
                            />
                          ) : (
                            connection.platform !== "facebook" && (
                              <ActionButton
                                icon={RefreshCw}
                                label="Làm mới"
                                busy={busyAction === `platform-refresh-${connection.id}`}
                                onClick={() => onRefreshConnection(connection.id)}
                                variant="secondary"
                              />
                            )
                          )}
                          <ActionButton
                            icon={Unlink}
                            label="Ngắt kết nối"
                            busy={busyAction === `platform-disconnect-${connection.id}`}
                            onClick={() => onDisconnectConnection(connection.id)}
                            variant="secondary"
                          />
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={BadgeCheck}
              title="Chưa có nền tảng"
              text="Vui lòng tải lại hoặc liên hệ đội LIVENTO để được hỗ trợ."
            />
          )}
        </Panel>

        {import.meta.env.DEV && canOperate && (
          <Panel title="Kết quả kiểm tra" icon={Database}>
            {result ? (
              <div className="platform-readiness-kpis">
                <div>
                  <small>Kết quả</small>
                  <strong>
                    {result.status === "accepted"
                      ? "Đã tiếp nhận"
                      : result.status === "duplicate"
                        ? "Đã nhận trước đó"
                        : "Chưa xử lý"}
                  </strong>
                </div>
                <div>
                  <small>Bình luận đã nhận</small>
                  <strong>{result.count}</strong>
                </div>
                <div>
                  <small>Đã chuyển tới người dẫn AI</small>
                  <strong>{result.routed}</strong>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Router}
                title="Chưa có kết quả"
                text="Gửi một bình luận mẫu để kiểm tra trước khi bắt đầu phiên live."
              />
            )}
          </Panel>
        )}

        <Panel title="Bảo vệ tài khoản và dữ liệu" icon={ShieldCheck}>
          <p className="policy-copy">
            Thông tin đăng nhập và mã phát trực tiếp luôn được bảo vệ. Người dẫn AI chỉ nhận nội
            dung cần thiết để tư vấn và không nhìn thấy thông tin nhạy cảm.
          </p>
          <p className="policy-copy">
            Những nền tảng cần phê duyệt sẽ chỉ được bật sau khi tài khoản của không gian làm việc
            đáp ứng đầy đủ yêu cầu.
          </p>
        </Panel>
      </div>
      {platform === "tiktok" && !connectionsLoading && !connectionsError && (
        <TikTokContentPanel
          key={tenantID}
          tenantID={tenantID}
          connections={connections}
          canOperate={canOperate}
        />
      )}
    </div>
  );
}
