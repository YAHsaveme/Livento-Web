// The egress layout page re-reads its manifest while it is on air, so a placement, a background, a
// sticker or the music volume changed in Studio reaches viewers without restarting the stream.
export const MANIFEST_POLL_MS = 2000;

type PolledAsset = { attachment_id: string; type: string; url: string };
type PolledManifest = {
  assets?: PolledAsset[];
  media_sources?: unknown;
  overlay_token?: string;
};

// Signed asset URLs and LiveKit tokens are minted per request. Ignore them when comparing manifests
// and keep the current URL for the same attachment and media type so edits don't reload it.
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
  if (manifestKey(prev) === manifestKey(next)) return prev;
  const known = new Map((prev.assets ?? []).map((asset) => [asset.attachment_id, asset]));
  const assets = next.assets?.map((asset) => {
    const before = known.get(asset.attachment_id);
    if (!before || before.type !== asset.type) return asset;
    return assetKey(before) === assetKey(asset) ? before : { ...asset, url: before.url };
  });
  return {
    ...next,
    assets,
    media_sources: prev.media_sources,
    overlay_token: prev.overlay_token || next.overlay_token,
  };
}
