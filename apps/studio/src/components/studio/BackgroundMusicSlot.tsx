import { useEffect, useRef, useState } from "react";
import { Library, Music2, Pause, Play, Trash2, Upload } from "lucide-react";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
} from "../../types";
import {
  isLibraryItemInUse,
  itemsOfKind,
  libraryDisplayName,
  LIBRARY_ATTACH_FAILED_MESSAGE,
  libraryPickMessage,
  resolveLibraryPick,
  type LibraryItem,
} from "../../features/studio-actions/builtInLibrary";
import {
  clearBackdrop,
  currentAttachment,
  replaceBackdrop,
} from "../../features/studio-actions/sessionBackdrop";
import {
  MUSIC_AUDIO_ACCEPT,
  MUSIC_DEFAULT_PLAYBACK,
  clampMusicVolume,
  duckingOn,
  isMusicFile,
  libraryAudio,
  musicName,
  musicPercent,
  speechLevelText,
  uiToVolume,
  volumeToUi,
  musicVolumeCap,
} from "../../features/studio-actions/sessionObjects";
import { BuiltInMusicList, useBuiltInLibrary } from "./BuiltInLibrary";
import { useDebouncedFlush } from "./useDebouncedFlush";

const VOLUME_SAVE_DELAY_MS = 500;

