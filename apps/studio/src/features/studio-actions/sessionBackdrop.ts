import type { Artifact, SessionAssetAttachment, SessionAssetRole } from "../../types";

// The two image slots of "Bước 2": a picture behind the host and a transparent PNG in front of it.
export type BackdropRole = Extract<SessionAssetRole, "background" | "overlay">;

export const BACKDROP_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const BACKDROP_IMAGE_ACCEPT = BACKDROP_IMAGE_TYPES.join(",");

type AttachHandler = (artifact: Artifact, role: SessionAssetRole) => Promise<boolean>;
type DetachHandler = (attachmentID: string) => Promise<boolean>;

export function attachmentsForRole(assets: SessionAssetAttachment[], role: BackdropRole) {
  return assets.filter((item) => item.role === role);
}

// The egress layout page draws the last attachment of a role as the background, so the slot shows it too.
export function currentAttachment(assets: SessionAssetAttachment[], role: BackdropRole) {
  return attachmentsForRole(assets, role).at(-1);
}

export function isBackdropImage(file: Pick<File, "type">) {
  return BACKDROP_IMAGE_TYPES.includes(file.type);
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
  role: BackdropRole,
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
  role: BackdropRole,
  onDetach: DetachHandler,
) {
  return detachAll(attachmentsForRole(assets, role), onDetach);
}
