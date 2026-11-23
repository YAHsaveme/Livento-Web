import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { previewErrorText } from "../../features/avatar-picker/voicePreview";

type PreviewState = "idle" | "loading" | "playing";

/** Plays a short preview of one voice; pressing it again while it loads or plays stops it. */
export function VoicePreviewButton({
  voiceID,
  text,
  disabled,
  onPreview,
}: {
  voiceID: string;
  text: string;
  disabled?: boolean;
  onPreview: (voiceID: string, text: string) => Promise<Blob>;
}) {
  const [state, setState] = useState<PreviewState>("idle");
  const [message, setMessage] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  // A newer press (or a stop) makes an older request's answer irrelevant.
  const runRef = useRef(0);

  function release() {
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }

  function stop() {
    runRef.current += 1;
    release();
    setState("idle");
  }

  // The voice changed or the card went away: whatever is playing is not the chosen voice any more,
  // and an error about the previous voice must not make the new one look broken.
  useEffect(() => {
    setMessage("");
    return stop;
  }, [voiceID]);

  async function play() {
    const run = ++runRef.current;
    release();
    setMessage("");
    setState("loading");
    try {
      const blob = await onPreview(voiceID, text);
      if (run !== runRef.current) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      urlRef.current = url;
      audioRef.current = audio;
      audio.onended = () => {
        if (run === runRef.current) stop();
      };
      audio.onerror = () => {
        if (run !== runRef.current) return;
        stop();
        setMessage(previewErrorText());
      };
      setState("playing");
      await audio.play();
    } catch (error) {
      if (run !== runRef.current) return;
      stop();
      const status = (error as { status?: number } | null)?.status;
      setMessage(previewErrorText(status));
    }
  }

  const busy = state !== "idle";
  return (
    <span className="voice-preview">
      <button
        type="button"
        className="studio-secondary-button voice-preview__button"
        disabled={disabled || !voiceID}
        aria-label={busy ? "Dừng nghe thử giọng" : "Nghe thử giọng"}
        onClick={() => (busy ? stop() : void play())}
      >
        {busy ? <Square size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}{" "}
        {state === "loading" ? "Đang tạo..." : busy ? "Dừng" : "Nghe thử"}
      </button>
      {message && (
        <small role="status" className="voice-preview__message">
          {message}
        </small>
      )}
    </span>
  );
}
