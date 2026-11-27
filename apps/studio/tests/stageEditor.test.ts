import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyQuickAction,
  buildEditorObjects,
  defaultAvatarObject,
  defaultPlacedObject,
  flatOverlayAssets,
  isArrowKey,
  lowerZ,
  mergeStudioLayout,
  moveObject,
  normalizeAngle,
  normalizeObject,
  nudgeObject,
  orderTagDefaultObject,
  otherZs,
  raiseZ,
  readStudioLayout,
  resetPlacedObject,
  resizeObject,
  rotateObject,
  rotateObjectBy,
  rotationKeyDirection,
  snapAngle,
  snapCenterX,
} from "../src/studio/stageEditor.ts";
import type { SessionAssetAttachment } from "../src/types.ts";

const frame = { left: 0, top: 0, width: 100, height: 100 };
const obj = { x_pct: 50, y_pct: 50, w_pct: 30 };

// Geometry ------------------------------------------------------------------------------------

test("normalizing fills the default z of the kind", () => {
  assert.equal(normalizeObject(obj, "avatar").z, 30);
});

test("normalizing fills a zero rotation", () => {
  assert.equal(normalizeObject(obj, "sticker").rotation_deg, 0);
});

test("normalizing clamps the centre to the contract limit", () => {
  assert.equal(normalizeObject({ ...obj, x_pct: 500 }, "sticker").x_pct, 120);
});

test("normalizing rounds to two decimals", () => {
  assert.equal(normalizeObject({ ...obj, x_pct: 33.33333 }, "sticker").x_pct, 33.33);
});

test("normalizing keeps an explicit z", () => {
  assert.equal(normalizeObject({ ...obj, z: 77 }, "sticker").z, 77);
});

test("the centre snaps within 1.5 percent", () => {
  assert.equal(snapCenterX(51.4), 50);
});

test("the centre does not snap from 2 percent away", () => {
  assert.equal(snapCenterX(52), 52);
});

test("moving shifts x by the pointer delta in percent of the frame width", () => {
  const box = { left: 100, top: 50, width: 200, height: 400 };
  const moved = moveObject(obj, box, { x: 150, y: 100 }, { x: 170, y: 100 }, "sticker");
  assert.equal(moved.x_pct, 60);
});

test("moving shifts y by the pointer delta in percent of the frame height", () => {
  const box = { left: 100, top: 50, width: 200, height: 400 };
  const moved = moveObject(obj, box, { x: 150, y: 100 }, { x: 150, y: 140 }, "sticker");
  assert.equal(moved.y_pct, 60);
});

test("moving snaps to the centre line when it ends close to it", () => {
  const moved = moveObject(
    { ...obj, x_pct: 40 },
    frame,
    { x: 40, y: 50 },
    { x: 49.5, y: 50 },
    "sticker",
  );
  assert.equal(moved.x_pct, 50);
});

test("moving clamps at the contract limit", () => {
  const moved = moveObject(obj, frame, { x: 0, y: 0 }, { x: 900, y: 0 }, "sticker");
  assert.equal(moved.x_pct, 120);
});

test("moving leaves the width alone", () => {
  const moved = moveObject(obj, frame, { x: 0, y: 0 }, { x: 10, y: 10 }, "sticker");
  assert.equal(moved.w_pct, 30);
});

test("moving in a zero-size frame changes nothing", () => {
  const flat = { left: 0, top: 0, width: 0, height: 0 };
  assert.deepEqual(moveObject(obj, flat, { x: 0, y: 0 }, { x: 9, y: 9 }, "sticker"), obj);
});

test("a corner twice as far from the centre doubles the width", () => {
  const next = resizeObject(obj, frame, { x: 80, y: 50 }, { x: 110, y: 50 }, "sticker");
  assert.equal(next.w_pct, 60);
});

test("resizing keeps the centre", () => {
  const next = resizeObject(obj, frame, { x: 80, y: 50 }, { x: 110, y: 50 }, "sticker");
  assert.deepEqual([next.x_pct, next.y_pct], [50, 50]);
});

test("resizing clamps the width at 200", () => {
  const next = resizeObject(obj, frame, { x: 51, y: 50 }, { x: 5000, y: 50 }, "sticker");
  assert.equal(next.w_pct, 200);
});

test("resizing clamps the width at 2", () => {
  const next = resizeObject(obj, frame, { x: 90, y: 50 }, { x: 50.5, y: 50 }, "sticker");
  assert.equal(next.w_pct, 2);
});

test("grabbing a corner on the centre point does not resize", () => {
  const next = resizeObject(obj, frame, { x: 50, y: 50 }, { x: 90, y: 50 }, "sticker");
  assert.deepEqual(next, obj);
});

