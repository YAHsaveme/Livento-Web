import { Bot, Cable, CircleAlert, CircleCheck, MessageCircle, RadioTower } from "lucide-react";
import { platformLabel } from "../../labels";
import type { RealtimeConnectionState, SessionCommentReadiness } from "../../types";

export function StudioCommentReadiness({
  readiness,
  runtimeActive,
  realtimeState,
  onOpenPlatforms,
  compact = false,
  avatarLater = false,
}: {
  // Script-first: the avatar is connected in a later step.
  avatarLater?: boolean;
  readiness: SessionCommentReadiness | null;
  runtimeActive: boolean;
  realtimeState: RealtimeConnectionState;
  onOpenPlatforms?: () => void;
  compact?: boolean;
}) {
  const sourceReady = readiness?.state === "ready";
  const deliveryReady = sourceReady && readiness.realtime_comments_entitled;
  const studioReady = deliveryReady && runtimeActive && realtimeState === "connected";
  const tone = studioReady ? "is-ready" : sourceReady ? "is-partial" : "is-action";

  return (
    <section
      className={`studio-comment-readiness ${tone}${compact ? " is-compact" : ""}`}
      aria-label="Mức sẵn sàng của luồng bình luận"
    >
      <header>
        <span className="studio-comment-readiness-icon">
          <RadioTower size={18} />
        </span>
        <div>
          <strong>Luồng tương tác</strong>
          <small>
            {readiness
              ? `${platformLabel(readiness.platform)} · ${readinessSummary(readiness, studioReady)}`
              : "Đang kiểm tra đúng phiên livestream"}
          </small>
        </div>
        {!sourceReady && onOpenPlatforms && (
          <button type="button" onClick={onOpenPlatforms}>
            Thiết lập
          </button>
        )}
      </header>

      <div className="studio-comment-readiness-steps">
        <ReadinessStep
          icon={Cable}
          label="Tài khoản"
          ready={Boolean(readiness?.account_connected)}
          detail={readiness?.account_connected ? "Đã kết nối" : "Chưa kết nối"}
        />
        <ReadinessStep
          icon={RadioTower}
          label="Đúng phiên"
          ready={Boolean(readiness?.session_linked || readiness?.source_mode === "companion")}
          detail={sessionLinkDetail(readiness)}
        />
        <ReadinessStep
          icon={MessageCircle}
          label="Bình luận"
          ready={sourceReady}
          detail={commentSourceDetail(readiness)}
        />
        <ReadinessStep
          icon={Bot}
          label="Người dẫn AI"
          ready={studioReady}
          detail={aiDeliveryDetail(readiness, runtimeActive, realtimeState, avatarLater)}
        />
      </div>

      {readiness && readiness.pending_delivery_count > 0 && (
        <p className="studio-comment-readiness-warning">
          <CircleAlert size={15} /> {readiness.pending_delivery_count} bình luận đang chờ chuyển
          tiếp; LIVENTO sẽ tự thử lại.
        </p>
      )}
    </section>
  );
}

function ReadinessStep({
  icon: Icon,
  label,
  detail,
  ready,
}: {
  icon: typeof Cable;
  label: string;
  detail: string;
  ready: boolean;
}) {
  return (
    <div className={ready ? "is-ready" : ""}>
      <span>
        <Icon size={16} />
      </span>
      <p>
        <strong>{label}</strong>
        <small>{detail}</small>
      </p>
      {ready ? <CircleCheck size={17} /> : <CircleAlert size={17} />}
    </div>
  );
}

function readinessSummary(readiness: SessionCommentReadiness, studioReady: boolean) {
  if (studioReady) return "Người dẫn AI đã sẵn sàng nhận bình luận";
  if (readiness.state === "ready") return "Nguồn bình luận đã sẵn sàng";
  if (readiness.state === "provisioning") return "LIVENTO đang ghép phiên tự động";
  if (readiness.state === "degraded") return "Kết nối đang tự phục hồi";
  if (readiness.state === "action_required") return "Cần kết nối lại tài khoản";
  return "Cần thiết lập nguồn bình luận";
}

function sessionLinkDetail(readiness: SessionCommentReadiness | null) {
  if (!readiness) return "Đang kiểm tra";
  if (readiness.session_linked) return "Đã ghép tự động";
  if (readiness.source_mode === "companion")
    return `${readiness.active_companion_count} cầu nối đang mở`;
  return "Chưa ghép";
}

function commentSourceDetail(readiness: SessionCommentReadiness | null) {
  if (!readiness) return "Đang kiểm tra";
  if (readiness.last_comment_at) return `Nhận gần nhất ${formatTime(readiness.last_comment_at)}`;
  if (readiness.state === "ready")
    return readiness.source_mode === "companion" ? "Cầu nối sẵn sàng" : "API sẵn sàng";
  if (readiness.state === "provisioning") return "Đang khởi tạo";
  if (readiness.state === "degraded") return "Đang thử lại";
  return "Chưa sẵn sàng";
}

function aiDeliveryDetail(
  readiness: SessionCommentReadiness | null,
  runtimeActive: boolean,
  realtimeState: RealtimeConnectionState,
  avatarLater: boolean,
) {
  if (!readiness) return "Đang kiểm tra";
  if (!readiness.realtime_comments_entitled) return "Gói hiện tại chưa bật";
  if (!runtimeActive) return avatarLater ? "Kết nối ở bước sau" : "Chưa khởi động";
  if (realtimeState !== "connected") return "Đang nối Studio";
  if (readiness.state !== "ready") return "Chờ nguồn bình luận";
  return "Sẵn sàng phản hồi";
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "vừa xong";
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(date);
}
