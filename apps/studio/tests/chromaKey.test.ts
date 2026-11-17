import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captureSize,
  parseChromaConfig,
  placementRect,
  withAvatarLayout,
} from "../src/chromaKey.ts";

test("applies defaults when only the key is given", () => {
  const config = parseChromaConfig({ key: "#04FB04" });
  assert.ok(config);
  assert.equal(config.key, "#04fb04");
  assert.deepEqual(config.keyRgb, [4 / 255, 251 / 255, 4 / 255]);
  assert.deepEqual([config.similarity, config.smoothness, config.spill], [0.22, 0.1, 0.8]);
  assert.deepEqual([config.widthPct, config.centerXPct, config.bottomPct], [62, 50, 0]);
});

test("clamps out-of-range values and falls back for non-numbers", () => {
  const config = parseChromaConfig({
    key: "#00ff00",
    similarity: 7,
    smoothness: -1,
    spill: 2,
    width_pct: 500,
    center_x_pct: -10,
    bottom_pct: 900,
  });
  assert.ok(config);
  assert.deepEqual([config.similarity, config.smoothness, config.spill], [1, 0, 1]);
  assert.deepEqual([config.widthPct, config.centerXPct, config.bottomPct], [100, 0, 100]);
  const garbage = parseChromaConfig({ key: "#00ff00", similarity: "high", spill: Number.NaN });
  assert.ok(garbage);
  assert.deepEqual([garbage.similarity, garbage.spill], [0.22, 0.8]);
});

test("rejects a missing or malformed key", () => {
  for (const bad of [
    undefined,
    null,
    "#04fb04",
    [],
    {},
    { key: 4 },
    { key: "04fb04" },
    { key: "#04fb0" },
    { key: "#04fb044" },
    { key: "#gg0000" },
  ])
    assert.equal(parseChromaConfig(bad), null, JSON.stringify(bad));
});

test("keeps the video aspect ratio and anchors bottom-center", () => {
  const config = parseChromaConfig({ key: "#04fb04" });
  assert.ok(config);
  const rect = placementRect(987, 1594, 1080, 1920, config);
  assert.ok(Math.abs(rect.width - 669.6) < 1e-9);
  assert.ok(Math.abs(rect.height / rect.width - 1594 / 987) < 1e-6);
  assert.ok(Math.abs(rect.x + rect.width / 2 - 540) < 1e-9);
  assert.ok(Math.abs(rect.y + rect.height - 1920) < 1e-9);
});

test("lifts the avatar by bottom_pct and shifts it by center_x_pct", () => {
  const config = parseChromaConfig({ key: "#04fb04", bottom_pct: 10, center_x_pct: 25 });
  assert.ok(config);
  const rect = placementRect(1080, 1920, 1920, 1080, config);
  assert.ok(Math.abs(rect.y + rect.height - 972) < 1e-9);
  assert.ok(Math.abs(rect.x + rect.width / 2 - 480) < 1e-9);
  assert.ok(Math.abs(rect.height / rect.width - 1920 / 1080) < 1e-9);
});

test("caps the capture size at 1280 on the long edge without changing the aspect", () => {
  assert.deepEqual(captureSize(1080, 1920), { width: 720, height: 1280 });
  assert.deepEqual(captureSize(1920, 1080), { width: 1280, height: 720 });
  assert.deepEqual(captureSize(640, 360), { width: 640, height: 360 });
});

test("without centerYPct the avatar stays bottom-anchored at bottom_pct", () => {
  const config = parseChromaConfig({ key: "#04fb04", bottom_pct: 5 });
  assert.ok(config);
  const rect = placementRect(1080, 1920, 1080, 1920, config);
  assert.ok(Math.abs(rect.y - 633.6) < 1e-9);
});

test("centerYPct centres the avatar vertically on that fraction of the canvas", () => {
  const rect = placementRect(1080, 1920, 1080, 1920, {
    widthPct: 50,
    centerXPct: 50,
    bottomPct: 0,
    centerYPct: 50,
  });
  assert.deepEqual(rect, { x: 270, y: 480, width: 540, height: 960 });
});

test("centerYPct overrides bottomPct", () => {
  const at = (bottomPct: number) =>
    placementRect(1080, 1920, 1080, 1920, {
      widthPct: 50,
      centerXPct: 50,
      bottomPct,
      centerYPct: 30,
    });
  assert.deepEqual(at(0), at(40));
});

test("withAvatarLayout leaves the config untouched without a layout", () => {
  const config = parseChromaConfig({ key: "#04fb04" });
  assert.ok(config);
  assert.equal(withAvatarLayout(config, undefined), config);
});

test("withAvatarLayout takes width, centre and rotation from the layout", () => {
  const config = parseChromaConfig({ key: "#04fb04" });
  assert.ok(config);
  const merged = withAvatarLayout(config, { x_pct: 30, y_pct: 60, w_pct: 50, rotation_deg: 10 });
  assert.deepEqual(
    [merged.widthPct, merged.centerXPct, merged.centerYPct, merged.rotationDeg],
    [50, 30, 60, 10],
  );
});

test("withAvatarLayout keeps the key and matte settings", () => {
  const config = parseChromaConfig({ key: "#04fb04", similarity: 0.3 });
  assert.ok(config);
  const merged = withAvatarLayout(config, { x_pct: 30, y_pct: 60, w_pct: 50 });
  assert.deepEqual(
    [merged.key, merged.similarity, merged.smoothness, merged.spill],
    [config.key, 0.3, config.smoothness, config.spill],
  );
});
