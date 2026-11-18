import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateSpokenMinutes,
  joinParts,
  partLabel,
  splitParts,
  scriptBlocks,
  blockNeedsConfirmation,
  pasteIntoBlocks,
} from "../src/features/studio-actions/scriptParts.ts";

test("pasting two paragraphs fills the box and adds the second one below", () => {
  const blocks = [
    { text: "", segmentIndex: 0 },
    { text: "Phần sau", segmentIndex: 1 },
  ];
  const result = pasteIntoBlocks(
    blocks,
    0,
    { start: 0, end: 0 },
    "Một.\r\n\r\nHai.\n\nBa.",
    () => "k",
  );
  assert.deepEqual(result, {
    blocks: [
      { text: "Một.", segmentIndex: 0 },
      { text: "Hai.", key: "k" },
      { text: "Ba.", key: "k" },
      { text: "Phần sau", segmentIndex: 1 },
    ],
    focusIndex: 2,
  });
});

test("pasting keeps the text around the cursor and ignores single paragraphs", () => {
  const blocks = [{ text: "Đầu cuối" }];
  const result = pasteIntoBlocks(blocks, 0, { start: 3, end: 3 }, "A\n\nB", () => "k");
  assert.deepEqual(result?.blocks, [{ text: "ĐầuA" }, { text: "B cuối", key: "k" }]);
  assert.equal(
    pasteIntoBlocks(blocks, 0, { start: 0, end: 0 }, "Một dòng\nhai dòng", () => "k"),
    null,
  );
});

test("an AI segment with two paragraphs is one editable block", () => {
  const text = "Giới thiệu sản phẩm.\n\nThanh toán khi nhận hàng.";
  assert.deepEqual(scriptBlocks(text, [{ segment_index: 7, display_text: text }]), [
    { text, segmentIndex: 7 },
  ]);
});

test("edited AI blocks need confirmation; manual blocks have no AI target", () => {
  const source = [{ segment_index: 7, display_text: "Bản AI" }];
  const block = scriptBlocks("Bản AI", source)[0];
  assert.equal(blockNeedsConfirmation(block, source), false);
  assert.equal(blockNeedsConfirmation({ ...block, text: "Tôi đã sửa" }, source), true);
  assert.deepEqual(scriptBlocks("Tôi tự viết", []), [{ text: "Tôi tự viết" }]);
  assert.deepEqual(scriptBlocks("Bản đã lưu khác", source), [
    { text: "Bản đã lưu khác", recovered: true },
  ]);
});

test("multiple AI blocks keep server segment identity including zero and paragraph whitespace", () => {
  const source = [
    { segment_index: 0, display_text: "Mở đầu.\r\n\r\nThanh toán khi nhận hàng." },
    { segment_index: 9, display_text: "Lời kết." },
  ];
  const blocks = scriptBlocks("Mở đầu.\n\nThanh toán khi nhận hàng.\n\nLời kết.", source);
  assert.equal(blocks.length, 2);
  assert.deepEqual(
    blocks.map((block) => block.segmentIndex),
    [0, 9],
  );
  assert.match(blocks[0].text, /Thanh toán khi nhận hàng/);
});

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
  assert.equal(partLabel(0, 1, 0, 1), "Lời Người dẫn AI nói về sản phẩm này");
});

test("spoken length is estimated from the text and ignores extra whitespace", () => {
  assert.equal(estimateSpokenMinutes([]), 0);
  assert.equal(estimateSpokenMinutes(["a".repeat(9 * 60 * 20)]), 20);
  assert.equal(estimateSpokenMinutes(["a".repeat(9 * 60 * 10), "   "]), 10);
});
