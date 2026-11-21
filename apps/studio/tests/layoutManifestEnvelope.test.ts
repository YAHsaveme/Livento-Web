import assert from "node:assert/strict";
import { test } from "node:test";
import { unwrapManifest } from "../src/layoutManifestEnvelope.ts";

const manifest = { minimal: true, overlay_token: "tok", title: "t", cast: [] };

test("unwraps a manifest wrapped in the API envelope", () => {
  assert.deepEqual(unwrapManifest({ success: true, data: manifest, request_id: "r" }), manifest);
});

test("leaves a bare manifest unchanged", () => {
  assert.deepEqual(unwrapManifest(manifest), manifest);
});

test("rejects payloads that are not objects", () => {
  for (const bad of [
    null,
    undefined,
    "x",
    7,
    [],
    { success: true, data: null },
    { success: true, data: "x" },
  ])
    assert.throws(() => unwrapManifest(bad), /not an object/, JSON.stringify(bad));
});
