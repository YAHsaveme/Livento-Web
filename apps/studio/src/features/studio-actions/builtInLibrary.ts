import type { Artifact, SessionAssetAttachment } from "../../types.ts";
import { findDuplicateArtifact } from "./sessionObjects.ts";

// The free pictures, stickers and music shipped in public/library. They are not precached by the
// service worker: the browser fetches one when a person picks it, and it then goes through the
// ordinary media upload like a file the person chose themselves.

export type LibraryKind = "background" | "overlay" | "sticker" | "music";
// The shape of the stream a picture was made for. Absent means portrait, which is what the first
// pictures were. A square stream uses the portrait pictures (they are cropped to fit).
export type LibraryOrientation = "portrait" | "landscape";

export interface LibraryItem {
  id: string;
  kind: LibraryKind;
  title: string;
  // Path under /library/, e.g. "backgrounds/peach-bokeh.webp".
  file: string;
  // Backgrounds and overlays only.
  orientation?: LibraryOrientation;
  // Music only.
  mood?: string;
  duration_sec?: number;
  credit?: string;
}

export const LIBRARY_BASE = "/library/";
export const LIBRARY_MANIFEST_URL = `${LIBRARY_BASE}manifest.json`;

export const LIBRARY_IN_USE_MESSAGE = "Mục này đã có trong phiên. Hãy chọn mục khác.";
export const LIBRARY_UPLOAD_FAILED_MESSAGE =
  "Chưa tải được mục này lên. Xem thông báo lỗi ở góc màn hình rồi thử lại.";
export const LIBRARY_ATTACH_FAILED_MESSAGE =
  "Chưa thêm được mục này vào phiên. Xem thông báo lỗi ở góc màn hình rồi thử lại.";
export const LIBRARY_UNAVAILABLE_MESSAGE =
  "Không tải được mục này từ thư viện. Kiểm tra mạng rồi thử lại.";

const KIND_DIRECTORY: Record<LibraryKind, string> = {
  background: "backgrounds",
  overlay: "overlays",
  sticker: "stickers",
  music: "music",
};
const KIND_EXTENSIONS: Record<LibraryKind, string[]> = {
  background: ["webp", "jpg", "png"],
  overlay: ["png", "webp"],
  sticker: ["png", "webp"],
  music: ["mp3"],
};
const MIME_BY_EXTENSION: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  mp3: "audio/mpeg",
};
const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const FILE_PATTERN = /^([a-z]+)\/[a-z0-9][a-z0-9-]*\.([a-z0-9]+)$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const extensionOf = (file: string) => file.slice(file.lastIndexOf(".") + 1);

function parseItem(entry: unknown, where: string): LibraryItem {
  if (!isRecord(entry)) throw new Error(`${where} must be an object`);
  const id = text(entry.id);
  if (!ID_PATTERN.test(id)) throw new Error(`${where}.id must be lowercase letters, digits, "-"`);
  const kind = text(entry.kind);
  if (!(kind in KIND_DIRECTORY)) throw new Error(`${where}.kind "${kind}" is not supported`);
  const itemKind = kind as LibraryKind;
  const title = text(entry.title);
  if (!title) throw new Error(`${where}.title is required`);
  const file = text(entry.file);
  const match = FILE_PATTERN.exec(file);
  if (!match || match[1] !== KIND_DIRECTORY[itemKind])
    throw new Error(`${where}.file must be a plain path under ${KIND_DIRECTORY[itemKind]}/`);
  if (!KIND_EXTENSIONS[itemKind].includes(match[2]))
    throw new Error(`${where}.file extension .${match[2]} is not allowed for ${itemKind}`);
  const item: LibraryItem = { id, kind: itemKind, title, file };
  const orientation = text(entry.orientation);
  if (orientation) {
    if (itemKind !== "background" && itemKind !== "overlay")
      throw new Error(`${where}.orientation only applies to backgrounds and overlays`);
    if (orientation !== "portrait" && orientation !== "landscape")
      throw new Error(`${where}.orientation must be "portrait" or "landscape"`);
    item.orientation = orientation;
  }
  if (itemKind !== "music") return item;
  const duration = entry.duration_sec;
  if (typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0)
    throw new Error(`${where}.duration_sec must be a positive number`);
  const mood = text(entry.mood);
  const credit = text(entry.credit);
  if (!mood || !credit) throw new Error(`${where} needs mood and credit`);
  return { ...item, mood, duration_sec: duration, credit };
}

export function parseLibraryManifest(raw: unknown): LibraryItem[] {
  if (!isRecord(raw) || !Array.isArray(raw.items))
    throw new Error("Library manifest needs an items array");
  const seen = new Set<string>();
  return raw.items.map((entry, index) => {
    const item = parseItem(entry, `items[${index}]`);
    if (seen.has(item.id)) throw new Error(`Duplicate library id "${item.id}"`);
    seen.add(item.id);
    return item;
  });
}

