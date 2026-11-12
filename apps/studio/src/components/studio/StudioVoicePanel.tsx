import { useEffect, useRef, useState } from "react";
import {
  AudioWaveform,
  Check,
  FileAudio,
  LoaderCircle,
  Mic2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import type { TTSVoiceProfile } from "../../types";

const maxReferenceBytes = 1024 * 1024;

type VoiceSource = "preset" | "cloned";

export function StudioVoicePanel({
  profiles,
  state,
  selectedID,
  canOperate,
  busyAction,
  onSelect,
  onRefresh,
  onCreate,
  onDelete,
}: {
  profiles: TTSVoiceProfile[];
  state: "idle" | "loading" | "ready" | "error";
  selectedID: string;
  canOperate: boolean;
  busyAction: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => void;
  onCreate: (input: {
    displayName: string;
    style: string;
    preset: boolean;
    referenceWAV?: Blob;
    idempotencyKey: string;
  }) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const attemptRef = useRef<{ signature: string; idempotencyKey: string } | null>(null);
  const [source, setSource] = useState<VoiceSource>("preset");
  const [displayName, setDisplayName] = useState("");
  const [style, setStyle] = useState("natural");
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [validation, setValidation] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selectedProfile = profiles.find((profile) => profile.id === selectedID) || null;
  const creating = busyAction === "tts-voice-profile-create";
  const deleting = busyAction === "tts-voice-profile-delete";
  const busy = creating || deleting;

  useEffect(() => {
    setConfirmDelete(false);
  }, [selectedID]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  function chooseReference(file?: File) {
    setValidation("");
    if (!file) {
      setReferenceFile(null);
      return;
    }
    const hasWAVExtension = file.name.toLowerCase().endsWith(".wav");
    const hasWAVType = ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave", ""].includes(
      file.type,
    );
    if (!hasWAVExtension || !hasWAVType) {
      setReferenceFile(null);
      setValidation("Chỉ nhận tệp WAV.");
      return;
    }
    if (file.size > maxReferenceBytes) {
      setReferenceFile(null);
      setValidation("Tệp WAV cần nhỏ hơn hoặc bằng 1 MB.");
      return;
    }
    setReferenceFile(file);
  }

  async function createProfile() {
    const name = displayName.trim();
    if (!name) {
      setValidation("Nhập tên để dễ nhận biết giọng này.");
      return;
    }
    if (source === "cloned" && !referenceFile) {
      setValidation("Chọn một tệp WAV rõ tiếng, dài tối đa 30 giây.");
      return;
    }
    setValidation("");
    const signature = [
      source,
      name,
      style,
      referenceFile?.name || "",
      referenceFile?.size || 0,
      referenceFile?.lastModified || 0,
    ].join("|");
    if (attemptRef.current?.signature !== signature) {
      attemptRef.current = {
        signature,
        idempotencyKey: `web-voice-profile-${crypto.randomUUID()}`,
      };
    }
    const created = await onCreate({
      displayName: name,
      style,
      preset: source === "preset",
      referenceWAV: source === "cloned" ? referenceFile || undefined : undefined,
      idempotencyKey: attemptRef.current.idempotencyKey,
    });
    if (!created) {
      setValidation(
        source === "cloned"
          ? "Chưa nhận được xác nhận tạo giọng. Không gửi lại ngay; quản trị viên nên kiểm tra trạng thái để tránh tạo trùng."
          : "Chưa thể tạo giọng. Vui lòng kiểm tra kết nối rồi thử lại.",
      );
      return;
    }
    setDisplayName("");
    setReferenceFile(null);
    attemptRef.current = null;
    if (fileRef.current) fileRef.current.value = "";
    if (detailsRef.current) detailsRef.current.open = false;
  }

  async function removeSelected() {
    if (!selectedProfile) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (await onDelete(selectedProfile.id)) setConfirmDelete(false);
  }

  return (
    <section
      className="studio-voice-panel"
      aria-labelledby="studio-voice-title"
      aria-busy={state === "loading" || busy}
    >
      <header>
        <span className="studio-voice-icon">
          <Mic2 size={17} />
        </span>
        <div>
          <strong id="studio-voice-title">Giọng người dẫn</strong>
          <small>Dùng cho lời dẫn và trả lời trực tiếp</small>
        </div>
        <button
          type="button"
          className="studio-icon-button"
          aria-label="Tải lại danh sách giọng"
          title="Tải lại danh sách giọng"
          onClick={onRefresh}
          disabled={state === "loading" || busy}
        >
          <RefreshCw className={state === "loading" ? "studio-spin" : ""} size={15} />
        </button>
      </header>

      <label className="studio-voice-select">
        <span>Giọng đang dùng</span>
        <select
          value={selectedProfile?.id || ""}
          onChange={(event) => onSelect(event.target.value)}
          disabled={state === "loading" || busy}
        >
          <option value="">Giọng mặc định của người dẫn</option>
          {profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.display_name} · {voiceKindLabel(profile)}
            </option>
          ))}
        </select>
      </label>

      {state === "loading" && (
        <p className="studio-voice-status" role="status">
          <LoaderCircle className="studio-spin" size={15} /> Đang tải giọng của không gian làm
          việc...
        </p>
      )}
      {state === "error" && (
        <p className="studio-voice-status is-error" role="alert">
          Không tải được danh sách. Giọng mặc định vẫn có thể dùng.
        </p>
      )}
      {state === "ready" && profiles.length === 0 && (
        <p className="studio-voice-status">
          <AudioWaveform size={15} /> Chưa có giọng riêng. Bạn có thể giữ giọng mặc định.
        </p>
      )}

      <details ref={detailsRef} className="studio-voice-create" onToggle={() => setValidation("")}>
        <summary>
          <AudioWaveform size={15} /> Thêm giọng
        </summary>
        <div className="studio-voice-create-fields">
          <label>
            <span>Tên giọng</span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={128}
              placeholder="Ví dụ: Giọng tư vấn chính"
              disabled={!canOperate || creating}
            />
          </label>
          <label>
            <span>Phong cách nói</span>
            <select
              value={style}
              onChange={(event) => setStyle(event.target.value)}
              disabled={!canOperate || creating}
            >
              <option value="natural">Tự nhiên</option>
              <option value="energetic">Năng động</option>
              <option value="trusted">Tin cậy</option>
              <option value="warm">Ấm áp</option>
            </select>
          </label>

          <div className="studio-voice-source" role="radiogroup" aria-label="Nguồn giọng">
            <button
              type="button"
              role="radio"
              aria-checked={source === "preset"}
              className={source === "preset" ? "is-active" : ""}
              onClick={() => {
                setSource("preset");
                setValidation("");
              }}
              disabled={!canOperate || creating}
            >
              <Check size={14} /> Giọng mẫu
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={source === "cloned"}
              className={source === "cloned" ? "is-active" : ""}
              onClick={() => {
                setSource("cloned");
                setValidation("");
              }}
              disabled={!canOperate || creating}
            >
              <FileAudio size={14} /> Tạo từ audio
            </button>
          </div>

          {source === "cloned" && (
            <label className="studio-voice-upload">
              <input
                ref={fileRef}
                type="file"
                accept=".wav,audio/wav,audio/x-wav"
                onChange={(event) => chooseReference(event.target.files?.[0])}
                disabled={!canOperate || creating}
              />
              <span>
                <Upload size={15} />
                <strong>{referenceFile?.name || "Chọn tệp WAV"}</strong>
                <small>Rõ tiếng, tối đa 30 giây và 1 MB</small>
              </span>
            </label>
          )}

          {validation && (
            <p className="studio-voice-validation" role="alert">
              {validation}
            </p>
          )}
          <button
            type="button"
            className="studio-primary-button"
            onClick={() => void createProfile()}
            disabled={
              !canOperate ||
              creating ||
              !displayName.trim() ||
              (source === "cloned" && !referenceFile)
            }
          >
            {creating ? (
              <LoaderCircle className="studio-spin" size={15} />
            ) : (
              <AudioWaveform size={15} />
            )}{" "}
            Tạo và chọn giọng
          </button>
        </div>
      </details>

      {selectedProfile && canOperate && (
        <button
          type="button"
          className={`studio-voice-delete${confirmDelete ? " is-confirming" : ""}`}
          onClick={() => void removeSelected()}
          disabled={deleting}
        >
          {deleting ? <LoaderCircle className="studio-spin" size={14} /> : <Trash2 size={14} />}
          {confirmDelete ? `Xác nhận xóa “${selectedProfile.display_name}”` : "Xóa giọng đang chọn"}
        </button>
      )}
    </section>
  );
}

function voiceKindLabel(profile: TTSVoiceProfile) {
  return profile.profile_kind === "cloned" ? "Giọng riêng" : "Giọng mẫu";
}
