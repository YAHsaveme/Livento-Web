import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NO_CROP,
  applyFitAction,
  buildEditorObjects,
  buildFrameObjects,
  containObject,
  croppedObject,
  dragCrop,
  dragObject,
  fittedSize,
  normalizeObject,
  nudgeFit,
  otherZs,
  panFit,
  presetObject,
  resizeFit,
  sameObject,
  snapToGuides,
  uncroppedObject,
  visibleAspect,
  zoomFit,
  type EditorObject,
} from "../src/studio/stageEditor.ts";
import {
  DEFAULT_FIT,
  cropCss,
  cropHeightRatio,
  fitCss,
  parseFrameFit,
  parseStageCrop,
  parseStageObject,
  sortByZ,
  type FrameFit,
  type StageObject,
} from "../src/studio/stageLayout.ts";
import {
  fitPlayback,
  fullFramePlayback,
  placementPlayback,
} from "../src/features/studio-actions/sessionObjects.ts";
import type { SessionAssetAttachment } from "../src/types.ts";

const near = (actual: number, expected: number, tolerance = 0.02) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);
const portrait = { width: 9, height: 16 };
const landscape = { width: 16, height: 9 };
const cover: FrameFit = { mode: "cover", zoom: 1, focus_x_pct: 50, focus_y_pct: 50 };

// Parsing --------------------------------------------------------------------------------------

test("a crop keeps its four edges", () => {
  const crop = { left_pct: 10, top_pct: 5, right_pct: 20, bottom_pct: 0 };
  assert.deepEqual(parseStageCrop(crop), crop);
});

test("a crop that cuts nothing is no crop", () => {
  assert.equal(parseStageCrop(NO_CROP), undefined);
});

test("a crop with a missing or unusable edge is dropped", () => {
  assert.equal(
    parseStageCrop({ left_pct: 10, top_pct: 0, right_pct: "5", bottom_pct: 0 }),
    undefined,
  );
  assert.equal(parseStageCrop("10%"), undefined);
});

test("an axis cut past 90% is scaled back so the picture never vanishes", () => {
  const crop = parseStageCrop({ left_pct: 60, top_pct: 0, right_pct: 60, bottom_pct: 0 });
  assert.deepEqual([crop?.left_pct, crop?.right_pct], [45, 45]);
});

test("a placement carries its crop", () => {
  const crop = { left_pct: 10, top_pct: 0, right_pct: 0, bottom_pct: 0 };
  assert.deepEqual(parseStageObject({ x_pct: 50, y_pct: 50, w_pct: 40, crop })?.crop, crop);
});

test("a fit with an unknown mode is ignored (the page keeps its default)", () => {
  assert.equal(parseFrameFit({ mode: "stretch", zoom: 2 }), undefined);
});

test("a fit's zoom and focus are clamped and defaulted", () => {
  assert.deepEqual(parseFrameFit({ mode: "contain", zoom: 9, focus_x_pct: -3 }), {
    mode: "contain",
    zoom: 4,
    focus_x_pct: 0,
    focus_y_pct: 50,
  });
});

// CSS shared by the editor and the egress page ----------------------------------------------------

test("a fit anchors and zooms on the same focus point", () => {
  assert.deepEqual(fitCss({ mode: "cover", zoom: 1.5, focus_x_pct: 30, focus_y_pct: 70 }), {
    objectFit: "cover",
    objectPosition: "30% 70%",
    transform: "scale(1.5)",
    transformOrigin: "30% 70%",
  });
});

test("a crop clips the cut edges and centres what is left at full width", () => {
  const css = cropCss({ left_pct: 20, top_pct: 10, right_pct: 0, bottom_pct: 30 });
  assert.equal(css.clipPath, "inset(10% 0% 30% 20%)");
  assert.equal(css.transform, "scale(1.25) translate(-10%, 10%)");
});

test("the visible height follows the crop", () => {
  near(cropHeightRatio({ left_pct: 20, top_pct: 10, right_pct: 0, bottom_pct: 30 }), 0.6 / 0.8);
  assert.equal(cropHeightRatio(undefined), 1);
});

// Background fit ---------------------------------------------------------------------------------

const frameRect = { left: 0, top: 0, width: 360, height: 640 };
const wide = { width: 1600, height: 900 };

