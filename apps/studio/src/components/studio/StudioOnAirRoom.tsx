import { streamStatusLabel } from "../../labels";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bot,
  ChevronDown,
  CircleStop,
  Eye,
  MessageCircle,
  Mic2,
  MonitorUp,
  Pause,
  Play,
  Radio,
  Send,
  Settings2,
  ShieldCheck,
  Users,
  Video,
} from "lucide-react";
import { platformLabel } from "../../labels";
import { eventTitle, realtimeEventToChat } from "../../studio/eventPresentation";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetRole,
  StudioLiveKitMedia,
  CommentRelayGrant,
  CreatedCommentRelayGrant,
  LiveKitEgress,
  ModerationQueueItem,
  PlatformIntegrationStatus,
  RealtimeConnectionState,
  RealtimeEvent,
  SessionAssetAttachment,
  SessionCommentReadiness,
  StreamSession,
} from "../../types";
import type { StudioLayoutPatch } from "../../studio/stageEditor";
import { DIRECT_INPUT_DISABLED_NOTICE } from "../../features/studio-actions/directInput";
import { ActionButton, StatusPill } from "../common";
import { StudioSessionStage, isCampaignDemoSession } from "./StudioSessionStage";
import { StudioLiveComposition } from "./StudioLiveComposition";
import { StudioCommentRelayPanel } from "./StudioCommentRelayPanel";
import { StudioCommentReadiness } from "./StudioCommentReadiness";
import { CommentFollowBadge, LiveFollowStrip } from "./LiveFollow";
import { OrderTrackingBlock } from "../OrderTrackingBlock";
import { SessionOrderSettings } from "./SessionOrderSettings";

