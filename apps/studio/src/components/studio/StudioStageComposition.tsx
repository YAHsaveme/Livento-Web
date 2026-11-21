import { useEffect, useRef, type RefObject } from "react";
import aiHostAsset from "../../../assets/livento-ai-broadcast-hero.webp";
import { studioCastClass } from "../../studio/studioComposition";
import type { SessionAssetAttachment, SessionAssetRole } from "../../types";

export function StudioStageComposition({
  assets,
  sourceCount,
  audioEnabled,
  isSpeaking,
  primaryVideoRef,
  secondaryVideoMountRef,
}: {
  assets: SessionAssetAttachment[];
  sourceCount: number;
  audioEnabled: boolean;
  isSpeaking: boolean;
  primaryVideoRef: RefObject<HTMLVideoElement | null>;
  secondaryVideoMountRef: RefObject<HTMLDivElement | null>;
}) {
  const background = findLastAttachment(assets, ["background"]);
  const projectVideo = findLastAttachment(assets, ["primary_video", "product_showcase"]);
  const overlays = assets.filter((asset) => asset.role === "overlay");
  const audioTrack = findLastAttachment(assets, ["audio_track"]);
  const hasProjectVideo = Boolean(projectVideo?.artifact?.url);
  const castCount = Math.min(Math.max(sourceCount, 1), 4);

  return (
    <div
      className={`livekit-stage-source-grid studio-live-composition ${studioCastClass(castCount, hasProjectVideo)}`}
    >
      {background ? (
        <StageAsset attachment={background} className="studio-live-background" muted />
      ) : (
        <div className="studio-live-background studio-live-brand-background" />
      )}
      {projectVideo?.artifact?.url && (
        <StageAsset
          attachment={projectVideo}
          className="studio-live-project-video"
          audioEnabled={audioEnabled}
        />
      )}
      <div className="studio-live-vignette" />
      <div className="studio-live-composition-cast">
        <video
          ref={primaryVideoRef}
          className="livekit-stage-primary-video"
          autoPlay
          playsInline
          muted={!audioEnabled}
          poster={aiHostAsset}
        />
        <div ref={secondaryVideoMountRef} className="livekit-stage-secondary-mount" />
      </div>
      {overlays.map((overlay) => (
        <StageAsset key={overlay.id} attachment={overlay} className="studio-live-overlay" muted />
      ))}
      <div className="studio-live-local-audio" aria-hidden="true">
        {audioTrack && (
          <StageAsset
            key={audioTrack.id}
            attachment={audioTrack}
            className="studio-live-audio-track"
            audioEnabled={audioEnabled}
            ducked={isSpeaking}
          />
        )}
      </div>
    </div>
  );
}

export function StageAsset({
  attachment,
  className,
  audioEnabled = false,
  ducked = false,
  muted = false,
}: {
  attachment: SessionAssetAttachment;
  className: string;
  audioEnabled?: boolean;
  ducked?: boolean;
  muted?: boolean;
}) {
  const mediaRef = useRef<HTMLMediaElement>(null);
  const artifact = attachment.artifact;
  const playback = attachment.playback_config;
  const targetVolume =
    ducked && playback.ducking_enabled !== false
      ? clampVolume(playback.volume) * clampVolume(playback.ducking_level ?? 0.28)
      : clampVolume(playback.volume);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    const setStartOffset = () => {
      const offset = Number(playback.start_offset_ms ?? 0);
      if (Number.isFinite(offset) && offset > 0) element.currentTime = Math.max(0, offset / 1_000);
    };
    if (element.readyState >= 1) setStartOffset();
    else element.addEventListener("loadedmetadata", setStartOffset, { once: true });
    return () => element.removeEventListener("loadedmetadata", setStartOffset);
  }, [attachment.id, playback.start_offset_ms]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    element.muted = muted || !audioEnabled;
    if (playback.autoplay !== false) void element.play().catch(() => undefined);
    else element.pause();
  }, [audioEnabled, muted, playback.autoplay]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    return rampMediaVolume(element, targetVolume, playback.fade_ms ?? 320);
  }, [playback.fade_ms, targetVolume]);

  if (!artifact?.url) return null;
  if (artifact.type === "image" || artifact.type === "frame") {
    return <img className={className} src={artifact.url} alt="" />;
  }
  if (artifact.type === "audio") {
    return (
      <audio
        ref={mediaRef as RefObject<HTMLAudioElement | null>}
        className={className}
        src={artifact.url}
        autoPlay={playback.autoplay !== false}
        loop={playback.loop ?? true}
        muted={!audioEnabled}
      />
    );
  }
  return (
    <video
      ref={mediaRef as RefObject<HTMLVideoElement | null>}
      className={className}
      src={artifact.url}
      autoPlay={playback.autoplay !== false}
      loop={playback.loop ?? true}
      muted={muted || !audioEnabled}
      playsInline
    />
  );
}

export function findLastAttachment(assets: SessionAssetAttachment[], roles: SessionAssetRole[]) {
  return [...assets].reverse().find((asset) => roles.includes(asset.role));
}

function clampVolume(value?: number) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value as number));
}

function rampMediaVolume(element: HTMLMediaElement, target: number, durationMS: number) {
  const start = element.volume;
  const duration = Math.max(80, Math.min(5_000, Number.isFinite(durationMS) ? durationMS : 320));
  const startedAt = performance.now();
  let frame = 0;
  let cancelled = false;
  const tick = (now: number) => {
    if (cancelled) return;
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.volume = clampVolume(start + (target - start) * eased);
    if (progress < 1) frame = window.requestAnimationFrame(tick);
  };
  frame = window.requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    window.cancelAnimationFrame(frame);
  };
}