// Screen x of picture point u with the CSS of fitCss (see panFit).
function screenX(fit: FrameFit, u: number) {
  const drawn = fittedSize(wide, frameRect, fit.mode);
  const fx = fit.focus_x_pct / 100;
  return frameRect.width * fx + fit.zoom * drawn.width * (u - fx);
}

test("cover draws a wide picture by the frame's height", () => {
  const drawn = fittedSize(wide, frameRect, "cover");
  near(drawn.height, 640);
  near(drawn.width, (640 * 16) / 9);
});

test("dragging the background keeps the picture point under the pointer", () => {
  const u = 0.4;
  const before = screenX(cover, u);
  const after = panFit(cover, frameRect, wide, { x: before, y: 300 }, { x: before + 60, y: 300 });
  near(screenX(after, u), before + 60, 0.5);
});

test("dragging right shows more of the picture's left side", () => {
  const after = panFit(cover, frameRect, wide, { x: 100, y: 100 }, { x: 160, y: 100 });
  assert.ok(after.focus_x_pct < 50);
});

test("an axis the picture exactly spans cannot be panned", () => {
  const after = panFit(cover, frameRect, wide, { x: 100, y: 100 }, { x: 100, y: 180 });
  assert.equal(after.focus_y_pct, 50);
});

test("panning stops at the picture's edge", () => {
  const after = panFit(cover, frameRect, wide, { x: 0, y: 0 }, { x: 5000, y: 0 });
  assert.equal(after.focus_x_pct, 0);
});

test("zoom stays between 1x and 4x", () => {
  assert.equal(zoomFit(cover, 0.2).zoom, 1);
  assert.equal(zoomFit(cover, 10).zoom, 4);
});

test("a corner dragged to twice the distance from the focus doubles the zoom", () => {
  const fit = resizeFit(cover, frameRect, { x: 280, y: 320 }, { x: 380, y: 320 });
  assert.equal(fit.zoom, 2);
});

test("the fit buttons switch mode, centre and zoom by a quarter", () => {
  const moved = { ...cover, focus_x_pct: 20 };
  assert.equal(applyFitAction("contain", moved).mode, "contain");
  assert.equal(applyFitAction("center", moved).focus_x_pct, 50);
  assert.equal(applyFitAction("zoom_in", cover).zoom, 1.25);
});

test("the right arrow moves the background right (shows more of its left)", () => {
  assert.equal(nudgeFit(cover, "ArrowRight").focus_x_pct, 49);
  assert.equal(nudgeFit(cover, "ArrowDown", 5).focus_y_pct, 45);
});

// Crop ------------------------------------------------------------------------------------------

const picture: StageObject = { x_pct: 50, y_pct: 50, w_pct: 40, rotation_deg: 0, z: 41 };

test("cutting 20% off the left keeps the rest in place and narrows it", () => {
  const full = uncroppedObject(picture, portrait, 1);
  const cut = croppedObject(full, { ...NO_CROP, left_pct: 20 }, portrait, 1, "image");
  near(cut.w_pct, 32);
  near(cut.x_pct, 54);
  near(cut.y_pct, 50);
});

test("crop and uncrop round-trip, turned pictures included", () => {
  const crop = { left_pct: 12, top_pct: 8, right_pct: 5, bottom_pct: 20 };
  const turned = { ...picture, rotation_deg: 33, crop };
  const full = uncroppedObject(turned, portrait, 1.5);
  const back = croppedObject(full, crop, portrait, 1.5, "image");
  near(back.x_pct, turned.x_pct);
  near(back.y_pct, turned.y_pct);
  near(back.w_pct, turned.w_pct);
  assert.deepEqual(back.crop, crop);
});

test("uncropping a picture with no crop changes nothing", () => {
  assert.ok(sameObject(normalizeObject(uncroppedObject(picture, portrait, 2), "image"), picture));
});

test("the west handle cuts the left edge by the pointer step", () => {
  const crop = dragCrop(NO_CROP, "w", { x: 30, y: 0 }, 0, { width: 300, height: 200 });
  assert.equal(crop.left_pct, 10);
});

test("a crop handle follows the picture's own axis when it is turned", () => {
  const crop = dragCrop(NO_CROP, "w", { x: 0, y: 30 }, 90, { width: 300, height: 200 });
  near(crop.left_pct, 10);
});

