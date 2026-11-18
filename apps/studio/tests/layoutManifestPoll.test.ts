import assert from "node:assert/strict";
import { test } from "node:test";
import { mergePolledManifest } from "../src/layoutManifestPoll.ts";

const asset = (id: string, url: string, volume = 0.36) => ({
  attachment_id: id,
  url,
  role: "audio_track",
  playback: { volume },
});
const manifest = (assets: ReturnType<typeof asset>[], extra: object = {}) => ({
  title: "t",
  assets,
  media_sources: [{ token: "a" }],
  overlay_token: "o1",
  ...extra,
});

test("a poll that only re-signs URLs and tokens keeps the very same manifest", () => {
  const prev = manifest([asset("a1", "https://x/1?sig=1")]);
  const next = manifest([asset("a1", "https://x/1?sig=2")], {
    media_sources: [{ token: "b" }],
    overlay_token: "o2",
  });
  assert.equal(mergePolledManifest(prev, next), prev);
});

test("a changed music volume is picked up and the other assets keep their object", () => {
  const prev = manifest([asset("a1", "u1"), { ...asset("b1", "u2"), role: "background" }]);
  const next = manifest([asset("a1", "u1x", 0.1), { ...asset("b1", "u2x"), role: "background" }]);
  const merged = mergePolledManifest(prev, next);
  assert.equal(merged?.assets?.[0].playback.volume, 0.1);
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
  assert.equal(
    mergePolledManifest(prev, manifest([asset("a1", "u1"), asset("a2", "u2")]))?.assets?.length,
    2,
  );
  assert.equal(mergePolledManifest(prev, manifest([]))?.assets?.length, 0);
});

test("a moved avatar changes the manifest layout", () => {
  const prev = manifest([], { layout: { avatar: { x_pct: 50, y_pct: 50, w_pct: 60 } } });
  const next = manifest([], { layout: { avatar: { x_pct: 30, y_pct: 50, w_pct: 60 } } });
  assert.notEqual(mergePolledManifest(prev, next), prev);
});

test("nothing is merged before the first manifest arrived", () => {
  assert.equal(mergePolledManifest(null, manifest([])), null);
});