// One background track per session (role audio_track). It plays under the host and the live page
// lowers it while the host speaks; here you pick it, set how loud it is, and listen before going on.
export function BackgroundMusicSlot({
  mediaLibrary,
  sessionAssets,
  editable,
  busy,
  onUpload,
  onAttach,
  onUpdate,
  onDetach,
}: {
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  editable: boolean;
  busy: boolean;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [picking, setPicking] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const library = useBuiltInLibrary();
  const current = currentAttachment(sessionAssets, "audio_track");
  const [percent, setPercent] = useState(() => musicPercent(current?.playback_config));
  const disabled = busy || working;
  const ducking = duckingOn(current?.playback_config);
  const songs = libraryAudio(mediaLibrary);
  const handlers = {
    onAttach: (artifact: Artifact, role: SessionAssetRole) =>
      onAttach(artifact, role, MUSIC_DEFAULT_PLAYBACK),
    onDetach,
  };

  useEffect(() => {
    setPercent(musicPercent(current?.playback_config));
  }, [current?.id, current?.playback_config?.volume]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = percent / 100;
  }, [percent]);

  useEffect(() => {
    setListening(false);
    const element = audioRef.current;
    return () => element?.pause();
  }, [current?.id]);

  // A refused change (false) is shown here and the slider goes back to what the server has.
  async function run(action: () => Promise<unknown>) {
    setWorking(true);
    setError("");
    try {
      if ((await action()) === false) {
        setError("Chưa áp dụng được thay đổi nhạc nền. Hãy thử lại.");
        setPercent(musicPercent(current?.playback_config));
      }
    } finally {
      setWorking(false);
    }
  }

  const saveVolume = useDebouncedFlush(() => {
    if (!current || musicPercent(current.playback_config) === percent) return;
    const volume = clampMusicVolume(uiToVolume(percent), duckingOn(current.playback_config));
    void run(() => onUpdate(current, { ...current.playback_config, volume }));
  }, VOLUME_SAVE_DELAY_MS);

  // Turning ducking off holds the volume at its lower cap, since the music then stays at that level
  // while the host talks.
  function setDucking(enabled: boolean) {
    if (!current) return;
    const playback = current.playback_config;
    const volume = clampMusicVolume(playback.volume ?? 1, enabled);
    saveVolume.flush();
    void run(() =>
      onUpdate(current, {
        ...playback,
        ducking_enabled: enabled,
        fade_ms: playback.fade_ms ?? MUSIC_DEFAULT_PLAYBACK.fade_ms,
        volume,
      }),
    );
  }

  // A built-in song is uploaded like one the person chose, unless the workspace already has it.
  const chooseBuiltIn = (item: LibraryItem) =>
    run(async () => {
      const pick = await resolveLibraryPick({
        item,
        usableMedia: songs,
        assets: sessionAssets,
        upload: onUpload,
      });
      if (pick.status !== "ready") return setError(libraryPickMessage(pick));
      if (await replaceBackdrop(sessionAssets, "audio_track", pick.artifact, handlers))
        setBrowsing(false);
      else setError(LIBRARY_ATTACH_FAILED_MESSAGE);
    });

  async function upload(file?: File) {
    if (!file) return;
    if (!isMusicFile(file)) {
      setError("Chỉ nhận file âm thanh MP3, WAV, OGG hoặc M4A.");
      return;
    }
    await run(async () => {
      const artifact = await onUpload(file);
      if (artifact) return replaceBackdrop(sessionAssets, "audio_track", artifact, handlers);
    });
  }

  async function toggleListening() {
    const element = audioRef.current;
    if (!element) return;
    if (listening) {
      element.pause();
      setListening(false);
      return;
    }
    element.volume = percent / 100;
    try {
      await element.play();
      setListening(true);
    } catch {
      setError("Không phát thử được bài nhạc này.");
    }
  }

  if (!editable && !current) return null;
  return (
    <div className="stage-music" role="group" aria-label="Nhạc nền">
      <div className="stage-pictures-head">
        <strong>Nhạc nền</strong>
        <small>
          Phát nhỏ phía sau người dẫn và tự hạ xuống khi người dẫn nói. Mỗi phiên một bài.
        </small>
        <small className="session-backdrop-state">
          {current
            ? (libraryDisplayName(current.artifact?.metadata?.file_name, library.items) ??
              musicName(current.artifact))
            : "Chưa có nhạc nền."}
        </small>
      </div>
      {editable && (
        <div className="stage-actions">
          <button
            type="button"
            className="studio-secondary-button"
            aria-expanded={browsing}
            onClick={() => {
              setPicking(false);
              setBrowsing((open) => !open);
            }}
            disabled={disabled}
          >
            <Library size={15} aria-hidden="true" /> Thư viện có sẵn
          </button>
          <button
            type="button"
            className="studio-secondary-button"
            aria-expanded={picking}
            onClick={() => {
              setBrowsing(false);
              setPicking((open) => !open);
            }}
            disabled={disabled}
          >
            <Music2 size={15} aria-hidden="true" /> Chọn từ thư viện
          </button>
          <button
            type="button"
            className="studio-secondary-button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
          >
            <Upload size={15} aria-hidden="true" /> Tải nhạc lên
          </button>
        </div>
      )}
      {error && (
        <small className="session-backdrop-error" role="alert">
          {error}
        </small>
      )}
      {editable && browsing && (
        <BuiltInMusicList
          items={itemsOfKind(library.items, "music")}
          status={library.status}
          disabled={disabled}
          isInUse={(item) => isLibraryItemInUse(sessionAssets, songs, item)}
          onRetry={library.retry}
          onPick={(item) => void chooseBuiltIn(item)}
        />
      )}
      {editable && picking && (
        <div className="stage-music-list" role="group" aria-label="Nhạc có sẵn trong thư viện">
          {songs.length === 0 && (
            <small>Chưa có bài nhạc nào trong thư viện. Hãy tải nhạc lên.</small>
          )}
          {songs.map((artifact) => (
            <button
              type="button"
              key={artifact.id}
              aria-pressed={current?.artifact_id === artifact.id}
              onClick={() => {
                setPicking(false);
                void run(() => replaceBackdrop(sessionAssets, "audio_track", artifact, handlers));
              }}
              disabled={disabled}
            >
              {musicName(artifact)}
            </button>
          ))}
        </div>
      )}
      {current && (
        <div className="stage-music-controls">
          <label className="stage-music-volume">
            <span>
              Âm lượng nhạc nền <strong>{percent}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={volumeToUi(musicVolumeCap(ducking))}
              step={5}
              value={Math.min(percent, volumeToUi(musicVolumeCap(ducking)))}
              disabled={!editable || disabled}
              onChange={(event) => {
                setPercent(Number(event.target.value));
                saveVolume.schedule();
              }}
              onBlur={saveVolume.flush}
            />
            <small className="stage-music-level">{speechLevelText(current.playback_config)}</small>
          </label>
          <label className="stage-music-ducking">
            <input
              type="checkbox"
              checked={ducking}
              disabled={!editable || disabled}
              onChange={(event) => setDucking(event.target.checked)}
            />
            <span>
              Tự hạ nhạc khi người dẫn nói
              <small>
                {ducking
                  ? "Nhạc luôn nhỏ hơn giọng người dẫn. Tắt công tắc này thì âm lượng tối đa chỉ còn 40%."
                  : "Đang tắt: âm lượng tối đa 40% để nhạc không át giọng người dẫn."}
              </small>
            </span>
          </label>
          <div className="stage-actions">
            <button
              type="button"
              className="studio-secondary-button"
              aria-pressed={listening}
              onClick={() => void toggleListening()}
            >
              {listening ? (
                <Pause size={15} aria-hidden="true" />
              ) : (
                <Play size={15} aria-hidden="true" />
              )}{" "}
              Nghe thử
            </button>
            {editable && (
              <button
                type="button"
                className="session-backdrop-remove"
                onClick={() =>
                  void run(() => clearBackdrop(sessionAssets, "audio_track", onDetach))
                }
                disabled={disabled}
                aria-label="Gỡ nhạc nền"
              >
                <Trash2 size={15} aria-hidden="true" /> Gỡ
              </button>
            )}
          </div>
          {current.artifact?.url && (
            <audio
              ref={audioRef}
              src={current.artifact.url}
              loop
              preload="none"
              onEnded={() => setListening(false)}
            />
          )}
        </div>
      )}
      <input
        ref={inputRef}
        className="studio-file-input"
        type="file"
        accept={MUSIC_AUDIO_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        data-testid="music-upload"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
    </div>
  );
}