export function StudioOnAirRoom({
  stream,
  hostName,
  media,
  mediaLibrary,
  sessionAssets,
  isLiveAvatarActive,
  canOperate,
  canEraseClosers,
  busyAction,
  events,
  realtimeState,
  realtimeDetail,
  viewerCount,
  peakViewerCount,
  moderationItems,
  integrations,
  egress,
  commentRelayGrants,
  commentReadiness,
  commentRelayIngestURL,
  runtimeActive,
  onNarrate,
  onSay,
  directInputDisabled,
  executionControls,
  onInterrupt,
  onTransition,
  onOpenModeration,
  onOpenPlatforms,
  onOpenPreview,
  onStopRuntime,
  onStartOpening,
  onStopEgress,
  onStartRecording,
  onCopyOBSBrowserSource,
  onCreateCommentRelay,
  onRevokeCommentRelay,
  onSaveLayout,
  onUploadMedia,
  onAttachMedia,
  onUpdateMedia,
  onDetachMedia,
}: {
  stream: StreamSession;
  hostName: string;
  media: StudioLiveKitMedia;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  isLiveAvatarActive: boolean;
  canOperate: boolean;
  canEraseClosers?: boolean;
  busyAction: string | null;
  events: RealtimeEvent[];
  realtimeState: RealtimeConnectionState;
  realtimeDetail: string;
  viewerCount: number;
  peakViewerCount: number;
  moderationItems: ModerationQueueItem[];
  integrations: PlatformIntegrationStatus[];
  egress: LiveKitEgress[];
  commentRelayGrants: CommentRelayGrant[];
  commentReadiness: SessionCommentReadiness | null;
  commentRelayIngestURL: string;
  runtimeActive: boolean;
  onNarrate: (text: string) => void;
  onSay: (text: string) => void;
  // P0-FB-015: P0 sessions accept no direct text; the API answers 409 DIRECT_INPUT_DISABLED.
  directInputDisabled: boolean;
  executionControls?: ReactNode;
  onInterrupt: () => void;
  onTransition: (action: string, reason: string) => void;
  onOpenModeration: () => void;
  onOpenPlatforms: () => void;
  onOpenPreview: () => void;
  onStopRuntime: () => void;
  // Facebook P0 only: sends the owner's start command if the opening did not begin by itself.
  onStartOpening?: () => void;
  onStopEgress: (id: string) => void;
  onStartRecording: () => void;
  onCopyOBSBrowserSource: () => void;
  onCreateCommentRelay: (
    label: string,
    expiresInMinutes: number,
  ) => Promise<CreatedCommentRelayGrant | null>;
  onRevokeCommentRelay: (grantID: string) => Promise<boolean>;
  // Live edits of the broadcast composition (placement, pictures, background, music).
  onSaveLayout: (input: { studioLayout: StudioLayoutPatch }) => Promise<boolean>;
  onUploadMedia: (file: File) => Promise<Artifact | null>;
  onAttachMedia: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdateMedia: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetachMedia: (attachmentID: string) => Promise<boolean>;
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [line, setLine] = useState("");
  const [confirmStop, setConfirmStop] = useState(false);
  const chat = useMemo(
    () =>
      events
        .map(realtimeEventToChat)
        .filter((item) => item !== null)
        .slice(0, 60),
    [events],
  );
  const pendingModeration = moderationItems.filter(
    (item) => item.status === "pending" || item.status === "in_review",
  );
  const connectedPlatforms = integrations.filter((item) => item.state === "connected");
  const activeEgress = egress.filter(
    (item) => !["EGRESS_COMPLETE", "EGRESS_FAILED", "EGRESS_ABORTED"].includes(item.status),
  );
  const recordingEgress = activeEgress.find((item) => Boolean(item.recording_artifact_id));
  const activeBroadcastEgress = activeEgress.filter(
    (item) => (item.stream_results || []).length > 0,
  );
  const realtimeTone =
    realtimeState === "connected" ? "good" : realtimeState === "error" ? "danger" : "warn";

  useEffect(() => {
    if (!confirmStop) return;
    const timer = window.setTimeout(() => setConfirmStop(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmStop]);

  function submitLine() {
    const text = line.trim();
    if (text.length < 2) return;
    onSay(text);
    setLine("");
    setComposerOpen(false);
  }

  function stopStream() {
    if (!confirmStop) {
      setConfirmStop(true);
      return;
    }
    setConfirmStop(false);
    onTransition("stop", "Kết thúc phiên từ Studio sau xác nhận hai bước");
  }

  return (
    <section className="studio-onair" aria-labelledby="studio-onair-title">
      <header className="studio-onair-header">
        <div className="studio-onair-title">
          <span className="studio-live-dot" />
          <div>
            <span>{streamStatusLabel(stream.status)}</span>
            <h1 id="studio-onair-title">{stream.title}</h1>
          </div>
        </div>
        <div className="studio-onair-stats" aria-label="Trạng thái phiên">
          <span>
            <Eye size={16} />
            <strong>{formatCompact(viewerCount)}</strong>
            <small>Đang xem</small>
          </span>
          <span>
            <Users size={16} />
            <strong>{formatCompact(peakViewerCount)}</strong>
            <small>Cao nhất</small>
          </span>
          <span>
            <MessageCircle size={16} />
            <strong>{chat.length}</strong>
            <small>Bình luận</small>
          </span>
          <StatusPill
            label={realtimeState === "connected" ? "Đang nhận dữ liệu" : "Đang kết nối lại"}
            tone={realtimeTone}
          />
        </div>
      </header>

      <div className="studio-onair-platforms">
        {connectedPlatforms.map((item) => (
          <span key={item.platform.id}>
            <i />
            {item.platform.name}
          </span>
        ))}
        {connectedPlatforms.length === 0 && (
          <button type="button" onClick={onOpenPlatforms}>
            <Radio size={15} /> Kiểm tra kênh phát
          </button>
        )}
      </div>

      <StudioCommentReadiness
        readiness={commentReadiness}
        runtimeActive={runtimeActive}
        realtimeState={realtimeState}
        onOpenPlatforms={onOpenPlatforms}
        compact
      />

      <LiveFollowStrip tenantID={stream.tenant_id} sessionID={stream.id} />
      <OrderTrackingBlock
        tenantID={stream.tenant_id}
        sessionID={stream.id}
        poll
        canErase={canEraseClosers}
      />
      <SessionOrderSettings tenantID={stream.tenant_id} sessionID={stream.id} compact />

      <div className="studio-onair-layout">
        <div className="studio-onair-stage studio-stage-minimal">
          {isCampaignDemoSession(stream, sessionAssets) ? (
            <StudioSessionStage
              stream={stream}
              hostName={hostName}
              media={media}
              sessionAssets={sessionAssets}
              isBroadcasting={activeBroadcastEgress.length > 0}
              isLiveAvatarActive={isLiveAvatarActive}
              canOperate={canOperate}
              onNarrate={onNarrate}
              onInterrupt={onInterrupt}
            />
          ) : (
            <StudioLiveComposition
              stream={stream}
              hostName={hostName}
              media={media}
              mediaLibrary={mediaLibrary}
              sessionAssets={sessionAssets}
              canOperate={canOperate}
              busy={Boolean(busyAction)}
              onSave={onSaveLayout}
              onUpload={onUploadMedia}
              onAttach={onAttachMedia}
              onUpdate={onUpdateMedia}
              onDetach={onDetachMedia}
            />
          )}
        </div>

        <details className="studio-onair-comments" open>
          <summary>
            <span>
              <MessageCircle size={18} /> Bình luận
            </span>
            <span>
              {pendingModeration.length > 0
                ? `${pendingModeration.length} cần xem`
                : "Bộ lọc đang bật"}
              <ChevronDown size={16} />
            </span>
          </summary>
          {chat.length > 0 ? (
            <div
              className="studio-live-chat"
              role="log"
              aria-live="polite"
              aria-relevant="additions text"
            >
              {chat.map((item) => (
                <article key={item.id} className={`is-${item.kind}`}>
                  <header>
                    <strong>{item.author}</strong>
                    <span>
                      {item.platform
                        ? platformLabel(item.platform)
                        : item.kind === "ai"
                          ? "Người dẫn AI"
                          : "LIVENTO"}
                    </span>
                    <time>{formatTime(item.occurred_at)}</time>
                  </header>
                  <p>{item.text}</p>
                  {item.kind === "viewer" && <CommentFollowBadge commentKey={item.comment_key} />}
                </article>
              ))}
            </div>
          ) : (
            <div className="studio-chat-empty">
              <MessageCircle size={24} />
              <strong>Chưa có bình luận</strong>
              <p>{realtimeDetail || "Bình luận sẽ xuất hiện khi kênh phát gửi dữ liệu về."}</p>
            </div>
          )}
          <button type="button" className="studio-moderation-shortcut" onClick={onOpenModeration}>
            <ShieldCheck size={16} />{" "}
            {pendingModeration.length > 0
              ? `Xem ${pendingModeration.length} nội dung cần duyệt`
              : "Không có nội dung cần duyệt"}
          </button>
        </details>
      </div>

      {directInputDisabled && stream.status === "live" && (
        <p id="studio-say-disabled" role="status" className="studio-live-composer-note">
          {DIRECT_INPUT_DISABLED_NOTICE}
        </p>
      )}

      {composerOpen && !directInputDisabled && (
        <div className="studio-live-composer">
          <label htmlFor="studio-say-now">Nội dung người dẫn AI cần nói ngay</label>
          <div>
            <input
              id="studio-say-now"
              autoFocus
              value={line}
              onChange={(event) => setLine(event.target.value)}
              maxLength={500}
              placeholder="Nhập một câu ngắn, đúng thông tin đã duyệt"
              onKeyDown={(event) => event.key === "Enter" && submitLine()}
            />
            <button
              type="button"
              onClick={submitLine}
              disabled={line.trim().length < 2 || Boolean(busyAction)}
            >
              <Send size={17} /> Gửi
            </button>
          </div>
        </div>
      )}

      {directInputDisabled && executionControls}
      <div className="studio-broadcast-dock" aria-label="Điều khiển phiên trực tiếp">
        {!directInputDisabled && (
          <button
            type="button"
            className="studio-dock-button"
            onClick={() =>
              onTransition(
                stream.status === "paused" ? "resume" : "pause",
                stream.status === "paused"
                  ? "Tiếp tục phiên live từ Studio"
                  : "Tạm dừng phiên live từ Studio",
              )
            }
            disabled={
              !canOperate || Boolean(busyAction) || !["live", "paused"].includes(stream.status)
            }
          >
            {stream.status === "paused" ? <Play size={20} /> : <Pause size={20} />}
            {stream.status === "paused" ? "Tiếp tục" : "Tạm dừng"}
          </button>
        )}
        <button
          type="button"
          className="studio-dock-button primary"
          onClick={() => setComposerOpen((value) => !value)}
          disabled={!canOperate || stream.status !== "live" || directInputDisabled}
          aria-describedby={directInputDisabled ? "studio-say-disabled" : undefined}
          title={directInputDisabled ? DIRECT_INPUT_DISABLED_NOTICE : undefined}
        >
          <Mic2 size={21} /> Nói ngay
        </button>
        <button
          type="button"
          className={`studio-dock-button${recordingEgress ? " is-recording" : ""}`}
          onClick={() =>
            recordingEgress ? onStopEgress(recordingEgress.egress_id) : onStartRecording()
          }
          disabled={!canOperate || Boolean(busyAction) || stream.status !== "live"}
        >
          <Video size={20} /> {recordingEgress ? "Dừng ghi" : "Ghi hình"}
        </button>
        <button
          type="button"
          className={`studio-dock-button danger${confirmStop ? " is-confirming" : ""}`}
          onClick={stopStream}
          disabled={
            !canOperate ||
            Boolean(busyAction) ||
            !["live", "paused", "ready", "preparing"].includes(stream.status)
          }
        >
          <CircleStop size={20} /> {confirmStop ? "Xác nhận kết thúc" : "Kết thúc"}
        </button>
      </div>

      <details className="studio-live-advanced">
        <summary>
          <Settings2 size={16} /> Điều khiển nâng cao
        </summary>
        <div>
          <ActionButton
            icon={Mic2}
            label="Ngắt lời người dẫn"
            busy={busyAction === "ai-runtime-interrupt"}
            onClick={onInterrupt}
            disabled={!canOperate}
            variant="secondary"
            compact
          />
          <ActionButton
            icon={Eye}
            label="Mở tín hiệu riêng"
            busy={busyAction === "ai-runtime-preview"}
            onClick={onOpenPreview}
            disabled={Boolean(busyAction)}
            variant="secondary"
            compact
          />
          {onStartOpening && (
            <ActionButton
              icon={Bot}
              label="Bắt đầu nói"
              busy={busyAction === "ai-runtime-start-opening"}
              onClick={onStartOpening}
              disabled={!canOperate || Boolean(busyAction)}
              variant="secondary"
              compact
            />
          )}
          <ActionButton
            icon={Bot}
            label="Dừng người dẫn AI"
            busy={busyAction === "ai-runtime-stop"}
            onClick={() => {
              // While live this ends the whole session, so it asks first, like "Kết thúc".
              if (
                window.confirm(
                  "Dừng người dẫn AI sẽ kết thúc phiên đang phát theo quy trình đóng phiên. Bạn chắc chắn muốn dừng?",
                )
              )
                onStopRuntime();
            }}
            disabled={!canOperate}
            variant="danger"
            compact
          />
          <button type="button" className="studio-secondary-button" onClick={onOpenPlatforms}>
            <Radio size={16} /> Quản lý kênh
          </button>
          <button
            type="button"
            className="studio-secondary-button"
            onClick={onCopyOBSBrowserSource}
            disabled={
              !canOperate ||
              busyAction === "obs-browser-source" ||
              !["preparing", "ready", "live", "paused"].includes(stream.status)
            }
          >
            <MonitorUp size={16} /> Sao chép nguồn OBS
          </button>
          <StudioCommentRelayPanel
            sessionID={stream.id}
            grants={commentRelayGrants}
            ingestURL={commentRelayIngestURL}
            canOperate={canOperate}
            busyAction={busyAction}
            onCreate={onCreateCommentRelay}
            onRevoke={onRevokeCommentRelay}
          />
        </div>
        {activeEgress.length > 0 && (
          <div className="studio-egress-compact">
            {activeEgress.map((item) => (
              <span key={item.egress_id}>
                <Video size={15} />
                {item.room_name || "Đầu ra đang phát"}
                <button type="button" onClick={() => onStopEgress(item.egress_id)}>
                  Dừng
                </button>
              </span>
            ))}
          </div>
        )}
        {events.length > 0 && (
          <p className="studio-last-event">
            Mới nhất: {eventTitle(events[0])} · {formatTime(events[0].occurred_at)}
          </p>
        )}
      </details>
    </section>
  );
}

function formatCompact(value: number) {
  return new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 }).format(
    value || 0,
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}
