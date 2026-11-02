import assert from "node:assert/strict";
import { test } from "node:test";
import { assistantPresentation } from "../src/assistant.ts";
import { assertAssistantCore } from "../../../tools/assistant-acceptance.mjs";

const spatial = {
  launcherCount: 1,
  accessibleName: "Assistant",
  mediaCount: 0,
  decorative: true,
  layers: [...assistantPresentation.spatialLayers],
  width: 64,
  height: 64,
  pointerEvents: "auto",
  opacity: 1,
};

test("browser acceptance rejects duplicate, unnamed, image-based and clipped launchers", () => {
  assert.doesNotThrow(() => assertAssistantCore(spatial));
  for (const invalid of [
    { ...spatial, launcherCount: 2 },
    { ...spatial, accessibleName: "" },
    { ...spatial, mediaCount: 1 },
    { ...spatial, decorative: false },
    { ...spatial, layers: [] },
    { ...spatial, width: 32 },
    { ...spatial, height: 32 },
  ])
    assert.throws(() => assertAssistantCore(invalid));
});

test("browser acceptance rejects invisible and pointer-disabled launchers in every passive state", () => {
  assert.doesNotThrow(() => assertAssistantCore({ ...spatial, opacity: 0.72 }));
  assert.throws(() => assertAssistantCore({ ...spatial, opacity: 0 }));
  assert.throws(() => assertAssistantCore({ ...spatial, pointerEvents: "none" }));
});

import * as acceptance from "../../../tools/assistant-acceptance.mjs";
const gazeSamples = () => [
  { direction: "left", x: -1, y: 0 },
  { direction: "right", x: 1, y: 0 },
  { direction: "up", x: 0, y: -1 },
  { direction: "down", x: 0, y: 1 },
  { direction: "diagonal", x: 0.707, y: 0.707 },
  { direction: "partial", x: 0.438, y: 0 },
  { direction: "center", x: 0, y: 0 },
  { direction: "leave", x: 0, y: 0 },
  { direction: "blur", x: 0, y: 0 },
  { direction: "hidden", x: 0, y: 0 },
  { direction: "reduced", x: 0, y: 0 },
  { direction: "touch", x: 0, y: 0 },
];
test("gaze acceptance requires every direction, eased partial and all centered fallbacks", () => {
  assert.equal(typeof acceptance.assertAssistantGazeTracking, "function");
  assert.doesNotThrow(() => acceptance.assertAssistantGazeTracking(gazeSamples()));
  for (const invalid of [
    gazeSamples().slice(1),
    gazeSamples().map((s) => (s.direction === "left" ? { ...s, x: 1 } : s)),
    gazeSamples().map((s) => (s.direction === "center" ? { ...s, x: 0.5 } : s)),
    gazeSamples().map((s) => (s.direction === "right" ? { ...s, x: 1.2 } : s)),
    gazeSamples().map((s) =>
      s.direction === "reduced" || s.direction === "touch" ? { ...s, y: 0.5 } : s,
    ),
  ])
    assert.throws(() => acceptance.assertAssistantGazeTracking(invalid));
});