test("a crop never keeps less than 10% of an axis", () => {
  const crop = dragCrop({ ...NO_CROP, right_pct: 30 }, "w", { x: 900, y: 0 }, 0, {
    width: 300,
    height: 200,
  });
  assert.equal(crop.left_pct, 60);
});

// Presets ---------------------------------------------------------------------------------------

test("Vừa khung fits a wide picture to the width of a portrait frame", () => {
  const object = presetObject("fit_frame", picture, portrait, 16 / 9, "image");
  assert.deepEqual([object.x_pct, object.y_pct, object.w_pct], [50, 50, 100]);
});

test("Đặt dưới đáy spans the width and sits on the bottom edge", () => {
  const object = presetObject("bottom_band", picture, portrait, 3, "image");
  const heightPct = (9 / 3 / 16) * 100;
  near(object.w_pct, 100);
  near(object.y_pct + heightPct / 2, 100);
});

test("a logo stays inside the safe margin in the top-left corner", () => {
  const object = presetObject("logo_left", picture, landscape, 1, "sticker");
  const widthUnits = 0.22 * 9;
  near(object.x_pct - object.w_pct / 2, 5);
  near(object.y_pct, ((0.05 * 9 + widthUnits / 2) / 9) * 100);
});

test("a preset straightens a turned picture", () => {
  const object = presetObject(
    "logo_right",
    { ...picture, rotation_deg: 20 },
    portrait,
    2,
    "sticker",
  );
  assert.equal(object.rotation_deg, 0);
  near(object.x_pct + object.w_pct / 2, 95);
});

test("presets use the shape left after a crop", () => {
  near(visibleAspect(2, { left_pct: 50, top_pct: 0, right_pct: 0, bottom_pct: 0 }), 1);
});

test("an overlay picked up keeps the size it was drawn at full frame", () => {
  assert.equal(containObject(portrait, 1).w_pct, 100);
  near(containObject(portrait, 1 / 3).w_pct, (16 / 3 / 9) * 100);
});

// Guides ----------------------------------------------------------------------------------------

test("a left edge near the safe margin snaps onto it", () => {
  const { object, guides } = snapToGuides({ x_pct: 25.8, y_pct: 30, w_pct: 40 }, { w: 40, h: 10 });
  assert.equal(object.x_pct, 25);
  assert.deepEqual(guides, [{ axis: "x", at: 5 }]);
});

test("a centre near the middle snaps on both axes", () => {
  const { object, guides } = snapToGuides({ x_pct: 49, y_pct: 51.2, w_pct: 30 }, { w: 30, h: 12 });
  assert.deepEqual([object.x_pct, object.y_pct, guides.length], [50, 50, 2]);
});

test("a turned object snaps its centre only", () => {
  const { object } = snapToGuides(
    { x_pct: 25.8, y_pct: 30, w_pct: 40, rotation_deg: 20 },
    { w: 40, h: 10 },
  );
  assert.equal(object.x_pct, 25.8);
});

test("with snapping off a drag follows the pointer exactly", () => {
  const { object, guides } = dragObject(
    { x_pct: 40, y_pct: 40, w_pct: 20 },
    { left: 0, top: 0, width: 100, height: 100 },
    { x: 0, y: 0 },
    { x: 9.5, y: 0 },
    "sticker",
    { w: 20, h: 10 },
    false,
  );
  assert.deepEqual([object.x_pct, guides.length], [49.5, 0]);
});

// Frame objects ----------------------------------------------------------------------------------

const attachment = (id: string, role: SessionAssetAttachment["role"], playback = {}) =>
  ({
    id,
    tenant_id: "t",
    session_id: "s",
    artifact_id: `art-${id}`,
    role,
    sort_order: 0,
    playback_config: playback,
    attached_at: "",
    artifact: {
      id: `art-${id}`,
      type: "image",
      url: `https://cdn.test/${id}.png`,
      status: "ready",
    },
  }) as unknown as SessionAssetAttachment;

test("the background is an editor object framed by its saved fit", () => {
  const fit = { mode: "contain", zoom: 2, focus_x_pct: 10, focus_y_pct: 90 } as const;
  const [entry] = buildFrameObjects({
    background: attachment("bg", "background", { fit }),
    assets: [],
    canvasFormat: "portrait",
    aspects: {},
    editable: true,
  });
  assert.deepEqual(
    [entry.kind, entry.fit, entry.placed, entry.editable],
    ["background", fit, true, true],
  );
});

