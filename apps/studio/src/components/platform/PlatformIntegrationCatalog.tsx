import { platformLiveReady } from "./connectionSummary";
import { CheckCircle2, CircleAlert, KeyRound, RadioTower, Settings2 } from "lucide-react";
import type { Platform, PlatformIntegrationState, PlatformIntegrationStatus } from "../../types";

const stateLabels: Record<PlatformIntegrationState, string> = {
  connected: "Đã kết nối",
  ready_to_connect: "Sẵn sàng kết nối",
  missing_credentials: "Cần đội LIVENTO thiết lập",
  requires_partner_approval: "Cần nền tảng phê duyệt",
  manual_setup: "Cần cấu hình thủ công",
  implementation_pending: "Đang chuẩn bị kết nối",
};

const capabilityLabels: Record<string, string> = {
  create_live: "Tạo phiên live",
  rtmp_publish: "Phát trực tiếp",
  live_chat_read: "Đọc chat",
  live_chat_write: "Trả lời chat",
  webhooks: "Cập nhật tự động",
  viewer_metrics: "Số người xem",
  commerce: "Sản phẩm và đơn hàng",
  content_publishing: "Đăng nội dung",
};

function StateIcon({ state }: { state: PlatformIntegrationState }) {
  if (state === "connected") return <CheckCircle2 size={17} />;
  if (state === "missing_credentials") return <KeyRound size={17} />;
  if (state === "ready_to_connect") return <RadioTower size={17} />;
  if (state === "manual_setup") return <Settings2 size={17} />;
  return <CircleAlert size={17} />;
}

export function PlatformIntegrationCatalog({
  items,
  selected,
  onSelect,
}: {
  items: PlatformIntegrationStatus[];
  selected: Platform;
  onSelect: (platform: Platform) => void;
}) {
  return (
    <div className="platform-catalog-grid">
      {items
        .filter(
          (item) =>
            item.active_connection_count > 0 || (item.configured && item.oauth_adapter_available),
        )
        .map((item) => {
          const capabilities = Object.entries(item.platform.capabilities)
            .filter(([key, enabled]) => enabled && key !== "oauth")
            .map(([key]) => capabilityLabels[key] || key)
            .slice(0, 3);
          return (
            <button
              type="button"
              className={`platform-catalog-item ${selected === item.platform.id ? "active" : ""}`}
              key={item.platform.id}
              aria-pressed={selected === item.platform.id}
              onClick={() => onSelect(item.platform.id)}
            >
              <span className={`platform-state-icon ${item.state}`}>
                <StateIcon state={item.state} />
              </span>
              <span className="platform-catalog-copy">
                <strong>
                  {item.platform.name} · {item.active_connection_count} tài khoản đã kết nối
                </strong>
                <small>
                  Phát live:{" "}
                  {item.platform.id !== "facebook"
                    ? "Chưa hỗ trợ"
                    : platformLiveReady(item)
                      ? "Sẵn sàng"
                      : "Cần hoàn tất cấu hình"}
                </small>
                <span>{capabilities.join(", ") || "Kết nối LIVENTO"}</span>
              </span>
              <span className="platform-connection-count">{item.active_connection_count}</span>
            </button>
          );
        })}
      <details>
        <summary>Kênh khác</summary>
        {items
          .filter(
            (item) =>
              !(
                item.active_connection_count > 0 ||
                (item.configured && item.oauth_adapter_available)
              ),
          )
          .map((item) => (
            <button
              type="button"
              className="platform-catalog-item"
              key={item.platform.id}
              aria-pressed={selected === item.platform.id}
              onClick={() => onSelect(item.platform.id)}
            >
              <span className="platform-catalog-copy">
                <strong>
                  {item.platform.name} · {item.active_connection_count} tài khoản đã kết nối
                </strong>
                <small>
                  Phát live:{" "}
                  {item.platform.id === "facebook" ? "Cần hoàn tất cấu hình" : "Chưa hỗ trợ"}
                </small>
              </span>
            </button>
          ))}
      </details>
    </div>
  );
}

export function platformIntegrationStateLabel(state: PlatformIntegrationState) {
  return stateLabels[state];
}