test("a quarter turn of the pointer rotates 90 degrees", () => {
  const next = rotateObject(obj, frame, { x: 80, y: 50 }, { x: 50, y: 80 }, "sticker");
  assert.equal(next.rotation_deg, 90);
});

test("rotating adds to the rotation already there", () => {
  const next = rotateObject(
    { ...obj, rotation_deg: 30 },
    frame,
    { x: 80, y: 50 },
    { x: 50, y: 80 },
    "sticker",
  );
  assert.equal(next.rotation_deg, 120);
});

test("rotating snaps upright within 3 degrees", () => {
  const next = rotateObject(obj, frame, { x: 80, y: 50 }, { x: 80, y: 51 }, "sticker");
  assert.equal(next.rotation_deg, 0);
});

test("rotating wraps past 180 degrees", () => {
  const next = rotateObject(
    { ...obj, rotation_deg: 170 },
    frame,
    { x: 80, y: 50 },
    { x: 50, y: 80 },
    "sticker",
  );
  assert.equal(next.rotation_deg, -100);
});

test("an angle wraps into -180..180", () => {
  assert.equal(normalizeAngle(190), -170);
});

test("an angle near a right angle snaps to it", () => {
  assert.equal(snapAngle(88), 90);
});

test("an angle 10 degrees from a right angle stays", () => {
  assert.equal(snapAngle(80), 80);
});

test("ArrowRight nudges x by 1", () => {
  assert.equal(nudgeObject(obj, "ArrowRight", "sticker").x_pct, 51);
});

test("ArrowUp nudges y by -1", () => {
  assert.equal(nudgeObject(obj, "ArrowUp", "sticker").y_pct, 49);
});

test("another key does not nudge", () => {
  assert.equal(nudgeObject(obj, "a", "sticker"), obj);
});

test("only arrows count as arrow keys", () => {
  assert.equal(isArrowKey("a"), false);
});

// Keyboard rotation ----------------------------------------------------------------------------

test("the rotation keys are the square brackets", () => {
  assert.equal(rotationKeyDirection("]"), 1);
  assert.equal(rotationKeyDirection("["), -1);
  assert.equal(rotationKeyDirection("a"), 0);
});

test("Shift with a bracket types a brace, which still rotates", () => {
  assert.equal(rotationKeyDirection("}"), 1);
  assert.equal(rotationKeyDirection("{"), -1);
});

test("a rotation step turns the object by the step", () => {
  assert.equal(rotateObjectBy({ ...obj, rotation_deg: 10 }, 5, "sticker").rotation_deg, 15);
});

test("a rotation step does not snap back upright", () => {
  // A one-degree key press must be visible: the pointer's 3-degree stickiness does not apply.
  assert.equal(rotateObjectBy(obj, 1, "sticker").rotation_deg, 1);
});

test("a rotation step wraps past 180 degrees", () => {
  assert.equal(rotateObjectBy({ ...obj, rotation_deg: 175 }, 10, "sticker").rotation_deg, -175);
});

test("a rotation step keeps the position and size", () => {
  const next = rotateObjectBy(obj, -15, "sticker");
  assert.equal(next.x_pct, obj.x_pct);
  assert.equal(next.y_pct, obj.y_pct);
  assert.equal(next.w_pct, obj.w_pct);
  assert.equal(next.rotation_deg, -15);
});

test("a full set of small steps returns to the start", () => {
  let turned = normalizeObject(obj, "sticker");
  for (let i = 0; i < 72; i += 1) turned = rotateObjectBy(turned, 5, "sticker");
  assert.equal(turned.rotation_deg, 0);
});

// Quick actions -------------------------------------------------------------------------------

test("Giữa puts the centre at 50", () => {
  assert.equal(applyQuickAction("center", { ...obj, x_pct: 10 }, "sticker", []).x_pct, 50);
});

test("Lệch trái puts the centre at 28", () => {
  assert.equal(applyQuickAction("left", obj, "sticker", []).x_pct, 28);
});

test("Lệch phải puts the centre at 72", () => {
  assert.equal(applyQuickAction("right", obj, "sticker", []).x_pct, 72);
});

test("the quick placements leave y alone", () => {
  assert.equal(applyQuickAction("left", { ...obj, y_pct: 12 }, "sticker", []).y_pct, 12);
});

test("To grows the width by a quarter", () => {
  assert.equal(applyQuickAction("bigger", obj, "sticker", []).w_pct, 37.5);
});

test("Nhỏ shrinks the width by a fifth", () => {
  assert.equal(applyQuickAction("smaller", obj, "sticker", []).w_pct, 24);
});