test("a background with no saved fit fills the frame and is not placed", () => {
  const [entry] = buildFrameObjects({
    background: attachment("bg", "background"),
    assets: [],
    canvasFormat: "portrait",
    aspects: {},
    editable: true,
  });
  assert.deepEqual([entry.fit, entry.placed], [DEFAULT_FIT.background, false]);
});

test("a full-frame overlay can be picked up once its shape is known", () => {
  const input = {
    assets: [attachment("ov", "overlay")],
    canvasFormat: "portrait" as const,
    editable: true,
  };
  const [unknown] = buildFrameObjects({ ...input, aspects: {} });
  const [known] = buildFrameObjects({ ...input, aspects: { ov: 1 } });
  assert.deepEqual([unknown.editable, unknown.object], [false, null]);
  assert.deepEqual([known.editable, known.object?.w_pct, known.placed], [true, 100, false]);
});

test("full-frame overlays keep the live layer order regardless of image load order", () => {
  const position = { x_pct: 50, y_pct: 50, w_pct: 30 };
  const assets = [
    attachment("sticker-z", "overlay", { layout: { ...position, kind: "sticker" } }),
    attachment("legacy-z", "overlay"),
    attachment("placed-a", "overlay", { layout: { ...position, z: 40 } }),
    attachment("legacy-a", "overlay"),
    attachment("underneath", "overlay", { layout: { ...position, kind: "image", z: 39 } }),
  ];
  const canvasFormat = "portrait" as const;
  const placed = buildEditorObjects({
    assets,
    canvasFormat,
    studioLayout: {},
    orderTagDefault: null,
    studioEditable: true,
    assetsEditable: true,
    assetsRemovable: true,
  }).filter((entry) => entry.source.type === "asset");
  for (const aspects of [
    {},
    { "legacy-z": 1 },
    { "legacy-a": 2 },
    { "legacy-z": 1, "legacy-a": 2 },
  ]) {
    const frame = buildFrameObjects({ assets, canvasFormat, aspects, editable: true });
    assert.deepEqual(
      sortByZ([...placed, ...frame]).map(({ id }) => id),
      ["underneath", "legacy-z", "legacy-a", "sticker-z", "placed-a"],
    );
  }
});

test("an overlay zoomed through the API is shown but not dragged", () => {
  const [entry] = buildFrameObjects({
    assets: [
      attachment("ov", "overlay", {
        fit: { mode: "contain", zoom: 2, focus_x_pct: 50, focus_y_pct: 50 },
      }),
    ],
    canvasFormat: "portrait",
    aspects: { ov: 1 },
    editable: true,
  });
  assert.equal(entry.editable, false);
});

test("the background never counts in the layer order", () => {
  const background = { id: "bg", kind: "background", object: null } as unknown as EditorObject;
  const sticker = {
    id: "s",
    kind: "sticker",
    object: { x_pct: 1, y_pct: 1, w_pct: 9, z: 44 },
  } as unknown as EditorObject;
  assert.deepEqual(otherZs([background, sticker], "x"), [44]);
});

// Saved playback --------------------------------------------------------------------------------

test("placing a picture drops any full-frame fit and keeps the rest", () => {
  const playback = placementPlayback({ volume: 1, fit: cover }, "overlay", picture);
  assert.equal("fit" in playback, false);
  assert.equal(playback.volume, 1);
  assert.equal(playback.layout?.kind, "overlay");
});

test("a placed crop is saved with the layout", () => {
  const crop = { left_pct: 10, top_pct: 0, right_pct: 0, bottom_pct: 0 };
  assert.deepEqual(placementPlayback({}, "image", { ...picture, crop }).layout?.crop, crop);
});

test("a background fit replaces the old one; null removes it", () => {
  const fit = { ...cover, zoom: 1.5 };
  assert.deepEqual(fitPlayback({ autoplay: true, fit: cover }, fit), { autoplay: true, fit });
  assert.deepEqual(fitPlayback({ autoplay: true, fit: cover }, null), { autoplay: true });
});

test("an overlay sent back to the whole frame loses its placement", () => {
  assert.deepEqual(fullFramePlayback({ autoplay: true, layout: { ...picture, kind: "overlay" } }), {
    autoplay: true,
  });
});
