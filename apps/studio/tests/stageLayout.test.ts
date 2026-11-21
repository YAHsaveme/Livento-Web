import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  DEFAULT_Z,
  ORDER_TAG_REFERENCE_W_PCT,
  orderTagScale,
  parseOverlayKind,
  parseStageObject,
  sortByZ,
  stageZ,
  toCss,
  type StageObject,
  type StageObjectKind,
} from "../src/studio/stageLayout.ts";

const base = { x_pct: 50, y_pct: 30, w_pct: 40 };

test("keeps a valid object as given", () => {
  const object = { ...base, rotation_deg: 15, z: 55 };
  assert.deepEqual(parseStageObject(object), object);
});

test("keeps only the required fields when optional ones are absent", () => {
  assert.deepEqual(parseStageObject(base), base);
});

test("clamps the centre to -20..120", () => {
  assert.deepEqual(parseStageObject({ ...base, x_pct: 500, y_pct: -500 }), {
    ...base,
    x_pct: 120,
    y_pct: -20,
  });
});

test("clamps the width up to 2", () => {
  assert.equal(parseStageObject({ ...base, w_pct: 0.5 })?.w_pct, 2);
});

test("clamps the width down to 200", () => {
  assert.equal(parseStageObject({ ...base, w_pct: 999 })?.w_pct, 200);
});

test("clamps rotation to 180", () => {
  assert.equal(parseStageObject({ ...base, rotation_deg: 270 })?.rotation_deg, 180);
});

test("clamps rotation to -180", () => {
  assert.equal(parseStageObject({ ...base, rotation_deg: -270 })?.rotation_deg, -180);
});

test("clamps z to 99", () => {
  assert.equal(parseStageObject({ ...base, z: 150 })?.z, 99);
});

test("clamps z to 0", () => {
  assert.equal(parseStageObject({ ...base, z: -5 })?.z, 0);
});

test("rounds z to an integer", () => {
  assert.equal(parseStageObject({ ...base, z: 12.6 })?.z, 13);
});

test("drops a NaN rotation but keeps the object", () => {
  assert.deepEqual(parseStageObject({ ...base, rotation_deg: Number.NaN }), base);
});

test("drops a non-numeric z but keeps the object", () => {
  assert.deepEqual(parseStageObject({ ...base, z: "top" }), base);
});

const rejected: Array<[string, unknown]> = [
  ["undefined", undefined],
  ["null", null],
  ["a number", 7],
  ["a string", "layout"],
  ["an empty object", {}],
  ["a missing width", { x_pct: 50, y_pct: 30 }],
  ["NaN x", { ...base, x_pct: Number.NaN }],
  ["Infinity y", { ...base, y_pct: Number.POSITIVE_INFINITY }],
  ["a numeric string", { ...base, w_pct: "40" }],
];
for (const [label, raw] of rejected) {
  test(`rejects ${label}`, () => {
    assert.equal(parseStageObject(raw), undefined);
  });
}

test("centres the object and rotates around its centre", () => {
  assert.deepEqual(toCss({ ...base, rotation_deg: 15, z: 55 }, "overlay"), {
    left: "50%",
    top: "30%",
    width: "40%",
    transform: "translate(-50%, -50%) rotate(15deg)",
    zIndex: 55,
  });
});

test("rotates by 0deg when no rotation is given", () => {
  assert.equal(toCss(base, "overlay").transform, "translate(-50%, -50%) rotate(0deg)");
});

test("falls back to the kind's default z", () => {
  assert.equal(toCss(base, "order_tag").zIndex, 70);
});

test("an explicit z of 0 beats the kind default", () => {
  assert.equal(stageZ({ ...base, z: 0 }, "avatar"), 0);
});

test("pins the default z scale", () => {
  assert.deepEqual(DEFAULT_Z, {
    background: 0,
    avatar: 30,
    overlay: 40,
    sticker: 40,
    image: 40,
    order_tag: 70,
  });
});

const item = (id: string, kind: StageObjectKind, extra: Partial<StageObject> = {}) => ({
  id,
  kind,
  object: { ...base, ...extra },
});

test("sorts back to front by the effective z", () => {
  const sorted = sortByZ([
    item("tag", "order_tag"),
    item("sticker", "sticker"),
    item("low", "image", { z: 10 }),
  ]);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ["low", "sticker", "tag"],
  );
});

test("keeps the incoming order for equal z", () => {
  const sorted = sortByZ([item("a", "overlay"), item("b", "sticker"), item("c", "image")]);
  assert.deepEqual(
    sorted.map((entry) => entry.id),
    ["a", "b", "c"],
  );
});

test("does not reorder the input array", () => {
  const input = [item("tag", "order_tag"), item("low", "image", { z: 10 })];
  sortByZ(input);
  assert.deepEqual(
    input.map((entry) => entry.id),
    ["tag", "low"],
  );
});

test("scales the order tag 1:1 at the reference width", () => {
  assert.equal(orderTagScale(ORDER_TAG_REFERENCE_W_PCT), 1);
});

test("scales the order tag by the width ratio", () => {
  assert.equal(orderTagScale(ORDER_TAG_REFERENCE_W_PCT / 2), 0.5);
});

test("reads the sticker kind", () => {
  assert.equal(parseOverlayKind("sticker"), "sticker");
});

test("reads the image kind", () => {
  assert.equal(parseOverlayKind("image"), "image");
});

test("defaults an unknown kind to overlay", () => {
  assert.equal(parseOverlayKind("avatar"), "overlay");
});

// The static CSS scale is what a no-layout session renders; it must equal DEFAULT_Z.
const scss = readFileSync(new URL("../src/studio-layout.scss", import.meta.url), "utf8");
const cssZ = (selector: string) => {
  const rule = new RegExp(`^${selector.replace(/\./g, "\\.")} \\{[^}]*?z-index:\\s*(\\d+)`, "m");
  return Number(rule.exec(scss)?.[1]);
};

test("the CSS avatar z matches DEFAULT_Z", () => {
  assert.equal(cssZ(".livento-output-cast"), DEFAULT_Z.avatar);
});

test("the CSS overlay z matches DEFAULT_Z", () => {
  assert.equal(cssZ(".livento-output-overlay"), DEFAULT_Z.overlay);
});

test("the CSS order tag z matches DEFAULT_Z", () => {
  assert.equal(cssZ(".livento-order-tag"), DEFAULT_Z.order_tag);
});

test("the CSS background z matches DEFAULT_Z", () => {
  assert.equal(cssZ(".livento-output-background,\n.livento-output-light"), DEFAULT_Z.background);
});
