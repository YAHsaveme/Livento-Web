import { useRef, useState } from "react";
import { ImagePlus, Images, Library, Sticker } from "lucide-react";
import type { Artifact, SessionAssetAttachment } from "../../types";
import {
  isLibraryItemInUse,
  LIBRARY_ATTACH_FAILED_MESSAGE,
  itemsOfKind,
  libraryPickMessage,
  resolveLibraryPick,
  type LibraryItem,
} from "../../features/studio-actions/builtInLibrary";
import {
  BACKDROP_IMAGE_ACCEPT,
  backdropImageName,
  isBackdropImage,
  libraryImages,
} from "../../features/studio-actions/sessionBackdrop";
import {
  DUPLICATE_PICTURE_MESSAGE,
  findDuplicateArtifact,
} from "../../features/studio-actions/sessionObjects";
import { BuiltInImageGrid, useBuiltInLibrary } from "./BuiltInLibrary";

const ADD_FAILED_MESSAGE = "Chưa thêm được ảnh vào khung. Hãy thử lại.";

export type PictureKind = "sticker" | "image";

const KINDS: { kind: PictureKind; label: string; icon: typeof Sticker; hint: string }[] = [
  {
    kind: "sticker",
    label: "Thêm sticker",
    icon: Sticker,
    hint: "Ảnh PNG nền trong suốt, cỡ nhỏ (ví dụ nhãn giảm giá, biểu tượng).",
  },
  {
    kind: "image",
    label: "Thêm ảnh",
    icon: ImagePlus,
    hint: "Ảnh chèn thêm lên khung (ví dụ ảnh sản phẩm), cỡ lớn hơn.",
  },
];

// Adds pictures to the live frame. Each one is an overlay attachment with its own placement; the
// editor above then moves, resizes and rotates it. One picture can be on a session once.
export function StickerPanel({
  mediaLibrary,
  sessionAssets,
  editable,
  busy,
  onUpload,
  onAdd,
}: {
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  editable: boolean;
  busy: boolean;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAdd: (artifact: Artifact, kind: PictureKind) => Promise<boolean>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<PictureKind>("sticker");
  const [picking, setPicking] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const library = useBuiltInLibrary();
  const disabled = busy || working;
  const images = libraryImages(mediaLibrary);

  async function add(artifact: Artifact) {
    if (findDuplicateArtifact(sessionAssets, artifact)) {
      setError(DUPLICATE_PICTURE_MESSAGE);
      return;
    }
    setError("");
    setPicking(false);
    setWorking(true);
    try {
      if (!(await onAdd(artifact, kind))) setError(ADD_FAILED_MESSAGE);
    } finally {
      setWorking(false);
    }
  }

  // A built-in sticker is uploaded like one the person chose, unless the workspace already has it.
  async function addBuiltIn(item: LibraryItem) {
    setError("");
    setWorking(true);
    try {
      const pick = await resolveLibraryPick({
        item,
        usableMedia: images,
        assets: sessionAssets,
        upload: onUpload,
      });
      if (pick.status !== "ready") {
        setError(libraryPickMessage(pick, DUPLICATE_PICTURE_MESSAGE));
        return;
      }
      if (await onAdd(pick.artifact, "sticker")) setBrowsing(false);
      else setError(LIBRARY_ATTACH_FAILED_MESSAGE);
    } finally {
      setWorking(false);
    }
  }

  async function upload(file?: File) {
    if (!file) return;
    if (!isBackdropImage(file)) {
      setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
      return;
    }
    setError("");
    setWorking(true);
    try {
      const artifact = await onUpload(file);
      if (artifact && !(await onAdd(artifact, kind))) setError(ADD_FAILED_MESSAGE);
    } finally {
      setWorking(false);
    }
  }

  if (!editable) return null;
  return (
    <div className="stage-pictures" role="group" aria-label="Ảnh và sticker trên khung">
      <div className="stage-pictures-head">
        <strong>Ảnh và sticker</strong>
        <small>{KINDS.find((item) => item.kind === kind)?.hint}</small>
      </div>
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
        {KINDS.map(({ kind: option, label, icon: Icon }) => (
          <button
            key={option}
            type="button"
            className="studio-secondary-button"
            aria-expanded={picking && kind === option}
            onClick={() => {
              setKind(option);
              setBrowsing(false);
              setPicking(kind !== option || !picking);
            }}
            disabled={disabled}
          >
            <Icon size={15} aria-hidden="true" /> {label}
          </button>
        ))}
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          <ImagePlus size={15} aria-hidden="true" /> Tải ảnh lên
        </button>
      </div>
      {error && (
        <small className="session-backdrop-error" role="alert">
          {error}
        </small>
      )}
      {browsing && (
        <BuiltInImageGrid
          label="Sticker có sẵn của LIVENTO"
          noun="sticker"
          items={itemsOfKind(library.items, "sticker")}
          status={library.status}
          disabled={disabled}
          isInUse={(item) => isLibraryItemInUse(sessionAssets, images, item)}
          onRetry={library.retry}
          onPick={(item) => void addBuiltIn(item)}
        />
      )}
      {picking && (
        <div
          className="session-backdrop-picker"
          role="group"
          aria-label="Ảnh có sẵn trong thư viện"
        >
          {images.length === 0 && <small>Chưa có ảnh nào trong thư viện. Hãy tải ảnh lên.</small>}
          {images.map((artifact) => (
            <button
              type="button"
              key={artifact.id}
              aria-label={`Dùng ${backdropImageName(artifact)}`}
              onClick={() => void add(artifact)}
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
        data-testid="picture-upload"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
    </div>
  );
}
