import { Mic, MicOff, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { STUDIO_VOICE_COMMANDS_READY } from "../../constants/uiFeatures";
import { resolveStudioVoiceCommand, type StudioVoiceAction } from "./studioVoiceCommands";
import { useStudioVoiceControl } from "./useStudioVoiceControl";

export function StudioVoiceCommand({
  disabled = false,
  feedback,
  suggestions,
  onCommand,
}: {
  disabled?: boolean;
  feedback: string;
  suggestions: string[];
  onCommand: (action: StudioVoiceAction) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const voice = useStudioVoiceControl((transcript) => {
    setExpanded(true);
    onCommand(resolveStudioVoiceCommand(transcript).action);
  });
  const listening = voice.state === "listening";

  function toggleListening() {
    if (!STUDIO_VOICE_COMMANDS_READY) {
      setExpanded((open) => !open);
      return;
    }
    setExpanded(true);
    if (listening) voice.stop();
    else voice.start();
  }

  if (!STUDIO_VOICE_COMMANDS_READY) {
    return (
      <div className="studio-voice-command">
        <button
          type="button"
          className="studio-voice-command-trigger"
          onClick={toggleListening}
          disabled={disabled}
          aria-expanded={expanded}
          aria-label="Giọng nói, tính năng đang được cập nhật"
        >
          <Mic size={17} />
          <span>Giọng nói</span>
        </button>
        {expanded && (
          <section
            className="studio-voice-command-popover"
            aria-label="Điều khiển Studio bằng giọng nói"
          >
            <header>
              <div>
                <strong>Điều khiển bằng giọng nói</strong>
                <small>Đang cập nhật</small>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Đóng thông báo giọng nói"
              >
                <X size={16} />
              </button>
            </header>
            <p className="studio-voice-command-status" role="status" aria-live="polite">
              Tính năng ra lệnh bằng giọng nói đang được cập nhật. Bạn vui lòng quay lại sau.
            </p>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className={`studio-voice-command${listening ? " is-listening" : ""}`}>
      <button
        type="button"
        className="studio-voice-command-trigger"
        onClick={toggleListening}
        disabled={disabled || !voice.supported}
        aria-expanded={expanded}
        aria-label={
          !voice.supported
            ? "Trình duyệt chưa hỗ trợ nhận dạng giọng nói"
            : listening
              ? "Dừng nghe lệnh giọng nói"
              : "Ra lệnh cho Studio bằng giọng nói"
        }
        title={
          voice.supported
            ? "Ra lệnh bằng giọng nói"
            : "Trình duyệt này chưa hỗ trợ nhận dạng giọng nói"
        }
      >
        {listening ? <MicOff size={17} /> : <Mic size={17} />}
        <span>{listening ? "Đang nghe" : "Giọng nói"}</span>
      </button>

      {expanded && (
        <section
          className="studio-voice-command-popover"
          aria-label="Điều khiển Studio bằng giọng nói"
        >
          <header>
            <div>
              <strong>{listening ? "Hãy nói một câu lệnh" : "Điều khiển bằng giọng nói"}</strong>
              <small>Nhận dạng một lần rồi tự tắt micro</small>
            </div>
            <button
              type="button"
              onClick={() => {
                voice.stop();
                setExpanded(false);
              }}
              aria-label="Đóng hướng dẫn giọng nói"
            >
              <X size={16} />
            </button>
          </header>

          <div className="studio-voice-command-meter" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <p className="studio-voice-command-status" role="status" aria-live="polite">
            {voice.error ||
              feedback ||
              (listening
                ? "Đang nghe. Bạn có thể nói tự nhiên bằng tiếng Việt."
                : "Bấm Giọng nói để ra lệnh.")}
          </p>
          <div className="studio-voice-command-examples" aria-label="Câu lệnh gợi ý">
            {suggestions.slice(0, 3).map((suggestion) => (
              <span key={suggestion}>“{suggestion}”</span>
            ))}
          </div>
          <p className="studio-voice-command-privacy">
            <ShieldCheck size={14} /> LIVENTO không lưu hoặc gửi transcript vào phiên. Trình duyệt
            có thể dùng nhà cung cấp nhận dạng riêng.
          </p>
        </section>
      )}
    </div>
  );
}
