import assert from "node:assert/strict";
import test from "node:test";
import {
  REASON_TEXT,
  adoptSavedIds,
  attentionSummary,
  canRegenerate,
  noRegenerateNote,
  sentSnapshot,
  partHeading,
  partReason,
  partStatus,
  newLocalKey,
  serverPartFor,
  reconcileBlocks,
  rewriteOutcome,
  serverSendsStatus,
  structuredParts,
} from "../src/features/studio-actions/scriptPartStatus.ts";
import {
  blockNeedsConfirmation,
  scriptBlocks,
} from "../src/features/studio-actions/scriptParts.ts";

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
  assert.deepEqual(attentionSummary([{ productID: "p", name: "A", serverCount: 2 }]), {
    count: 2,
    text: "2 phần cần xem",
    links: [],
  });
});

test("headings carry the card number", () => {
  assert.equal(partHeading(3, "Giới thiệu sản phẩm", false), "Phần 3 · Giới thiệu sản phẩm");
  assert.equal(partHeading(4, "Phần 4", false), "Phần 4");
  assert.equal(partHeading(1, "Lời Người dẫn AI nói", true), "Lời Người dẫn AI nói");
});

test("a rewrite is done only when the server says the part is AI-written", () => {
  const written = { ...fallback, source: "llm" as const, display_text: "mới" };
  assert.equal(rewriteOutcome(written), "done");
  // The server answered and made a new version, but the part is still the fallback.
  assert.equal(rewriteOutcome({ ...fallback, display_text: "mới" }), "failed");
  assert.equal(rewriteOutcome({ ...written, display_text: "  " }), "failed");
  assert.equal(rewriteOutcome({ ...written, needs_regeneration: true }), "failed");
  assert.equal(rewriteOutcome(undefined), "failed");
  // No provenance at all: an older server cannot confirm, so it is never reported as success.
  assert.equal(rewriteOutcome({ segment_index: 2, display_text: "b" }), "unconfirmed");
  assert.equal(
    rewriteOutcome({ segment_index: 2, display_text: "b", needs_regeneration: true }),
    "failed",
  );
});

test("blocks follow the part id when the server renumbers or reorders parts", () => {
  const server = [
    { ...fallback, segment_index: 0, part_id: "part:b", display_text: "B" },
    { ...fallback, segment_index: 1, part_id: "part:a", display_text: "A" },
  ];
  const edited = { text: "A sửa", segmentIndex: 0, partId: "part:a" };
  // Index 0 is now part B, but the block still belongs to part A.
  assert.equal(serverPartFor(edited, server)?.display_text, "A");
  assert.equal(blockNeedsConfirmation(edited, server), true);
  const [moved] = reconcileBlocks([edited], server);
  assert.equal(moved.segmentIndex, 1);
  assert.equal(moved.text, "A sửa");
  assert.equal(reconcileBlocks([moved], server)[0], moved, "unchanged block keeps its identity");
  // A part that no longer exists loses its id instead of borrowing another part metadata.
  const [gone] = reconcileBlocks([{ text: "x", segmentIndex: 0, partId: "part:zzz" }], server);
  assert.equal(gone.partId, undefined);
  assert.equal(gone.segmentIndex, undefined);
  assert.equal(gone.recovered, true);
  assert.equal(partStatus(gone, serverPartFor(gone, server)).kind, "unknown");
});

test("scriptBlocks carries the part id; added parts have a local key that is never sent", () => {
  const blocks = scriptBlocks("A\n\nB", [
    { segment_index: 0, display_text: "A", part_id: "part:a" },
    { segment_index: 1, display_text: "B", part_id: "part:b" },
  ]);
  assert.deepEqual(
    blocks.map((block) => block.partId),
    ["part:a", "part:b"],
  );
  const key = newLocalKey();
  assert.notEqual(key, newLocalKey());
  const sent = structuredParts([{ text: "mới thêm", key }, blocks[0]], [fallback]);
  assert.deepEqual(sent[0], { display_text: "mới thêm" });
  assert.ok(!JSON.stringify(sent).includes(key));
});

