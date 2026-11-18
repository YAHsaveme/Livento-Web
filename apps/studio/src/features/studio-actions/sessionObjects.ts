import { normalizeObject } from "../../studio/stageEditor.ts";
import type { StageObject, StageOverlayKind } from "../../studio/stageLayout.ts";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StreamStatus,
} from "../../types.ts";

// Pictures placed on the live frame ----------------------------------------------------------

export const DUPLICATE_PICTURE_MESSAGE =
  "Ảnh này đã có trong phiên. Hãy chọn ảnh khác hoặc tải một ảnh mới lên.";

// One artifact is attached to a session once; the API refuses a second attachment of the same one.
export function findDuplicateArtifact(
  assets: readonly SessionAssetAttachment[],
  artifact: Pick<Artifact, "id">,
) {
  return assets.find((item) => item.artifact_id === artifact.id);
}

// A background, the cover layer ("lớp phủ") and the music each hold ONE item per session: choosing another one takes the
// place of the earlier one instead of stacking behind it. Placed pictures and stickers (overlays with a layout) stack.
export function assetsReplacedBy(
  assets: readonly SessionAssetAttachment[],
  role: SessionAssetRole,
  playback: PlaybackConfig | undefined,
) {
  const hasLayout = (item: Pick<SessionAssetAttachment, "playback_config">) =>
    Boolean(item.playback_config?.layout);
  if (role === "background" || role === "audio_track")
    return assets.filter((item) => item.role === role);
  if (role === "overlay" && !playback?.layout)
    return assets.filter((item) => item.role === "overlay" && !hasLayout(item));
  return [];
}

// The API replaces a whole playback_config, so a move or resize keeps the rest of it.
export function placementPlayback(
  playback: PlaybackConfig | undefined,
  kind: StageOverlayKind,
  object: StageObject,
): PlaybackConfig {
  return { ...playback, layout: { kind, ...normalizeObject(object, kind) } };
}

// Background music -----------------------------------------------------------------------------

export const MUSIC_AUDIO_TYPES = [
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
];
export const MUSIC_AUDIO_ACCEPT = [...MUSIC_AUDIO_TYPES, ".mp3", ".wav", ".ogg", ".m4a"].join(",");

// Music must always sit well under the host's voice (WCAG 1.4.7: at least 20 dB below speech).
// The live page plays at volume x (ducking_level while the host speaks), so by default the music is
// 0.36 alone (about -9 dB) and about 0.10 (-20 dB) under speech.
export const MUSIC_DEFAULT_DUCKING_LEVEL = 0.28;
export const MUSIC_DEFAULT_PLAYBACK: PlaybackConfig = {
  volume: 0.36,
  loop: true,
  autoplay: true,
  ducking_enabled: true,
  ducking_level: MUSIC_DEFAULT_DUCKING_LEVEL,
  fade_ms: 320,
};
// The slider's 100% is this volume, so the music can never be louder than the voice.
export const MUSIC_MAX_VOLUME = 0.6;
// Without ducking the music stays at its level while the host talks, so it is held lower.
export const MUSIC_MAX_VOLUME_WITHOUT_DUCKING = 0.24;

export function isMusicFile(file: Pick<File, "type">) {
  return MUSIC_AUDIO_TYPES.includes(file.type);
}

export function libraryAudio(media: Artifact[]) {
  return media.filter(
    (item) =>
      item.type === "audio" && Boolean(item.url) && !["failed", "archived"].includes(item.status),
  );
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// The highest volume allowed for the current ducking switch.
export function musicVolumeCap(duckingEnabled: boolean) {
  return duckingEnabled ? MUSIC_MAX_VOLUME : MUSIC_MAX_VOLUME_WITHOUT_DUCKING;
}

export function clampMusicVolume(volume: number, duckingEnabled: boolean) {
  return Math.round(clamp(volume, 0, musicVolumeCap(duckingEnabled)) * 100) / 100;
}

// Slider 0-100% -> the volume the live page plays at: 100% is MUSIC_MAX_VOLUME, 60% is 0.36.
export function uiToVolume(percent: number) {
  return Math.round(clamp(percent, 0, 100) * MUSIC_MAX_VOLUME) / 100;
}

export function volumeToUi(volume: number) {
  return Math.round((clamp(volume, 0, MUSIC_MAX_VOLUME) / MUSIC_MAX_VOLUME) * 100);
}

// The live page plays an audio asset with no volume at full volume; the slider tops out at 100%.
export function musicPercent(playback: PlaybackConfig | undefined) {
  return volumeToUi(playback?.volume ?? 1);
}

export function duckingOn(playback: PlaybackConfig | undefined) {
  return playback?.ducking_enabled ?? true;
}

// Loudness of the music while the host speaks, as a 0-1 amplitude (volume x ducking level).
export function speechAmplitude(playback: PlaybackConfig | undefined) {
  const volume = clamp(playback?.volume ?? 1, 0, 1);
  if (!duckingOn(playback)) return volume;
  return volume * clamp(playback?.ducking_level ?? MUSIC_DEFAULT_DUCKING_LEVEL, 0, 1);
}

// 20 * log10(amplitude), rounded; -Infinity for silence.
export function duckedDb(amplitude: number) {
  return amplitude <= 0 ? -Infinity : Math.round(20 * Math.log10(amplitude));
}

export function speechLevelText(playback: PlaybackConfig | undefined) {
  const amplitude = speechAmplitude(playback);
  const db = duckedDb(amplitude);
  const percent = Math.round(amplitude * 100);
  return db === -Infinity
    ? "Khi người dẫn nói: tắt tiếng"
    : `Khi người dẫn nói: ~${percent}% (−${Math.abs(db)} dB)`;
}

export function musicName(artifact?: Artifact) {
  const name = artifact?.metadata?.file_name;
  return typeof name === "string" && name.trim() ? name : "Bài nhạc đã chọn";
}

// Frame layout (avatar, order card, pictures, background, music) -----------------------------

// Statuses in which the API accepts layout changes. Edits from "ready" on reach the on-air stream
// without a restart (the egress layout page polls the manifest).
const LAYOUT_EDITABLE_STATUSES: StreamStatus[] = [
  "draft",
  "scheduled",
  "preparing",
  "ready",
  "live",
  "paused",
];

export const isLayoutEditable = (status: StreamStatus) => LAYOUT_EDITABLE_STATUSES.includes(status);

export const isOnAirStatus = (status: StreamStatus) => status === "live" || status === "paused";
