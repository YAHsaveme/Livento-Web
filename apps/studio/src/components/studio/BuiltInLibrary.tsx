import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  formatDuration,
  libraryUrl,
  loadLibraryManifest,
  type LibraryItem,
} from "../../features/studio-actions/builtInLibrary";
import { MUSIC_DEFAULT_PLAYBACK, musicPercent } from "../../features/studio-actions/sessionObjects";

type LibraryStatus = "loading" | "ready" | "error";

// One request for the whole page: the three pickers and the slot names all read the same manifest.
let manifestRequest: Promise<LibraryItem[]> | null = null;
function requestManifest() {
  manifestRequest ??= loadLibraryManifest().catch((error: unknown) => {
    manifestRequest = null;
    throw error;
  });
  return manifestRequest;
}

export function useBuiltInLibrary() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [status, setStatus] = useState<LibraryStatus>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    requestManifest().then(
      (loaded) => {
        if (!current) return;
        setItems(loaded);
        setStatus("ready");
      },
      () => current && setStatus("error"),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  const retry = () => {
    setStatus("loading");
    setAttempt((value) => value + 1);
  };
  return { items, status, retry };
}

function LibraryNotice({
  status,
  empty,
  onRetry,
}: {
  status: LibraryStatus;
  empty: boolean;
  onRetry: () => void;
}) {
  if (status === "loading") return <small role="status">Đang mở thư viện...</small>;
  if (status === "error") {
    return (
      <div className="builtin-library-notice">
        <small role="alert">Không mở được thư viện có sẵn. Kiểm tra mạng rồi thử lại.</small>
        <button type="button" className="studio-secondary-button" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    );
  }
  return empty ? <small>Thư viện chưa có mục nào.</small> : null;
}

interface LibraryPanelProps {
  items: LibraryItem[];
  status: LibraryStatus;
  disabled: boolean;
  isInUse: (item: LibraryItem) => boolean;
  onRetry: () => void;
  onPick: (item: LibraryItem) => void;
}

// Thumbnails of the built-in backgrounds or stickers; picking one goes through the normal upload.
export function BuiltInImageGrid({
  label,
  noun,
  ...panel
}: LibraryPanelProps & { label: string; noun: string }) {
  const { items, status, disabled, isInUse, onRetry, onPick } = panel;
  return (
    <div className="builtin-library" role="group" aria-label={label}>
      <LibraryNotice status={status} empty={items.length === 0} onRetry={onRetry} />
      {items.length > 0 && (
        <div className="builtin-library-grid" data-kind={items[0].kind}>
          {items.map((item) => (
            <button
              type="button"
              key={item.id}
              className="builtin-library-item"
              aria-label={`Dùng ${noun} ${item.title}`}
              aria-pressed={isInUse(item)}
              onClick={() => onPick(item)}
              disabled={disabled}
            >
              <span className="builtin-library-thumb">
                <img src={libraryUrl(item)} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="builtin-library-title">{item.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// The listening volume matches the slider's starting point, so a preview is as loud as the pick.
const PREVIEW_VOLUME = musicPercent(MUSIC_DEFAULT_PLAYBACK) / 100;

// The built-in songs, each with a local preview; one plays at a time and it stops when a song is
// chosen or the list closes.
export function BuiltInMusicList({
  items,
  status,
  disabled,
  isInUse,
  onRetry,
  onPick,
}: LibraryPanelProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const element = audioRef.current;
    return () => element?.pause();
  }, []);

  async function togglePreview(item: LibraryItem) {
    const element = audioRef.current;
    if (!element) return;
    setNote("");
    if (playingId === item.id) {
      element.pause();
      setPlayingId(null);
      return;
    }
    element.src = libraryUrl(item);
    element.volume = PREVIEW_VOLUME;
    try {
      await element.play();
      setPlayingId(item.id);
    } catch {
      setPlayingId(null);
      setNote("Không phát thử được bài nhạc này.");
    }
  }

  function choose(item: LibraryItem) {
    audioRef.current?.pause();
    setPlayingId(null);
    onPick(item);
  }

  return (
    <div className="builtin-library" role="group" aria-label="Nhạc có sẵn của LIVENTO">
      <LibraryNotice status={status} empty={items.length === 0} onRetry={onRetry} />
      {note && (
        <small className="session-backdrop-error" role="alert">
          {note}
        </small>
      )}
      <ul className="builtin-music-list">
        {items.map((item) => (
          <li key={item.id} className="builtin-music-row">
            <button
              type="button"
              className="builtin-music-play"
              aria-label={`${playingId === item.id ? "Dừng nghe thử" : "Nghe thử"} ${item.title}`}
              aria-pressed={playingId === item.id}
              onClick={() => void togglePreview(item)}
            >
              {playingId === item.id ? (
                <Pause size={16} aria-hidden="true" />
              ) : (
                <Play size={16} aria-hidden="true" />
              )}
            </button>
            <span className="builtin-music-text">
              <strong>{item.title}</strong>
              <small>
                {item.mood} · {formatDuration(item.duration_sec ?? 0)} · {item.credit}
              </small>
            </span>
            <button
              type="button"
              className="studio-secondary-button builtin-music-use"
              aria-label={`Dùng bài này: ${item.title}`}
              aria-pressed={isInUse(item)}
              onClick={() => choose(item)}
              disabled={disabled}
            >
              Dùng bài này
            </button>
          </li>
        ))}
      </ul>
      <audio
        ref={audioRef}
        className="builtin-music-audio"
        preload="none"
        onEnded={() => setPlayingId(null)}
      />
    </div>
  );
}
