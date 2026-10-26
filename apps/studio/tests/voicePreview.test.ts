import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultPreviewLine,
  previewErrorText,
  previewLine,
} from "../src/features/avatar-picker/voicePreview.ts";

test("a short sample line is what the voice reads, with spaces tidied", () => {
  assert.equal(previewLine("  Xin chào   các bạn.  "), "Xin chào các bạn.");
});

test("a missing or blank sample line falls back to the greeting", () => {
  assert.equal(previewLine(undefined), defaultPreviewLine);
  assert.equal(previewLine("   "), defaultPreviewLine);
});

test("a sample line over 300 characters falls back to the greeting", () => {
  assert.equal(previewLine("a".repeat(301)), defaultPreviewLine);
});

test("the greeting itself fits the 300 character limit of the API", () => {
  assert.ok(defaultPreviewLine.length <= 300);
});

test("a busy preview and an unavailable one say different things", () => {
  assert.notEqual(previewErrorText(429), previewErrorText(503));
});

test("an unknown failure still gets a message", () => {
  assert.ok(previewErrorText(undefined).length > 0);
});