test("To stops at 200", () => {
  assert.equal(applyQuickAction("bigger", { ...obj, w_pct: 190 }, "sticker", []).w_pct, 200);
});

test("Nhỏ stops at 2", () => {
  assert.equal(applyQuickAction("smaller", { ...obj, w_pct: 2.2 }, "sticker", []).w_pct, 2);
});

test("Lên lớp puts the avatar just above a sticker that is far over it", () => {
  assert.equal(applyQuickAction("forward", obj, "avatar", [40]).z, 41);
});

test("Xuống lớp puts a sticker just under the avatar", () => {
  assert.equal(applyQuickAction("backward", obj, "sticker", [30]).z, 29);
});

test("Lên lớp on the top object keeps its z", () => {
  assert.equal(applyQuickAction("forward", obj, "sticker", [30]).z, 40);
});

test("Lên lớp passes an equal z by one", () => {
  assert.equal(raiseZ(40, [40]), 41);
});

test("Lên lớp never goes past 99", () => {
  assert.equal(raiseZ(98, [99]), 99);
});

test("Xuống lớp never goes below 0", () => {
  assert.equal(lowerZ(1, [1]), 0);
});

// Saved layouts -------------------------------------------------------------------------------

const avatar = { x_pct: 30, y_pct: 60, w_pct: 50, rotation_deg: 0, z: 30 };
const tag = { x_pct: 50, y_pct: 20, w_pct: 60, rotation_deg: 0, z: 70 };

test("reads both saved objects from the metadata", () => {
  const layout = readStudioLayout({ studio_layout: { avatar, order_tag: tag } });
  assert.deepEqual(layout, { avatar, order_tag: tag });
});

test("ignores a saved object that is unusable", () => {
  assert.deepEqual(readStudioLayout({ studio_layout: { avatar: { x_pct: "a" } } }), {});
});

test("no metadata means no saved layout", () => {
  assert.deepEqual(readStudioLayout(undefined), {});
});

test("merging sets the object and keeps every other metadata key", () => {
  const merged = mergeStudioLayout({ studio_script: "x", ai_host_ids: ["h"] }, { avatar });
  assert.deepEqual(merged, { studio_script: "x", ai_host_ids: ["h"], studio_layout: { avatar } });
});

test("merging keeps the other saved object", () => {
  const merged = mergeStudioLayout({ studio_layout: { order_tag: tag } }, { avatar });
  assert.deepEqual(merged.studio_layout, { order_tag: tag, avatar });
});

test("merging null removes only that object", () => {
  const merged = mergeStudioLayout({ studio_layout: { avatar, order_tag: tag } }, { avatar: null });
  assert.deepEqual(merged.studio_layout, { order_tag: tag });
});

test("removing the last object drops studio_layout", () => {
  const merged = mergeStudioLayout({ studio_layout: { avatar }, k: 1 }, { avatar: null });
  assert.deepEqual(merged, { k: 1 });
});

test("merging does not change the metadata it was given", () => {
  const metadata = { studio_layout: { order_tag: tag } };
  mergeStudioLayout(metadata, { avatar });
  assert.deepEqual(metadata, { studio_layout: { order_tag: tag } });
});

test("merging works on a session with no metadata", () => {
  assert.deepEqual(mergeStudioLayout(undefined, { order_tag: tag }), {
    studio_layout: { order_tag: tag },
  });
});

// Defaults ------------------------------------------------------------------------------------

test("the default avatar is 62 percent wide", () => {
  assert.equal(defaultAvatarObject("portrait").w_pct, 62);
});

test("the default avatar is centred", () => {
  assert.equal(defaultAvatarObject("portrait").x_pct, 50);
});

test("the default avatar sits on the bottom edge with its video aspect", () => {
  // Height as % of the frame height: 62 * (9/16) / (987/1594).
  const height = (62 * (9 / 16)) / (987 / 1594);
  assert.ok(Math.abs(defaultAvatarObject("portrait").y_pct - (100 - height / 2)) < 0.01);
});

test("the order card default is the centre of where it is drawn", () => {
  const box = { left: 10, top: 20, width: 100, height: 200 };
  const card = { left: 30, top: 60, width: 60, height: 26 };
  assert.deepEqual(orderTagDefaultObject(box, card), { x_pct: 50, y_pct: 26.5, w_pct: 60 });
});

// Objects -------------------------------------------------------------------------------------

const asset = (
  id: string,
  layout: unknown,
  role: SessionAssetAttachment["role"] = "overlay",
): SessionAssetAttachment =>
  ({ id, role, artifact_id: `art-${id}`, playback_config: { layout } }) as SessionAssetAttachment;
