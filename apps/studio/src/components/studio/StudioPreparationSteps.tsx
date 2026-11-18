import { useEffect, useState } from "react";
import {
  Cable,
  Check,
  CircleAlert,
  FileText,
  KeyRound,
  Mic2,
  MonitorPlay,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import { platformLabel, streamStatusLabel } from "../../labels";
import type {
  AIRuntimeCatalogPreparation,
  AIRuntimeHealth,
  BroadcastDestination,
  CreateBroadcastDestinationInput,
  Platform,
  PlatformIntegrationStatus,
  RealtimeConnectionState,
  SessionCommentReadiness,
  StreamSession,
} from "../../types";
import { ActionButton, StatusPill } from "../common";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import { StudioCommentReadiness } from "./StudioCommentReadiness";

const destinationPlatforms: Platform[] = [
  "tiktok",
  "youtube",
  "facebook",
  "instagram",
  "twitch",
  "shopee",
  "lazada",
  "custom",
];

const PHASE_LABELS = {
  opening: "Mở đầu",
  selling: "Giới thiệu sản phẩm",
  closing: "Kết thúc",
} as const;

export function StudioContentStep({
  runtimeHealth,
  runtimeActive,
  catalog,
  canOperate,
  busyAction,
  onStartRuntime,
  onPrepareCatalog,
  onRefresh,
  onContinue,
}: {
  runtimeHealth: AIRuntimeHealth | null;
  runtimeActive: boolean;
  catalog: AIRuntimeCatalogPreparation | null;
  canOperate: boolean;
  busyAction: string | null;
  onStartRuntime: () => void;
  onPrepareCatalog: () => void;
  onRefresh: () => void;
  onContinue: () => void;
}) {
  const phases = catalog?.plan?.phases || [];
  const productCount = catalog?.product_count || 0;
  const ready = runtimeActive && productCount > 0 && phases.length > 0;
  const runtimeAvailable = Boolean(runtimeHealth?.ok);
  const busy = Boolean(busyAction);

  return (
    <section
      className="studio-step-surface studio-content-step"
      aria-labelledby="studio-content-title"
    >
      <header className="studio-step-heading">
        <span>
          <FileText size={16} /> Nội dung bán hàng
        </span>
        <h1 id="studio-content-title">Chuẩn bị nội dung</h1>
        <p>LIVENTO tự lấy sản phẩm đã duyệt và dựng kịch bản. Bạn chỉ cần kiểm tra kết quả.</p>
      </header>

      <div className="studio-task-list" aria-label="Trạng thái chuẩn bị nội dung">
        <TaskStatus
          icon={Video}
          title="Hình ảnh người dẫn AI"
          detail={runtimeHealth?.render_backend ? "Đã sẵn sàng" : "Đang chờ dịch vụ hình ảnh"}
          ready={Boolean(runtimeHealth?.render_backend)}
        />
        <TaskStatus
          icon={Mic2}
          title="Giọng nói"
          detail={runtimeHealth?.tts_engine ? "Đã sẵn sàng" : "Đang chờ dịch vụ giọng nói"}
          ready={Boolean(runtimeHealth?.tts_engine)}
        />
        <TaskStatus
          icon={ShieldCheck}
          title="Sản phẩm và kịch bản"
          detail={
            ready
              ? `${productCount} sản phẩm, ${phases.length} phần nội dung`
              : "LIVENTO sẽ chỉ dùng dữ liệu đã được không gian làm việc duyệt"
          }
          ready={ready}
        />
      </div>

      {!runtimeAvailable && !runtimeActive && (
        <div className="studio-inline-alert" role="status">
          <CircleAlert size={20} />
          <div>
            <strong>Dịch vụ người dẫn AI chưa sẵn sàng</strong>
            <p>
              Hãy thử đồng bộ lại. Nếu trạng thái không đổi, quản trị viên cần kiểm tra kết nối
              backend.
            </p>
          </div>
          <button
            type="button"
            className="studio-secondary-button"
            onClick={onRefresh}
            disabled={busy}
          >
            <RefreshCw size={16} /> Thử lại
          </button>
        </div>
      )}

      {catalog?.plan && (
        <div className="studio-content-summary">
          <strong>Kịch bản đã sẵn sàng</strong>
          <p>
            {phases
              .slice(0, 3)
              .map((phase) => PHASE_LABELS[phase] || "Phần nội dung")
              .join(" · ")}
          </p>
        </div>
      )}

      <footer className="studio-step-footer">
        <p>
          {ready
            ? "Nội dung đã sẵn sàng cho bước chọn kênh phát."
            : "Các bước kỹ thuật được LIVENTO xử lý tự động."}
        </p>
        {!runtimeActive ? (
          <ActionButton
            icon={Sparkles}
            label="Khởi động người dẫn AI"
            busy={busyAction === "ai-runtime-start"}
            onClick={onStartRuntime}
            disabled={!canOperate || !runtimeAvailable || busy}
          />
        ) : !ready ? (
          <ActionButton
            icon={Sparkles}
            label="Tạo nội dung tự động"
            busy={busyAction === "merchant-preparation-create"}
            onClick={onPrepareCatalog}
            disabled={!canOperate || busy}
          />
        ) : (
          <button type="button" className="studio-primary-button" onClick={onContinue}>
            Tiếp tục
          </button>
        )}
      </footer>
    </section>
  );
}

export function StudioChannelStep({
  integrations,
  commentReadiness,
  runtimeActive,
  realtimeState,
  destinations,
  selectedDestinationIDs,
  canOperate,
  busyAction,
  onSelectedDestinationIDs,
  onConnectPlatform,
  onCreateDestination,
  onDeleteDestination,
  onContinue,
}: {
  integrations: PlatformIntegrationStatus[];
  commentReadiness: SessionCommentReadiness | null;
  runtimeActive: boolean;
  realtimeState: RealtimeConnectionState;
  destinations: BroadcastDestination[];
  selectedDestinationIDs: string[];
  canOperate: boolean;
  busyAction: string | null;
  onSelectedDestinationIDs: (ids: string[]) => void;
  onConnectPlatform: (platform: Platform) => void;
  onCreateDestination: (input: CreateBroadcastDestinationInput) => void;
  onDeleteDestination: (id: string) => void;
  onContinue: () => void;
}) {
  const connected = integrations.filter((item) => item.state === "connected");
  const selectedDestinations = destinations.filter((item) =>
    selectedDestinationIDs.includes(item.id),
  );
  const ready = selectedDestinations.length > 0;
  const connectableCommentPlatform =
    integrations.find(
      (item) =>
        item.state === "ready_to_connect" &&
        (!commentReadiness || item.platform.id === commentReadiness.platform),
    ) || integrations.find((item) => item.state === "ready_to_connect");

  function toggleDestination(id: string) {
    onSelectedDestinationIDs(
      selectedDestinationIDs.includes(id)
        ? selectedDestinationIDs.filter((item) => item !== id)
        : [...selectedDestinationIDs, id],
    );
  }

  return (
    <section
      className="studio-step-surface studio-channel-step"
      aria-labelledby="studio-channel-title"
    >
      <header className="studio-step-heading">
        <span>
          <Cable size={16} /> Nơi khách hàng xem
        </span>
        <h1 id="studio-channel-title">Chọn kênh phát</h1>
        <p>Kết nối một lần, sau đó chỉ cần chọn kênh cho mỗi phiên.</p>
      </header>

      <div className="studio-platform-grid">
        {integrations.map((integration) => {
          const isConnected = integration.state === "connected";
          const canConnect = integration.state === "ready_to_connect";
          return (
            <article
              className={`studio-platform-row${isConnected ? " is-connected" : ""}`}
              key={integration.platform.id}
            >
              <span className="studio-platform-mark" aria-hidden="true">
                {integration.platform.name.slice(0, 1)}
              </span>
              <div>
                <strong>{integration.platform.name}</strong>
                <small>{platformStateText(integration)}</small>
              </div>
              {isConnected ? (
                <span className="studio-connected-label">
                  <Check size={15} /> Đã kết nối
                </span>
              ) : canConnect ? (
                <button
                  type="button"
                  className="studio-secondary-button"
                  onClick={() => onConnectPlatform(integration.platform.id)}
                  disabled={!canOperate || Boolean(busyAction)}
                >
                  Kết nối
                </button>
              ) : (
                <StatusPill label="Chưa sẵn sàng" tone="warn" />
              )}
            </article>
          );
        })}
      </div>

      <StudioCommentReadiness
        readiness={commentReadiness}
        runtimeActive={runtimeActive}
        avatarLater={SCRIPT_FIRST_FLOW}
        realtimeState={realtimeState}
        onOpenPlatforms={
          connectableCommentPlatform
            ? () => onConnectPlatform(connectableCommentPlatform.platform.id)
            : undefined
        }
      />

      {destinations.length > 0 && (
        <div className="studio-destination-list">
          <h2>Điểm phát đã lưu</h2>
          {destinations.map((destination) => (
            <label
              key={destination.id}
              className={selectedDestinationIDs.includes(destination.id) ? "is-selected" : ""}
            >
              <input
                type="checkbox"
                checked={selectedDestinationIDs.includes(destination.id)}
                onChange={() => toggleDestination(destination.id)}
                disabled={!canOperate || destination.status !== "active"}
              />
              <span>
                <strong>{destination.name}</strong>
                <small>{platformLabel(destination.platform)} · Thông tin phát đã được bảo vệ</small>
              </span>
              <button
                type="button"
                className="studio-icon-button"
                aria-label={`Vô hiệu hóa ${destination.name}`}
                onClick={(event) => {
                  event.preventDefault();
                  onDeleteDestination(destination.id);
                }}
                disabled={!canOperate || busyAction === `destination-delete-${destination.id}`}
              >
                <Trash2 size={15} />
              </button>
            </label>
          ))}
        </div>
      )}

      <CustomDestinationForm
        canOperate={canOperate}
        busy={busyAction === "destination-create"}
        onCreate={onCreateDestination}
      />

      <footer className="studio-step-footer">
        <p>
          {ready
            ? `${selectedDestinations.length} điểm phát đã sẵn sàng.`
            : connected.length > 0
              ? "Tài khoản đã kết nối. Hãy chọn hoặc thêm một điểm phát."
              : "Hãy kết nối và chọn ít nhất một điểm phát."}
        </p>
        <button
          type="button"
          className="studio-primary-button"
          onClick={onContinue}
          disabled={!canOperate || !ready || Boolean(busyAction)}
        >
          Tiếp tục
        </button>
      </footer>
    </section>
  );
}

export function StudioLaunchStep({
  stream,
  hostCount,
  channelCount,
  canOperate,
  runtimeActive,
  catalogReady,
  busyAction,
  onLaunch,
}: {
  stream: StreamSession;
  hostCount: number;
  channelCount: number;
  canOperate: boolean;
  runtimeActive: boolean;
  catalogReady: boolean;
  busyAction: string | null;
  onLaunch: () => Promise<boolean>;
}) {
  const [confirmLive, setConfirmLive] = useState(false);
  const [launching, setLaunching] = useState(false);
  const ready = runtimeActive && catalogReady && channelCount > 0;

  useEffect(() => {
    if (!confirmLive) return;
    const timer = window.setTimeout(() => setConfirmLive(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmLive]);

  async function continueLaunch() {
    if (!confirmLive) {
      setConfirmLive(true);
      return;
    }
    setConfirmLive(false);
    setLaunching(true);
    await onLaunch();
    setLaunching(false);
  }

  return (
    <section
      className="studio-step-surface studio-launch-step"
      aria-labelledby="studio-launch-title"
    >
      <header className="studio-step-heading">
        <span>
          <Radio size={16} /> Xác nhận cuối
        </span>
        <h1 id="studio-launch-title">Sẵn sàng lên sóng</h1>
        <p>Mọi phần đã được gom vào một bản kiểm tra ngắn. Bạn vẫn là người quyết định lúc phát.</p>
      </header>

      <div className="studio-launch-summary">
        <TaskStatus
          icon={Sparkles}
          title="Người dẫn AI"
          detail={
            hostCount > 1
              ? `${hostCount} người dẫn trong đội hình; người dẫn chính đang điều khiển phiên`
              : "Người dẫn chính đang điều khiển phiên"
          }
          ready={hostCount > 0 && runtimeActive}
        />
        <TaskStatus
          icon={FileText}
          title="Nội dung"
          detail="Sản phẩm và kịch bản đã chuẩn bị"
          ready={catalogReady}
        />
        <TaskStatus
          icon={Cable}
          title="Kênh phát"
          detail={`${channelCount} kênh sẵn sàng nhận tín hiệu`}
          ready={channelCount > 0}
        />
      </div>

      <div className="studio-launch-status">
        <span>Trạng thái phiên</span>
        <strong>{streamStatusLabel(stream.status)}</strong>
        <small>
          {ready
            ? "LIVENTO sẽ tự xử lý các trạng thái kỹ thuật sau khi bạn xác nhận."
            : launchHint(stream.status)}
        </small>
      </div>

      <footer className="studio-step-footer">
        <p>
          {confirmLive
            ? "Nhấn thêm một lần để xác nhận phát trực tiếp."
            : "LIVENTO không tự phát nếu chưa có xác nhận của bạn."}
        </p>
        <button
          type="button"
          className={`studio-primary-button${confirmLive ? " is-confirming" : ""}`}
          onClick={continueLaunch}
          disabled={!canOperate || !ready || launching || Boolean(busyAction)}
        >
          {launching || busyAction === "studio-go-live"
            ? "Đang đưa lên sóng..."
            : confirmLive
              ? "Xác nhận phát trực tiếp"
              : "Phát trực tiếp"}
        </button>
      </footer>
    </section>
  );
}

function TaskStatus({
  icon: Icon,
  title,
  detail,
  ready,
}: {
  icon: typeof Video;
  title: string;
  detail: string;
  ready: boolean;
}) {
  return (
    <div className={`studio-task-row${ready ? " is-ready" : ""}`}>
      <span>
        <Icon size={20} />
      </span>
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      <span className="studio-task-state">{ready ? <Check size={17} /> : <span />}</span>
    </div>
  );
}

function CustomDestinationForm({
  canOperate,
  busy,
  onCreate,
}: {
  canOperate: boolean;
  busy: boolean;
  onCreate: (input: CreateBroadcastDestinationInput) => void;
}) {
  const [platform, setPlatform] = useState<Platform>("tiktok");
  const [name, setName] = useState("");
  const [url, setURL] = useState("");
  const [key, setKey] = useState("");
  const valid = Boolean(name.trim() && url.trim() && key.trim());

  function submit() {
    if (!valid) return;
    onCreate({ platform, name: name.trim(), stream_url: url.trim(), stream_key: key.trim() });
    setName("");
    setURL("");
    setKey("");
  }

  return (
    <details className="studio-custom-destination">
      <summary>
        <Plus size={16} /> Dùng đường dẫn phát riêng
      </summary>
      <div className="studio-destination-form">
        <label>
          <span>Nền tảng</span>
          <select
            value={platform}
            onChange={(event) => setPlatform(event.target.value as Platform)}
          >
            {destinationPlatforms.map((item) => (
              <option key={item} value={item}>
                {platformLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Tên kênh</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            placeholder="Kênh bán hàng chính"
          />
        </label>
        <label>
          <span>Địa chỉ phát</span>
          <input
            value={url}
            onChange={(event) => setURL(event.target.value)}
            placeholder="Địa chỉ do nền tảng cung cấp"
            autoComplete="off"
          />
        </label>
        <label>
          <span>Mã phát trực tiếp</span>
          <input
            value={key}
            onChange={(event) => setKey(event.target.value)}
            type="password"
            placeholder="Chỉ nhập một lần"
            autoComplete="new-password"
          />
        </label>
        <ActionButton
          icon={KeyRound}
          label="Lưu an toàn"
          busy={busy}
          onClick={submit}
          disabled={!canOperate || !valid || busy}
        />
      </div>
    </details>
  );
}

function platformStateText(item: PlatformIntegrationStatus) {
  if (item.state === "connected") return `${item.active_connection_count} tài khoản đang hoạt động`;
  if (item.state === "ready_to_connect") return "Sẵn sàng kết nối";
  if (item.state === "requires_partner_approval") return "Đang chờ nền tảng phê duyệt";
  if (item.state === "manual_setup") return "Cần thiết lập thêm";
  if (item.state === "implementation_pending") return "LIVENTO đang hoàn thiện kết nối";
  return "Chưa có thông tin kết nối";
}

function launchHint(status: StreamSession["status"]) {
  if (status === "draft" || status === "scheduled") return "Phiên cần chuyển sang bước chuẩn bị.";
  if (status === "preparing") return "Xác nhận các thành phần đã sẵn sàng.";
  if (status === "ready") return "Chờ xác nhận phát trực tiếp hai bước.";
  if (status === "paused") return "Phiên đang tạm dừng.";
  return "Phiên đang được hệ thống xử lý.";
}
