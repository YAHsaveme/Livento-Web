import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateSpokenMinutes,
  joinParts,
  partLabel,
  splitParts,
} from "../src/features/studio-actions/scriptParts.ts";

test("parts round-trip through the saved text", () => {
  const text = "Chào cả nhà.\n\nQuần kaki giá 199.000 đ.\n\nHẹn gặp lại.";
  assert.deepEqual(splitParts(text), ["Chào cả nhà.", "Quần kaki giá 199.000 đ.", "Hẹn gặp lại."]);
  assert.equal(joinParts(splitParts(text)), text);
});

test("empty parts are dropped and a single text stays one part", () => {
  assert.deepEqual(splitParts("  \n\n  "), []);
  assert.equal(joinParts(["a", "  ", "b "]), "a\n\nb");
  assert.deepEqual(splitParts("Một đoạn duy nhất."), ["Một đoạn duy nhất."]);
});

test("labels follow position across products", () => {
  assert.equal(partLabel(0, 2, 0, 4), "Mở đầu buổi live");
  assert.equal(partLabel(0, 2, 1, 4), "Giới thiệu sản phẩm");
  assert.equal(partLabel(1, 2, 0, 4), "Chuyển sang sản phẩm này");
  assert.equal(partLabel(1, 2, 3, 4), "Lời kết buổi live");
  assert.equal(partLabel(0, 2, 3, 4), "Phần 4");
  assert.equal(partLabel(0, 1, 0, 1), "Lời KOL AI nói về sản phẩm này");
});

test("spoken length is estimated from the text and ignores extra whitespace", () => {
  assert.equal(estimateSpokenMinutes([]), 0);
  assert.equal(estimateSpokenMinutes(["a".repeat(9 * 60 * 20)]), 20);
  assert.equal(estimateSpokenMinutes(["a".repeat(9 * 60 * 10), "   "]), 10);
});
