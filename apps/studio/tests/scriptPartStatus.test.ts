import assert from "node:assert/strict";
import test from "node:test";
import {
  REASON_TEXT,
  attentionSummary,
  partHeading,
  partReason,
  partStatus,
  rewriteSucceeded,
  serverSendsStatus,
  structuredParts,
} from "../src/features/studio-actions/scriptPartStatus.ts";
import { blockNeedsConfirmation } from "../src/features/studio-actions/scriptParts.ts";

const fallback = {
  segment_index: 2,
  display_text: "Giá 199.000 đ.",
  part_id: "p3",
  segment_id: "s3",
  source: "fallback" as const,
  fallback_reason_code: "coverage_missing",
};
const block = { text: fallback.display_text, segmentIndex: 2 };
const legacy = { segment_index: 2, display_text: "x" };
const legacyBlock = { text: "x", segmentIndex: 2 };

test("older servers send no source: no AI label, only the rewrite flag shows attention", () => {
  assert.deepEqual(partStatus(legacyBlock, legacy), { kind: "unknown" });
  assert.deepEqual(partStatus(legacyBlock, { ...legacy, source: null }), { kind: "unknown" });
  assert.deepEqual(partStatus(legacyBlock, { ...legacy, source: "bogus" as never }), {
    kind: "unknown",
  });
  assert.deepEqual(partStatus(legacyBlock, { ...legacy, needs_regeneration: true }), {
    kind: "attention",
    reason: null,
    known: false,
  });
  assert.equal(serverSendsStatus([{ parts: [legacy] }]), false);
  assert.equal(serverSendsStatus([{ parts: [legacy], needs_attention_count: 0 }]), true);
  assert.equal(serverSendsStatus([{ parts: [fallback] }]), true);
});

test("each source maps to one status; reasons are friendly and unknown codes are safe", () => {
  const at = (source: string) => partStatus(block, { ...fallback, source: source as never }).kind;
  assert.equal(at("llm"), "llm");
  assert.equal(at("manual"), "manual");
  assert.deepEqual(partStatus(block, fallback), {
    kind: "attention",
    reason: "coverage_missing",
    known: true,
  });
  assert.equal(partReason({ ...fallback, fallback_reason_code: "CLAIM_FACTUAL" }), "unknown");
  assert.equal(partReason({ ...fallback, fallback_reason_code: undefined }), "unknown");
  for (const text of Object.values(REASON_TEXT)) assert.doesNotMatch(text, /_|claim|guard|token/i);
  assert.equal(REASON_TEXT.coverage_missing, "Chưa giữ đủ thông tin");
  assert.equal(REASON_TEXT.provider_unavailable, "Chưa kết nối được để viết lại");
});

test("editing hides the fallback warning at once, undo brings it back, spacing does not count", () => {
  assert.deepEqual(partStatus({ ...block, text: "Giá 150.000 đ." }, fallback), {
    kind: "manual",
    unsaved: true,
  });
  assert.equal(partStatus({ ...block, text: "  Giá 199.000   đ.\n" }, fallback).kind, "attention");
  assert.equal(partStatus(block, fallback).kind, "attention");
  assert.equal(blockNeedsConfirmation({ ...block, text: "Giá  199.000 đ. " }, [fallback]), false);
  assert.equal(blockNeedsConfirmation({ ...block, text: "khác" }, [fallback]), true);
});

test("added and recovered blocks never claim an AI source", () => {
  assert.deepEqual(partStatus({ text: "tự viết" }, undefined), { kind: "added" });
  assert.deepEqual(partStatus({ text: "cũ", recovered: true }, undefined), { kind: "unknown" });
});

test("summary counts the parts on screen and links to the right card", () => {
  const llm = { segment_index: 0, display_text: "a", source: "llm" as const };
  const second = { ...fallback, segment_index: 5, display_text: "b" };
  const one = {
    productID: "p",
    name: "Áo denim",
    blocks: [{ text: "a", segmentIndex: 0 }, block, { text: "b", segmentIndex: 5 }],
    serverParts: [llm, fallback, second],
  };
  const single = attentionSummary([one])!;
  assert.equal(single.text, "2 phần cần xem");
  assert.deepEqual(
    single.links.map((link) => [link.partIndex, link.label]),
    [
      [1, "Phần 2"],
      [2, "Phần 3"],
    ],
  );
  const edited = { ...one, blocks: [one.blocks[0], { ...block, text: "tôi sửa" }, one.blocks[2]] };
  assert.equal(attentionSummary([edited])!.count, 1);
  const several = attentionSummary([one, { ...one, productID: "q", name: "Quần", blocks: [] }])!;
  assert.equal(several.links[0].label, "Áo denim · phần 2");
  assert.equal(attentionSummary([{ ...one, blocks: [one.blocks[0]] }]), null);
  assert.deepEqual(attentionSummary([{ productID: "p", name: "A", blocks: [], serverCount: 2 }]), {
    count: 2,
    text: "2 phần cần xem",
    links: [],
  });
});

test("headings carry the card number", () => {
  assert.equal(partHeading(3, "Giới thiệu sản phẩm", false), "Phần 3 · Giới thiệu sản phẩm");
  assert.equal(partHeading(4, "Phần 4", false), "Phần 4");
  assert.equal(partHeading(1, "Lời KOL AI nói", true), "Lời KOL AI nói");
});

test("a rewrite only succeeds when the part is now AI-written", () => {
  const written = { ...fallback, source: "llm" as const, display_text: "mới" };
  assert.equal(rewriteSucceeded(fallback, written), true);
  // The server answered and made a new version, but the part is still the fallback.
  assert.equal(rewriteSucceeded(fallback, { ...fallback, display_text: "mới" }), false);
  assert.equal(rewriteSucceeded(fallback, { ...written, display_text: "  " }), false);
  const old = { segment_index: 2, display_text: "a", needs_regeneration: true };
  assert.equal(rewriteSucceeded(old, { ...old, display_text: "b" }), false);
  assert.equal(rewriteSucceeded(old, { segment_index: 2, display_text: "b" }), true);
});

test("structured save sends ids and text only, in display order", () => {
  const blocks = [
    { text: "mới thêm" },
    { text: " Giá  \n\n thêm ", segmentIndex: 2 },
    { text: "  " },
  ];
  assert.deepEqual(structuredParts(blocks, [fallback]), [
    { display_text: "mới thêm" },
    { part_id: "p3", segment_id: "s3", display_text: "Giá  \n\n thêm" },
  ]);
});
