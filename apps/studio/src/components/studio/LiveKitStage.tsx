import { Maximize2, Music2, Volume2, VolumeX } from "lucide-react";
import type { SessionAssetAttachment, StudioLiveKitMedia } from "../../types";
import { ActionButton, StatusPill } from "../common";
import { StudioStageComposition } from "./StudioStageComposition";
import { useLiveKitMedia } from "./useLiveKitMedia";

export function LiveKitStage({
  media,
  hostName,
  streamTitle,
  isLive,
  sessionAssets = [],
}: {
  media: StudioLiveKitMedia;
  hostName: string;
  streamTitle: string;
  isLive: boolean;
  sessionAssets?: SessionAssetAttachment[];
}) {
  const {
    videoRef,
    secondaryVideoMountRef,
    audioMountRef,
    state,
    detail,
    audioEnabled,
    toggleAudio,
    sourceCount,
    connectedSourceCount,
    isSpeaking,
  } = useLiveKitMedia(media);
  const completeCast = state === "connected" && connectedSourceCount === sourceCount;
  const hasAudioTrack = sessionAssets.some(
    (asset) => asset.role === "audio_track" && Boolean(asset.artifact?.url),
  );

  function openFullscreen() {
    const stage = videoRef.current?.closest(".livekit-stage");
    if (stage instanceof HTMLElement && document.fullscreenEnabled) {
      void stage.requestFullscreen();
    }
  }

  return (
    <section
      className={`livekit-stage livekit-stage-cast-${Math.min(Math.max(sourceCount, 1), 4)}`}
      aria-label="Màn hình người dẫn AI"
    >
      <StudioStageComposition
        assets={sessionAssets}
        sourceCount={sourceCount}
        audioEnabled={audioEnabled}
        isSpeaking={isSpeaking}
        primaryVideoRef={videoRef}
        secondaryVideoMountRef={secondaryVideoMountRef}
      />
      <div ref={audioMountRef} className="livekit-audio-mount" aria-hidden="true" />
      <div className="livekit-stage-top">
        <StatusPill
          label={
            state === "connected"
              ? isLive
                ? "ĐANG PHÁT"
                : "XEM TRƯỚC"
              : state === "connecting"
                ? "ĐANG KẾT NỐI"
                : "CHƯA MỞ"
          }
          tone={completeCast ? "good" : state === "error" ? "danger" : "warn"}
        />
        <span>{sourceCount > 1 ? `${hostName} · ${sourceCount} người dẫn` : hostName}</span>
        {hasAudioTrack && (
          <span className="livekit-stage-audio-state">
            <Music2 size={13} /> {isSpeaking ? "Nhạc nền đang hạ" : "Nhạc nền"}
          </span>
        )}
      </div>
      <div className="livekit-stage-bottom">
        <div>
          <strong>{streamTitle}</strong>
          <small>{detail}</small>
        </div>
        <div className="livekit-stage-actions">
          <ActionButton
            icon={audioEnabled ? Volume2 : VolumeX}
            label={audioEnabled ? "Âm thanh bật" : "Bật âm thanh"}
            onClick={() => void toggleAudio()}
            variant="secondary"
            compact
            disabled={state !== "connected" && !hasAudioTrack}
          />
          <button
            type="button"
            className="icon-action"
            onClick={openFullscreen}
            aria-label="Mở toàn màn hình"
          >
            <Maximize2 size={17} />
          </button>
        </div>
      </div>
    </section>
  );
}
