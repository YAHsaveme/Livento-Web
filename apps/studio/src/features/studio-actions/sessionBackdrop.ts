import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
} from "../../types";
import { parseOverlayKind } from "../../studio/stageLayout.ts";

// The two image slots of "Bước 2": a picture behind the host and a transparent PNG in front of it.
export type BackdropRole = Extract<SessionAssetRole, "background" | "overlay">;
// Every role that holds one attachment at a time from the UI (the background music slot too).
export type SlotRole = BackdropRole | Extract<SessionAssetRole, "audio_track">;

export const BACKDROP_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const BACKDROP_IMAGE_ACCEPT = BACKDROP_IMAGE_TYPES.join(",");

type AttachHandler = (
  artifact: Artifact,
  role: SessionAssetRole,
  playback?: PlaybackConfig,
) => Promise<boolean>;
type DetachHandler = (attachmentID: string) => Promise<boolean>;

// Stickers and extra pictures are overlay attachments too, but belong to the stage editor; the
// "Lớp phủ" slot only owns the full-frame overlay.
export function isFlatOverlay(item: SessionAssetAttachment) {
  return parseOverlayKind(item.playback_config?.layout?.kind) === "overlay";
}

// An attachment can sit in the list twice when a refresh lands while an attach is being appended;
// detaching the same id twice makes the server answer "not found", so each id is listed once.
export function attachmentsForRole(assets: SessionAssetAttachment[], role: SlotRole) {
  const seen = new Set<string>();
  return assets.filter((item) => {
    if (item.role !== role || (role === "overlay" && !isFlatOverlay(item))) return false;
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

// The egress layout page draws the last attachment of a role as the background, so the slot shows it too.
export function currentAttachment(assets: SessionAssetAttachment[], role: SlotRole) {
  return attachmentsForRole(assets, role).at(-1);
}

export function isBackdropImage(file: Pick<File, "type">) {
  return BACKDROP_IMAGE_TYPES.includes(file.type);
}

// The session-asset API returns each artifact with its plain storage URL, which a private bucket
// refuses to serve to a browser; the workspace library lists the same artifacts with short-lived
// signed URLs. Show the signed one whenever the library has it.
export function withSignedArtifactUrls(
  assets: SessionAssetAttachment[],
  library: readonly Artifact[],
): SessionAssetAttachment[] {
  const signed = new Map(library.map((item) => [item.id, item]));
  return assets.map((item) => {
    const fresh = signed.get(item.artifact_id);
    return fresh?.url && item.artifact
      ? { ...item, artifact: { ...item.artifact, url: fresh.url } }
      : item;
  });
}

export function libraryImages(media: Artifact[]) {
  return media.filter(
    (item) =>
      item.type === "image" && Boolean(item.url) && !["failed", "archived"].includes(item.status),
  );
}

export function backdropImageName(artifact?: Artifact) {
  const name = artifact?.metadata?.file_name;
  return typeof name === "string" && name.trim() ? name : "Ảnh đã chọn";
}

async function detachAll(list: SessionAssetAttachment[], onDetach: DetachHandler) {
  for (const item of list) if (!(await onDetach(item.id))) return false;
  return true;
}

// One attachment per role from this UI. The new image is attached first so a failed attach leaves the
// old one in place; only then are the previous attachments of that role detached.
export async function replaceBackdrop(
  assets: SessionAssetAttachment[],
  role: SlotRole,
  artifact: Artifact,
  { onAttach, onDetach }: { onAttach: AttachHandler; onDetach: DetachHandler },
) {
  const previous = attachmentsForRole(assets, role);
  if (previous.length === 1 && previous[0].artifact_id === artifact.id) return true;
  if (!(await onAttach(artifact, role))) return false;
  return detachAll(previous, onDetach);
}

// Old sessions can carry several attachments of one role; clearing the slot removes all of them.
export function clearBackdrop(
  assets: SessionAssetAttachment[],
  role: SlotRole,
  onDetach: DetachHandler,
) {
  return detachAll(attachmentsForRole(assets, role), onDetach);
}
