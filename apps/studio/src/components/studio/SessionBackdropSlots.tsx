import { useRef, useState } from "react";
import { ImagePlus, Images, Library, Monitor, Smartphone, Square, Trash2 } from "lucide-react";
import type { Artifact, SessionAssetAttachment, SessionAssetRole } from "../../types";
import { studioCanvasFormats, type StudioCanvasFormat } from "../../studio/studioComposition";
import {
  isLibraryItemInUse,
  LIBRARY_ATTACH_FAILED_MESSAGE,
  itemsForShape,
  libraryDisplayName,
  libraryPickMessage,
  resolveLibraryPick,
  type LibraryItem,
} from "../../features/studio-actions/builtInLibrary";
import {
  BACKDROP_IMAGE_ACCEPT,
  backdropImageName,
  clearBackdrop,
  currentAttachment,
  isBackdropImage,
  libraryImages,
  replaceBackdrop,
  type BackdropRole,
} from "../../features/studio-actions/sessionBackdrop";
import { BuiltInImageGrid, useBuiltInLibrary } from "./BuiltInLibrary";

const FORMAT_ICONS = { portrait: Smartphone, landscape: Monitor, square: Square } as const;

// `builtIn`: the slot also offers the free pictures shipped with the app, made for the stream's shape.
const slots = (format: StudioCanvasFormat) => {
  const shape = studioCanvasFormats.find((item) => item.id === format);
  const ratio = shape?.aspectRatio.replace(" / ", ":") ?? "9:16";
  const orientation = format === "landscape" ? "ngang" : format === "square" ? "vuông" : "dọc";
  return [
    {
      role: "background" as const,
      title: "Hình nền",
      hint: `Ảnh nằm phía sau người dẫn, nên dùng ảnh ${orientation} ${ratio}.`,
      empty: "Chưa có hình nền, phiên dùng nền mặc định của LIVENTO.",
      builtIn: { kind: "background" as const, label: "Hình nền có sẵn của LIVENTO", noun: "nền" },
    },
    {
      role: "overlay" as const,
      title: "Lớp phủ",
      hint: `Ảnh PNG nền trong suốt, khổ ${orientation} ${ratio}, nằm phía trước người dẫn (ví dụ khung viền, mặt bàn).`,
      empty: "Chưa có lớp phủ.",
      builtIn: { kind: "overlay" as const, label: "Lớp phủ có sẵn của LIVENTO", noun: "lớp phủ" },
    },
  ];
};

