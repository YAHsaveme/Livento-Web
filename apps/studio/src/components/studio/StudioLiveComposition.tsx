import { useEffect, useMemo, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StreamSession,
  StudioLiveKitMedia,
} from "../../types";
import {
  applyMessage,
  trackApply,
  type ApplyState,
} from "../../features/studio-actions/applyStatus";
import { castFromStream } from "../../features/studio-actions/guidedStep";
import { isLayoutEditable, isOnAirStatus } from "../../features/studio-actions/sessionObjects";
import type { StudioLayoutPatch } from "../../studio/stageEditor";
import { readStudioCanvasFormat } from "../../studio/studioComposition";
import { ActionButton, StatusPill } from "../common";
import { SessionBackdropSlots } from "./SessionBackdropSlots";
import { SessionObjectEditor } from "./SessionObjectEditor";
import { findLastAttachment, StageAsset } from "./StudioStageComposition";
import { useLiveKitMedia } from "./useLiveKitMedia";

const APPLIED_VISIBLE_MS = 5000;

// The broadcast composition: the same frame viewers see (background, overlay, keyed avatar, order card,
// stickers, pictures), not the raw green-screen video. Every object is draggable and the music and
// backdrop can be changed; while the session is live or paused each change is saved and reaches the
// air without a restart (the egress layout page polls the manifest).
export function StudioLiveComposition({
  stream,
  hostName,
  media,
  mediaLibrary,
  sessionAssets,
  canOperate,
  busy,
  onSave,
  onUpload,
  onAttach,
  onUpdate,
  onDetach,
}: {
  stream: StreamSession;
  hostName: string;
  media: StudioLiveKitMedia;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  canOperate: boolean;
  busy: boolean;
  onSave: (input: { studioLayout: StudioLayoutPatch }) => Promise<boolean>;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
}) {
  const { videoRef, audioMountRef, state, audioEnabled, toggleAudio, isSpeaking } =
    useLiveKitMedia(media);
  // The egress page mixes the music into the broadcast; this page only monitors it, so the same
  // listen button plays the attached track here (ducked while the host speaks, as on air).
  const musicTrack = findLastAttachment(sessionAssets, ["audio_track"]);
  const [apply, setApply] = useState<ApplyState>("idle");
  const onAir = isOnAirStatus(stream.status);
  const editable = isLayoutEditable(stream.status);

  // "Applied" is a confirmation, not a status: it fades so a later failure is never hidden behind it.
  useEffect(() => {
    if (apply !== "applied") return;
    const timer = window.setTimeout(() => setApply("idle"), APPLIED_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [apply]);

  const tracked = useMemo(
    () => ({
      onSave: (input: { studioLayout: StudioLayoutPatch }) => trackApply(setApply, onSave, input),
      onAttach: (artifact: Artifact, role: SessionAssetRole, playback?: PlaybackConfig) =>
        trackApply(setApply, onAttach, artifact, role, playback),
      onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) =>
        trackApply(setApply, onUpdate, attachment, playback),
      onDetach: (attachmentID: string) => trackApply(setApply, onDetach, attachmentID),
    }),
    [onSave, onAttach, onUpdate, onDetach],
  );

  const message = applyMessage(apply, onAir);
  return (
    <section className="studio-live-composition-editor" aria-label="Khung hình phát sóng">
      <div className="studio-live-composition-bar">
        <StatusPill
          label={onAir ? "ĐANG PHÁT" : "XEM TRƯỚC"}
          tone={onAir ? "good" : state === "error" ? "danger" : "info"}
        />
        <strong>Khung người xem đang thấy</strong>
        <ActionButton
          icon={audioEnabled ? Volume2 : VolumeX}
          label={
            audioEnabled
              ? musicTrack
                ? "Đang nghe người dẫn và nhạc nền"
                : "Đang nghe người dẫn"
              : musicTrack
                ? "Nghe người dẫn và nhạc nền"
                : "Nghe người dẫn"
          }
          onClick={() => void toggleAudio()}
          variant="secondary"
          compact
          disabled={state !== "connected" && !musicTrack?.artifact?.url}
        />
      </div>
      {/* Kept playing off-screen: the keyed avatar is drawn from it. */}
      <video
        ref={videoRef}
        className="studio-live-composition-source"
        autoPlay
        playsInline
        muted
        aria-hidden="true"
      />
      <div ref={audioMountRef} className="livekit-audio-mount" aria-hidden="true" />
      {musicTrack && (
        <div className="studio-live-local-audio" aria-hidden="true">
          <StageAsset
            key={musicTrack.id}
            attachment={musicTrack}
            className="studio-live-audio-track"
            audioEnabled={audioEnabled}
            ducked={isSpeaking}
          />
        </div>
      )}
      <SessionObjectEditor
        stream={stream}
        host={{ name: hostName }}
        liveAvatar={videoRef}
        hostCount={castFromStream(stream, "").length}
        title={stream.title}
        canvasFormat={readStudioCanvasFormat(stream.metadata)}
        mediaLibrary={mediaLibrary}
        sessionAssets={sessionAssets}
        canOperate={canOperate}
        projectEditable={editable}
        busy={busy}
        onSave={tracked.onSave}
        onUpload={onUpload}
        onAttach={tracked.onAttach}
        onUpdate={tracked.onUpdate}
        onDetach={tracked.onDetach}
      />
      <SessionBackdropSlots
        mediaLibrary={mediaLibrary}
        sessionAssets={sessionAssets}
        editable={canOperate && editable}
        busy={busy}
        onUpload={onUpload}
        onAttach={tracked.onAttach}
        onDetach={tracked.onDetach}
        canvasFormat={readStudioCanvasFormat(stream.metadata)}
      />
      <p
        className={`studio-live-composition-status is-${apply}`}
        role={apply === "failed" ? "alert" : "status"}
        aria-live="polite"
      >
        {message}
      </p>
    </section>
  );
}
