import { Check, CircleAlert, Eye, FileText, Radio, Volume2 } from "lucide-react";
import type { SessionAssetAttachment, StudioLiveKitMedia, StreamSession } from "../../types";
import { ActionButton } from "../common";
import { StudioSessionStage } from "./StudioSessionStage";

export function StudioReviewStep({
  stream,
  hostName,
  media,
  sessionAssets,
  isRuntimeActive,
  isCatalogReady,
  isChannelReady,
  voiceProfileName,
  liveAvatarActive,
  canOperate,
  busyAction,
  onOpenPreview,
  onNarrate,
  onInterrupt,
  onContinue,
}: {
  stream: StreamSession;
  hostName: string;
  media: StudioLiveKitMedia;
  sessionAssets: SessionAssetAttachment[];
  isRuntimeActive: boolean;
  isCatalogReady: boolean;
  isChannelReady: boolean;
  voiceProfileName?: string;
  liveAvatarActive: boolean;
  canOperate: boolean;
  busyAction: string | null;
  onOpenPreview: () => void;
  onNarrate: (text: string) => void;
  onInterrupt: () => void;
  onContinue: () => void;
}) {
  const ready = isRuntimeActive && isCatalogReady && isChannelReady;

  return (
    <section className="studio-review-layout" aria-labelledby="studio-review-title">
      <div className="studio-review-stage studio-stage-minimal">
        <StudioSessionStage
          stream={stream}
          hostName={hostName}
          media={media}
          sessionAssets={sessionAssets}
          isBroadcasting={false}
          isLiveAvatarActive={liveAvatarActive}
          canOperate={canOperate}
          onNarrate={onNarrate}
          onInterrupt={onInterrupt}
        />
      </div>

      <div className="studio-step-surface studio-review-panel">
        <header className="studio-step-heading">
          <span>
            <Eye size={16} /> Bản xem trước
          </span>
          <h1 id="studio-review-title">Kiểm tra trước khi phát</h1>
          <p>Nghe thử một đoạn ngắn và xác nhận ba mục bên dưới.</p>
        </header>

        <div className="studio-review-checks">
          <ReviewCheck
            icon={Volume2}
            label={
              voiceProfileName
                ? `Giọng người dẫn: ${voiceProfileName}`
                : "Người dẫn AI và giọng mặc định"
            }
            ready={isRuntimeActive}
          />
          <ReviewCheck icon={FileText} label="Nội dung đã duyệt" ready={isCatalogReady} />
          <ReviewCheck icon={Radio} label="Kênh phát" ready={isChannelReady} />
        </div>

        {!ready && (
          <div className="studio-inline-alert compact" role="status">
            <CircleAlert size={19} />
            <div>
              <strong>Còn bước chưa hoàn tất</strong>
              <p>Quay lại bước có trạng thái chưa sẵn sàng để kiểm tra.</p>
            </div>
          </div>
        )}

        <div className="studio-review-actions">
          <ActionButton
            icon={Eye}
            label="Mở tín hiệu xem thử"
            busy={busyAction === "ai-runtime-preview"}
            onClick={onOpenPreview}
            disabled={!isRuntimeActive || Boolean(busyAction)}
            variant="secondary"
          />
          <button
            type="button"
            className="studio-primary-button"
            onClick={onContinue}
            disabled={!ready || !canOperate || Boolean(busyAction)}
          >
            Hoàn tất kiểm tra
          </button>
        </div>
      </div>
    </section>
  );
}

function ReviewCheck({
  icon: Icon,
  label,
  ready,
}: {
  icon: typeof Volume2;
  label: string;
  ready: boolean;
}) {
  return (
    <div className={ready ? "is-ready" : ""}>
      <span>
        <Icon size={19} />
      </span>
      <strong>{label}</strong>
      <span>{ready ? <Check size={17} /> : <span />}</span>
    </div>
  );
}
