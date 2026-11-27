import assert from "node:assert/strict";
import { test } from "node:test";
import { mergePolledManifest } from "../src/layoutManifestPoll.ts";

const asset = (id: string, url: string, volume = 0.36) => ({
  attachment_id: id,
  url,
  type: "audio",
  role: "audio_track",
  playback: { volume },
});
const manifest = <T extends ReturnType<typeof asset>>(assets: T[], extra: object = {}) => ({
  title: "t",
  assets,
  media_sources: [{ token: "a" }],
  overlay_token: "o1",
  ...extra,
});

test("a poll that only re-signs URLs and tokens keeps the very same manifest", () => {
  const prev = manifest([asset("a1", "https://x/1?sig=1")]);
  const assets = [asset("a1", "https://x/1?sig=2")];
  assert.equal(mergePolledManifest(prev, manifest(assets)), prev);
  const next = manifest(assets, {
    media_sources: [{ token: "b" }],
    overlay_token: "o2",
  });
  assert.equal(mergePolledManifest(prev, next), prev);
});

test("a fit-only change applies the new fit and keeps the existing URL", () => {
  const fit = { mode: "cover", zoom: 1, focus_x_pct: 50, focus_y_pct: 50 };
  const before = {
    ...asset("a1", "u1"),
    type: "video",
    role: "background",
    playback: { volume: 0, fit },
  };
  const prev = manifest([before]);
  const next = manifest([
    { ...before, url: "u1x", playback: { ...before.playback, fit: { ...fit, mode: "contain" } } },
  ]);
  const merged = mergePolledManifest(prev, next);
  assert.deepEqual(merged?.assets?.[0], { ...next.assets[0], url: before.url });
});

test("a placement change applies the new layout and keeps the existing URL", () => {
  const layout = { x_pct: 50, y_pct: 50, w_pct: 60 };
  const before = {
    ...asset("a1", "u1"),
    type: "image",
    role: "overlay",
    playback: { volume: 0, layout },
  };
  const prev = manifest([before]);
  const next = manifest([
    { ...before, url: "u1x", playback: { ...before.playback, layout: { ...layout, x_pct: 30 } } },
  ]);
  const merged = mergePolledManifest(prev, next);
  assert.deepEqual(merged?.assets?.[0], { ...next.assets[0], url: before.url });
});

test("a changed music volume is picked up and the other assets keep their object", () => {
  const background = { ...asset("b1", "u2"), type: "image", role: "background" };
  const prev = manifest([asset("a1", "u1"), background]);
  const next = manifest([asset("a1", "u1x", 0.1), { ...background, url: "u2x" }]);
  const merged = mergePolledManifest(prev, next);
  assert.equal(merged?.assets?.[0].playback.volume, 0.1);
  assert.equal(merged?.assets?.[0].url, "u1");
  assert.equal(merged?.assets?.[1], prev.assets[1]);
});

test("the live tokens of the first manifest survive a change", () => {
  const prev = manifest([asset("a1", "u1")]);
  const merged = mergePolledManifest(
    prev,
    manifest([], { media_sources: [], overlay_token: "o9" }),
  );
  assert.deepEqual(merged?.media_sources, [{ token: "a" }]);
  assert.equal(merged?.overlay_token, "o1");
});

test("an attached or detached asset changes the manifest", () => {
  const prev = manifest([asset("a1", "u1")]);
  const next = manifest([asset("a1", "u1x"), asset("a2", "u2")]);
  assert.deepEqual(
    mergePolledManifest(prev, next)?.assets?.map((asset) => asset.url),
    ["u1", "u2"],
  );
  assert.equal(mergePolledManifest(prev, manifest([]))?.assets?.length, 0);
});

test("an asset with the same attachment ID and a different media type takes the new URL", () => {
  const prev = manifest([asset("a1", "u1")]);
  const next = manifest([{ ...asset("a1", "u1x"), type: "video" }]);
  assert.equal(mergePolledManifest(prev, next)?.assets?.[0], next.assets[0]);
});

test("a moved avatar changes the manifest layout", () => {
  const prev = manifest([], { layout: { avatar: { x_pct: 50, y_pct: 50, w_pct: 60 } } });
  const next = manifest([], { layout: { avatar: { x_pct: 30, y_pct: 50, w_pct: 60 } } });
  assert.notEqual(mergePolledManifest(prev, next), prev);
});

test("nothing is merged before the first manifest arrived", () => {
  assert.equal(mergePolledManifest(null, manifest([])), null);
});