test("removing every part clears the count; only an unloaded product uses the server count", () => {
  const loaded = { productID: "p", name: "A", blocks: [], serverParts: [fallback], serverCount: 2 };
  assert.equal(attentionSummary([loaded]), null);
  assert.equal(attentionSummary([{ ...loaded, blocks: undefined }])?.count, 2);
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

test("an older part with only a segment id is sent by segment id, never a made-up part id", () => {
  const legacyPart = {
    segment_index: 0,
    display_text: "Cũ",
    part_id: null as unknown as string,
    segment_id: "segment:aa11bb22",
  };
  const sent = structuredParts([{ text: "Cũ sửa", segmentIndex: 0 }], [legacyPart]);
  assert.deepEqual(sent, [{ segment_id: "segment:aa11bb22", display_text: "Cũ sửa" }]);
});

test("after a save, parts the owner added get the ids the server issued", () => {
  const old = { text: "Cũ", segmentIndex: 0, partId: "part:aa11bb22" };
  const added = { text: "Thêm", key: "k1" };
  const sent = sentSnapshot([old, added, { text: "  " }]);
  assert.deepEqual(
    sent.map((entry) => entry.key),
    [undefined, "k1"],
  );
  const saved = [
    { segment_index: 0, display_text: "Cũ", part_id: "part:aa11bb22" },
    {
      segment_index: 1,
      display_text: "Thêm",
      part_id: "part:cc33dd44",
      segment_id: "segment:cc33dd44",
    },
  ];
  // The owner kept typing after the request went out: the newer text stays.
  const typedLater = { ...added, text: "Thêm nữa" };
  const [first, second] = adoptSavedIds([old, typedLater], sent, saved);
  assert.equal(first, old);
  assert.equal(second.partId, "part:cc33dd44");
  assert.equal(second.segmentIndex, 1);
  assert.equal(second.text, "Thêm nữa");
  // The next save sends that id for it.
  assert.deepEqual(structuredParts([old, second], saved)[1], {
    part_id: "part:cc33dd44",
    segment_id: "segment:cc33dd44",
    display_text: "Thêm nữa",
  });
  // A part that came back with other text is not guessed.
  assert.equal(
    adoptSavedIds([added], sent.slice(1), [{ ...saved[1], display_text: "Khác" }])[0].partId,
    undefined,
  );
});

test("only parts the server can rewrite offer a rewrite", () => {
  const brief = { schema_version: 1, role: "highlight" };
  const llm = { segment_index: 0, display_text: "a", source: "llm" as const };
  assert.equal(canRegenerate({ ...llm, brief }), true);
  assert.equal(canRegenerate({ ...llm, source: "fallback", brief }), true);
  // AI source but no brief, or a part the owner wrote: nothing to rewrite from.
  assert.equal(canRegenerate(llm), false);
  assert.equal(canRegenerate({ ...llm, source: "manual" }), false);
  assert.equal(canRegenerate({ ...llm, source: "manual", brief }), true);
  // An older part (no source) may be asked about: the owner picks recap or intro.
  assert.equal(canRegenerate({ segment_index: 0, display_text: "a" }), true);
  assert.equal(canRegenerate(undefined), false);
  // The "you wrote it" wording is only for text the owner wrote.
  assert.match(noRegenerateNote({ ...llm, source: "manual" }), /^Phần bạn tự viết/);
  assert.equal(noRegenerateNote(llm), "Phần này chưa hỗ trợ tạo lại. Bạn có thể sửa trực tiếp.");
  assert.equal(
    noRegenerateNote({ ...llm, source: "fallback" }),
    "Phần này chưa hỗ trợ tạo lại. Bạn có thể sửa trực tiếp.",
  );
  assert.equal(noRegenerateNote({ ...llm, brief }), "");
});

test("regenerateReason says why the rewrite button cannot be used", async () => {
  const { regenerateReason } = await import("../src/features/studio-actions/scriptPartStatus.ts");
  const base = { canOperate: true, approved: false, rewriting: false, busy: false };
  assert.match(
    regenerateReason({ ...base, approved: true }),
    /đã duyệt.*Sửa lại kịch bản đã duyệt/,
  );
  assert.match(regenerateReason({ ...base, rewriting: true }), /lượt tạo lại chạy/);
  assert.match(regenerateReason({ ...base, busy: true }), /thao tác khác/);
  assert.match(regenerateReason({ ...base, remaining: 0, limit: 10 }), /hết lượt.*0\/10/);
  assert.equal(
    regenerateReason({ ...base, remaining: 7, limit: 10 }),
    "Còn 7/10 lượt soạn lại từng phần.",
  );
  assert.equal(regenerateReason(base), "");
});

test("regenerateReason never shows negative tries and locks on the failure limit", async () => {
  const { regenerateReason } = await import("../src/features/studio-actions/scriptPartStatus.ts");
  const base = { canOperate: true, approved: false, rewriting: false, busy: false };
  assert.match(regenerateReason({ ...base, remaining: -2, limit: 10 }), /hết lượt.*0\/10/);
  assert.match(
    regenerateReason({ ...base, remaining: 5, failureLimit: true }),
    /Phiên này.*sửa trực tiếp nội dung/,
  );
});