// Optional pictures for the live frame: one behind the host, one in front. Reuses the media upload,
// attach and detach handlers; nothing here touches video, music or the timeline.
export function SessionBackdropSlots({
  mediaLibrary,
  sessionAssets,
  editable,
  busy,
  onUpload,
  onAttach,
  onDetach,
  canvasFormat = "portrait",
  onChangeFormat,
}: {
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  editable: boolean;
  busy: boolean;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (artifact: Artifact, role: SessionAssetRole) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
  canvasFormat?: StudioCanvasFormat;
  // Given only while the shape can still change (before the session starts preparing).
  onChangeFormat?: (format: StudioCanvasFormat) => void;
}) {
  const shown = slots(canvasFormat);
  if (!editable && !shown.some((slot) => currentAttachment(sessionAssets, slot.role))) return null;
  return (
    <section className="session-backdrop" aria-label="Hình nền và lớp phủ">
      {onChangeFormat && (
        <div className="studio-canvas-toolbar" aria-label="Chọn tỷ lệ khung phát">
          <div>
            <strong>Khung phát</strong>
            <small>Dọc cho TikTok/Reels, ngang cho YouTube/Facebook</small>
          </div>
          <div role="radiogroup" aria-label="Tỷ lệ màn hình">
            {studioCanvasFormats.map((format) => {
              const Icon = FORMAT_ICONS[format.id];
              return (
                <button
                  key={format.id}
                  type="button"
                  role="radio"
                  aria-checked={canvasFormat === format.id}
                  className={canvasFormat === format.id ? "is-active" : ""}
                  onClick={() => onChangeFormat(format.id)}
                  disabled={busy}
                  title={format.detail}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{format.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="session-backdrop-head">
        <strong>Hình nền và lớp phủ</strong>
        <small>Không bắt buộc. Bỏ trống thì phiên dùng nền mặc định.</small>
      </div>
      {shown.map((slot) => (
        <BackdropSlot
          key={slot.role}
          {...slot}
          images={libraryImages(mediaLibrary)}
          sessionAssets={sessionAssets}
          editable={editable}
          busy={busy}
          canvasFormat={canvasFormat}
          onUpload={onUpload}
          onAttach={onAttach}
          onDetach={onDetach}
        />
      ))}
    </section>
  );
}

function BackdropSlot({
  role,
  title,
  hint,
  empty,
  builtIn,
  images,
  sessionAssets,
  editable,
  busy,
  canvasFormat,
  onUpload,
  onAttach,
  onDetach,
}: {
  role: BackdropRole;
  title: string;
  hint: string;
  empty: string;
  builtIn?: { kind: "background" | "overlay"; label: string; noun: string };
  images: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  editable: boolean;
  busy: boolean;
  canvasFormat: StudioCanvasFormat;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (artifact: Artifact, role: SessionAssetRole) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const library = useBuiltInLibrary();
  const current = currentAttachment(sessionAssets, role);
  const disabled = busy || working;

  async function run(action: () => Promise<boolean | void>) {
    setWorking(true);
    setError("");
    try {
      if ((await action()) === false) setError("Chưa áp dụng được thay đổi. Hãy thử lại.");
    } finally {
      setWorking(false);
    }
  }

  const choose = (artifact: Artifact) => {
    setPicking(false);
    return run(() => replaceBackdrop(sessionAssets, role, artifact, { onAttach, onDetach }));
  };

  // A built-in picture is uploaded like one the person chose, unless the workspace already has it.
  const chooseBuiltIn = (item: LibraryItem) =>
    run(async () => {
      const pick = await resolveLibraryPick({
        item,
        usableMedia: images,
        assets: sessionAssets,
        upload: onUpload,
      });
      if (pick.status !== "ready") return setError(libraryPickMessage(pick));
      if (await replaceBackdrop(sessionAssets, role, pick.artifact, { onAttach, onDetach }))
        setBrowsing(false);
      else setError(LIBRARY_ATTACH_FAILED_MESSAGE);
    });

  async function upload(file?: File) {
    if (!file) return;
    if (!isBackdropImage(file)) {
      setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
      return;
    }
    await run(async () => {
      const artifact = await onUpload(file);
      if (artifact) return replaceBackdrop(sessionAssets, role, artifact, { onAttach, onDetach });
    });
  }

  return (
    <div className="session-backdrop-slot" data-role={role}>
      <div className={`session-backdrop-preview is-${role}`}>
        {current?.artifact?.url ? (
          <img src={current.artifact.url} alt={`Ảnh đang dùng cho ${title.toLowerCase()}`} />
        ) : (
          <span aria-hidden="true">
            <Images size={20} />
          </span>
        )}
      </div>
      <div className="session-backdrop-body">
        <strong>{title}</strong>
        <small>{hint}</small>
        <small className="session-backdrop-state">
          {current
            ? (libraryDisplayName(current.artifact?.metadata?.file_name, library.items) ??
              backdropImageName(current.artifact))
            : empty}
        </small>
        {editable && (
          <div className="session-backdrop-actions">
            {builtIn && (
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
            )}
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
              <Images size={15} /> Chọn từ thư viện
            </button>
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => inputRef.current?.click()}
              disabled={disabled}
            >
              <ImagePlus size={15} /> Tải ảnh lên
            </button>
            {current && (
              <button
                type="button"
                className="session-backdrop-remove"
                onClick={() => void run(() => clearBackdrop(sessionAssets, role, onDetach))}
                disabled={disabled}
                aria-label={`Gỡ ${title.toLowerCase()}`}
              >
                <Trash2 size={15} /> Gỡ
              </button>
            )}
          </div>
        )}
        {error && (
          <small className="session-backdrop-error" role="alert">
            {error}
          </small>
        )}
        {editable && builtIn && browsing && (
          <BuiltInImageGrid
            label={builtIn.label}
            noun={builtIn.noun}
            items={itemsForShape(library.items, builtIn.kind, canvasFormat)}
            status={library.status}
            disabled={disabled}
            isInUse={(item) => isLibraryItemInUse(sessionAssets, images, item)}
            onRetry={library.retry}
            onPick={(item) => void chooseBuiltIn(item)}
          />
        )}
        {editable && picking && (
          <div
            className="session-backdrop-picker"
            role="group"
            aria-label={`Ảnh có sẵn cho ${title.toLowerCase()}`}
          >
            {images.length === 0 && <small>Chưa có ảnh nào trong thư viện. Hãy tải ảnh lên.</small>}
            {images.map((artifact) => (
              <button
                type="button"
                key={artifact.id}
                aria-pressed={current?.artifact_id === artifact.id}
                aria-label={`Dùng ${backdropImageName(artifact)}`}
                onClick={() => void choose(artifact)}
                disabled={disabled}
              >
                <img src={artifact.url} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
        <input
          ref={inputRef}
          className="studio-file-input"
          type="file"
          accept={BACKDROP_IMAGE_ACCEPT}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            void upload(event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </div>
    </div>
  );
}
