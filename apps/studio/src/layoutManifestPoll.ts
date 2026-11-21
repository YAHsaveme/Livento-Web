// The egress layout page re-reads its manifest while it is on air, so a placement, a background, a
// sticker or the music volume changed in Studio reaches viewers without restarting the stream.
export const MANIFEST_POLL_MS = 2000;

type PolledAsset = { attachment_id: string; url: string };
type PolledManifest = {
  assets?: PolledAsset[];
  media_sources?: unknown;
  overlay_token?: string;
};

// Signed asset URLs and LiveKit tokens are minted per request: comparing them would make every poll
// look like a change, reloading images and reconnecting media. An asset is "the same" when its id
// and everything but its URL match, and then the page keeps the object it already has.
const assetKey = (asset: PolledAsset) => JSON.stringify({ ...asset, url: undefined });
const manifestKey = (manifest: PolledManifest) =>
  JSON.stringify({
    ...manifest,
    assets: (manifest.assets ?? []).map(assetKey),
    media_sources: undefined,
    overlay_token: undefined,
  });

export function mergePolledManifest<T extends PolledManifest>(prev: T | null, next: T): T | null {
  if (!prev) return prev;
  const known = new Map((prev.assets ?? []).map((asset) => [asset.attachment_id, asset]));
  const assets = next.assets?.map((asset) => {
    const before = known.get(asset.attachment_id);
    return before && assetKey(before) === assetKey(asset) ? before : asset;
  });
  if (manifestKey(prev) === manifestKey(next)) return prev;
  return {
    ...next,
    assets,
    media_sources: prev.media_sources,
    overlay_token: prev.overlay_token || next.overlay_token,
  };
}