const at = { x_pct: 50, y_pct: 50, w_pct: 30 };
const input = {
  assets: [] as SessionAssetAttachment[],
  studioLayout: {},
  canvasFormat: "portrait" as const,
  orderTagDefault: null,
  studioEditable: true,
  assetsEditable: true,
  assetsRemovable: true,
};

test("lists the avatar and the order card before the pictures", () => {
  const list = buildEditorObjects({ ...input, assets: [asset("s1", { ...at, kind: "sticker" })] });
  assert.deepEqual(
    list.map((entry) => entry.id),
    ["avatar", "order_tag", "s1"],
  );
});

test("skips other roles and overlays with no usable layout", () => {
  const list = buildEditorObjects({
    ...input,
    assets: [asset("b", at, "background"), asset("flat", undefined), asset("bad", { x_pct: "a" })],
  });
  assert.equal(list.length, 2);
});

test("numbers each kind of picture on its own", () => {
  const list = buildEditorObjects({
    ...input,
    assets: [
      asset("a", { ...at, kind: "sticker" }),
      asset("b", { ...at, kind: "image" }),
      asset("c", { ...at, kind: "sticker" }),
    ],
  });
  assert.deepEqual(
    list.slice(2).map((entry) => entry.label),
    ["Sticker 1", "Ảnh 1", "Sticker 2"],
  );
});

test("a picture with no kind is a Lớp phủ", () => {
  const list = buildEditorObjects({ ...input, assets: [asset("a", at)] });
  assert.equal(list[2].kind, "overlay");
});

test("the avatar uses the saved layout and is marked placed", () => {
  const [entry] = buildEditorObjects({ ...input, studioLayout: { avatar } });
  assert.deepEqual([entry.object, entry.placed], [avatar, true]);
});

test("without a saved layout the avatar is at its default and not placed", () => {
  const [entry] = buildEditorObjects(input);
  assert.deepEqual([entry.object, entry.placed], [defaultAvatarObject("portrait"), false]);
});

test("the order card has no position until its band is measured", () => {
  assert.equal(buildEditorObjects(input)[1].object, null);
});

test("the order card takes the measured default", () => {
  const measured = { x_pct: 50, y_pct: 40, w_pct: 60 };
  assert.deepEqual(buildEditorObjects({ ...input, orderTagDefault: measured })[1].object, measured);
});

test("the avatar and card lock together when the session is past draft", () => {
  const list = buildEditorObjects({ ...input, studioEditable: false });
  assert.deepEqual(
    list.map((entry) => entry.editable),
    [false, false],
  );
});

test("pictures stay editable when the avatar is locked", () => {
  const list = buildEditorObjects({ ...input, studioEditable: false, assets: [asset("a", at)] });
  assert.equal(list[2].editable, true);
});

test("removing a picture follows its own switch", () => {
  const list = buildEditorObjects({ ...input, assetsRemovable: false, assets: [asset("a", at)] });
  assert.equal(list[2].removable, false);
});

test("the avatar can never be removed", () => {
  assert.equal(buildEditorObjects(input)[0].removable, false);
});

test("flat overlays are the overlays without a usable layout", () => {
  const flat = flatOverlayAssets([
    asset("a", at),
    asset("f", undefined),
    asset("b", {}, "background"),
  ]);
  assert.deepEqual(
    flat.map((item) => item.id),
    ["f"],
  );
});

test("a first sticker goes in the middle at 30 percent on z 40", () => {
  assert.deepEqual(defaultPlacedObject("sticker", buildEditorObjects(input)), {
    x_pct: 50,
    y_pct: 50,
    w_pct: 30,
    rotation_deg: 0,
    z: 40,
  });
});

test("the next sticker goes one layer above the last", () => {
  const list = buildEditorObjects({
    ...input,
    assets: [asset("a", { ...at, kind: "sticker", z: 44 })],
  });
  assert.equal(defaultPlacedObject("sticker", list).z, 45);
});

test("an added image starts larger than a sticker", () => {
  assert.equal(defaultPlacedObject("image", []).w_pct, 60);
});

test("resetting a picture keeps its layer", () => {
  const [, , entry] = buildEditorObjects({
    ...input,
    assets: [
      asset("a", { x_pct: 10, y_pct: 90, w_pct: 80, rotation_deg: 40, z: 52, kind: "sticker" }),
    ],
  });
  assert.deepEqual(resetPlacedObject(entry), {
    x_pct: 50,
    y_pct: 50,
    w_pct: 30,
    rotation_deg: 0,
    z: 52,
  });
});

test("the other layers exclude the object itself", () => {
  const list = buildEditorObjects({ ...input, assets: [asset("a", { ...at, z: 55 })] });
  assert.deepEqual(otherZs(list, "a"), [30, 70]);
});