export type FetchLike = (url: string) => Promise<Response>;
const browserFetch: FetchLike = (url) => fetch(url);

export async function loadLibraryManifest(fetchImpl: FetchLike = browserFetch) {
  const response = await fetchImpl(LIBRARY_MANIFEST_URL);
  if (!response.ok) throw new Error(`Library manifest answered ${response.status}`);
  return parseLibraryManifest(await response.json());
}

export const itemsOfKind = (items: readonly LibraryItem[], kind: LibraryKind) =>
  items.filter((item) => item.kind === kind);

// The pictures made for the stream's shape: landscape ones for a landscape stream, portrait ones for
// the others.
export const itemsForShape = (
  items: readonly LibraryItem[],
  kind: LibraryKind,
  format: "portrait" | "landscape" | "square",
) =>
  itemsOfKind(items, kind).filter(
    (item) =>
      (item.orientation ?? "portrait") === (format === "landscape" ? "landscape" : "portrait"),
  );

export const libraryUrl = (item: Pick<LibraryItem, "file">) => `${LIBRARY_BASE}${item.file}`;

// The name every upload of this item gets; it is how an earlier upload is found again.
export const libraryFileName = (item: Pick<LibraryItem, "id" | "file">) =>
  `library-${item.id}.${extensionOf(item.file)}`;

export function formatDuration(seconds: number) {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// The MIME type comes from the extension: a static server may send none, or a wrong one.
export async function fetchLibraryFile(
  item: Pick<LibraryItem, "id" | "file">,
  fetchImpl: FetchLike = browserFetch,
) {
  const response = await fetchImpl(libraryUrl(item));
  if (!response.ok) throw new Error(`${item.file} answered ${response.status}`);
  // A missing file can fall through to the app's index.html with status 200.
  if ((response.headers.get("content-type") ?? "").startsWith("text/"))
    throw new Error(`${item.file} came back as a page, not a file`);
  const blob = await response.blob();
  if (blob.size === 0) throw new Error(`${item.file} is empty`);
  return new File([blob], libraryFileName(item), {
    type: MIME_BY_EXTENSION[extensionOf(item.file)],
  });
}

// An earlier upload of this item in the workspace library, among the usable artifacts of its type.
export function findLibraryArtifact(usableMedia: readonly Artifact[], item: LibraryItem) {
  const name = libraryFileName(item);
  return usableMedia.find((artifact) => artifact.metadata?.file_name === name);
}

export function isLibraryItemInUse(
  assets: readonly SessionAssetAttachment[],
  usableMedia: readonly Artifact[],
  item: LibraryItem,
) {
  const existing = findLibraryArtifact(usableMedia, item);
  return Boolean(existing && findDuplicateArtifact(assets, existing));
}

// What the slots show instead of "library-peach-bokeh.webp" for an artifact that came from here.
export function libraryDisplayName(fileName: unknown, items: readonly LibraryItem[]) {
  return items.find((item) => libraryFileName(item) === fileName)?.title;
}

export type LibraryPick =
  | { status: "ready"; artifact: Artifact }
  | { status: "in-use" }
  | { status: "unavailable" }
  | { status: "upload-failed" };

// One artifact is attached to a session once, and the workspace library may already hold this
// item from an earlier pick: reuse that artifact instead of uploading the file again.
export async function resolveLibraryPick({
  item,
  usableMedia,
  assets,
  upload,
  fetchFile = fetchLibraryFile,
}: {
  item: LibraryItem;
  usableMedia: readonly Artifact[];
  assets: readonly SessionAssetAttachment[];
  upload: (file: File) => Promise<Artifact | null>;
  fetchFile?: (item: LibraryItem) => Promise<File>;
}): Promise<LibraryPick> {
  const existing = findLibraryArtifact(usableMedia, item);
  if (existing) {
    return findDuplicateArtifact(assets, existing)
      ? { status: "in-use" }
      : { status: "ready", artifact: existing };
  }
  let file: File;
  try {
    file = await fetchFile(item);
  } catch {
    return { status: "unavailable" };
  }
  const artifact = await upload(file);
  return artifact ? { status: "ready", artifact } : { status: "upload-failed" };
}

// The note under a pick that did not go ahead. The toast names the cause; this note makes sure the
// failure is also visible at the control that was used.
export function libraryPickMessage(
  pick: Exclude<LibraryPick, { status: "ready" }>,
  inUseMessage = LIBRARY_IN_USE_MESSAGE,
) {
  if (pick.status === "in-use") return inUseMessage;
  return pick.status === "unavailable"
    ? LIBRARY_UNAVAILABLE_MESSAGE
    : LIBRARY_UPLOAD_FAILED_MESSAGE;
}
