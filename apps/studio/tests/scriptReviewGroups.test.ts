import { test } from "node:test";
import assert from "node:assert/strict";
import {
  approveRestConfirmText,
  bulkApproveConfirmText,
  bulkProductFor,
  flaggedSnapshot,
  groupPartIndexes,
  planApproveRest,
  planBulkApprove,
  type BulkProduct,
} from "../src/features/studio-actions/scriptReviewGroups.ts";
import type { MerchantScriptPart } from "../src/types.ts";

const part = (index: number, source?: "llm" | "fallback" | "manual"): MerchantScriptPart => ({
  part_id: `p${index}`,
  segment_index: index,
  display_text: `Lời ${index}`,
  ...(source ? { source } : {}),
});
const block = (index: number, text = `Lời ${index}`) => ({
  text,
  partId: `p${index}`,
  segmentIndex: index,
});

// ---- grouping follows the server state at load, never the text on screen ----

const atLoad = [part(0, "llm"), part(1, "fallback"), part(2, "llm"), part(3, "fallback")];

test("the snapshot holds only the parts the server flagged", () => {
  assert.deepEqual([...flaggedSnapshot(atLoad)].sort(), ["p1", "p3"]);
});

test("flagged parts go to 'Cần xem' and the rest to 'Không có cảnh báo'", () => {
  const groups = groupPartIndexes(
    [0, 1, 2, 3].map((i) => block(i)),
    atLoad,
    flaggedSnapshot(atLoad),
  );
  assert.deepEqual(groups, { open: [1, 3], clear: [0, 2] });
});

test("a flagged part the owner is typing in stays in 'Cần xem'", () => {
  const snapshot = flaggedSnapshot(atLoad);
  const typing = [block(0), block(1, "Tôi đang gõ lại phần này"), block(2), block(3)];
  assert.deepEqual(groupPartIndexes(typing, atLoad, snapshot).open, [1, 3]);
});

test("a flagged part that was rewritten (the server now says llm) stays in 'Cần xem'", () => {
  const snapshot = flaggedSnapshot(atLoad);
  const afterRewrite = [part(0, "llm"), part(1, "llm"), part(2, "llm"), part(3, "fallback")];
  assert.deepEqual(
    groupPartIndexes(
      [0, 1, 2, 3].map((i) => block(i)),
      afterRewrite,
      snapshot,
    ).open,
    [1, 3],
  );
});

test("a clean part never moves into 'Cần xem' by being edited", () => {
  const snapshot = flaggedSnapshot(atLoad);
  const edited = [block(0, "Đã sửa tay"), block(1), block(2), block(3)];
  assert.deepEqual(groupPartIndexes(edited, atLoad, snapshot).clear, [0, 2]);
});

test("a part the owner added stays open so what was typed is never hidden", () => {
  const snapshot = flaggedSnapshot(atLoad);
  const withNew = [block(0), block(1), { text: "Phần tự thêm", key: "l1" }];
  assert.deepEqual(groupPartIndexes(withNew, atLoad, snapshot), { open: [1, 2], clear: [0] });
});

test("an older server (no source, only the rewrite flag) is read the same way", () => {
  const legacy = [{ ...part(0), needs_regeneration: true }, part(1)];
  assert.deepEqual([...flaggedSnapshot(legacy)], ["p0"]);
});

// ---- bulk approve: only what the server vouches for ----

const product = (id: string, patch: Partial<BulkProduct> = {}): BulkProduct => ({
  productID: id,
  state: "REVIEWABLE",
  versionID: `v-${id}`,
  dirty: false,
  partCount: 3,
  flaggedCount: 0,
  trusted: true,
  ...patch,
});

const item = (parts: MerchantScriptPart[] | undefined, count: number | undefined) => ({
  state: "REVIEWABLE",
  current_version_id: "v1",
  current_version: parts ? { parts } : null,
  needs_attention_count: count,
});

test("bulk approve takes a product only when it passed the check and has no flagged part", () => {
  const plan = planBulkApprove([product("a"), product("b", { flaggedCount: 2 })]);
  assert.deepEqual(plan.productIDs, ["a"]);
});

test("bulk approve sends the version id of each approved product only", () => {
  const plan = planBulkApprove([product("a"), product("b", { flaggedCount: 1 })]);
  assert.deepEqual(plan.versionIDs, { a: "v-a" });
});

test("bulk approve never takes a product with unsaved edits", () => {
  assert.deepEqual(planBulkApprove([product("a", { dirty: true })]).productIDs, []);
});

test("bulk approve never takes a product that has not passed the check", () => {
  assert.deepEqual(planBulkApprove([product("a", { state: "GATE_FAILED" })]).productIDs, []);
});

test("bulk approve skips a product without a version id", () => {
  assert.deepEqual(planBulkApprove([product("a", { versionID: "" })]).productIDs, []);
});

test("bulk approve skips a product with no parts", () => {
  assert.deepEqual(planBulkApprove([product("a", { partCount: 0 })]).productIDs, []);
});

test("bulk approve skips a product the server did not vouch for", () => {
  assert.deepEqual(planBulkApprove([product("a", { trusted: false })]).productIDs, []);
});

test("an approved product is neither in the batch nor counted as held", () => {
  const plan = planBulkApprove([product("a", { state: "APPROVED" }), product("b")]);
  assert.equal(plan.heldProducts, 0);
});

test("held products and their flagged parts are counted for the confirmation", () => {
  const plan = planBulkApprove([
    product("a"),
    product("b", { flaggedCount: 3 }),
    product("c", { flaggedCount: 1 }),
  ]);
  assert.deepEqual([plan.heldProducts, plan.heldFlagged], [2, 4]);
});

test("the bulk confirmation states exact counts of what is approved and what still needs a look", () => {
  const plan = planBulkApprove([product("a"), product("b", { flaggedCount: 4 })]);
  assert.match(
    bulkApproveConfirmText(plan),
    /Duyệt 1 sản phẩm không có phần nào cần xem \(3 phần\)\?[\s\S]*Còn 1 sản phẩm chưa duyệt, trong đó 4 phần cần xem/,
  );
});

test("the bulk confirmation leaves out the 'cần xem' clause when held products have no flagged part", () => {
  const plan = planBulkApprove([product("a"), product("b", { dirty: true })]);
  assert.doesNotMatch(bulkApproveConfirmText(plan), /trong đó \d+ phần cần xem/);
});

// ---- "no warning" is only believed when the server said so ----

const clean = [part(0, "llm"), part(1, "llm")];

test("a product with every part known, none flagged and a count of 0 is trusted", () => {
  assert.equal(bulkProductFor("a", item(clean, 0), false, 2).trusted, true);
});

test("a product without server parts is not trusted", () => {
  assert.equal(bulkProductFor("a", item(undefined, 0), false, 2).trusted, false);
});

test("a product with an empty part list is not trusted", () => {
  assert.equal(bulkProductFor("a", item([], 0), false, 2).trusted, false);
});

test("a product with a part of unknown source is not trusted", () => {
  assert.equal(bulkProductFor("a", item([part(0, "llm"), part(1)], 0), false, 2).trusted, false);
});

test("a product whose server count says parts need a look is not trusted", () => {
  assert.equal(bulkProductFor("a", item(clean, 1), false, 2).trusted, false);
});

test("a product whose server sent no count is not trusted", () => {
  assert.equal(bulkProductFor("a", item(clean, undefined), false, 2).trusted, false);
});

test("a product with a part still marked for a rewrite is not trusted", () => {
  const stale = [part(0, "llm"), { ...part(1, "llm"), needs_regeneration: true }];
  assert.equal(bulkProductFor("a", item(stale, 0), false, 2).trusted, false);
});

test("untrusted products never end up in the bulk batch", () => {
  const plan = planBulkApprove([bulkProductFor("a", item(undefined, 0), false, 2)]);
  assert.deepEqual(plan.productIDs, []);
});

test("flagged parts are counted from what the server sent", () => {
  const mixed = [part(0, "llm"), part(1, "fallback"), part(2, "fallback")];
  assert.equal(bulkProductFor("a", item(mixed, 2), false, 3).flaggedCount, 2);
});

// ---- the main Duyệt approves whatever is still waiting ----

test("after a partial approve, Duyệt still approves the remaining checked products", () => {
  const plan = planApproveRest([
    product("a", { state: "APPROVED" }),
    product("b", { flaggedCount: 2 }),
    product("c"),
  ]);
  assert.deepEqual(plan.productIDs, ["b", "c"]);
});

test("Duyệt sends the version id of each product it approves", () => {
  const plan = planApproveRest([product("a", { state: "APPROVED" }), product("b")]);
  assert.deepEqual(plan.versionIDs, { b: "v-b" });
});

test("Duyệt leaves products that have not passed the check for later and counts them", () => {
  const plan = planApproveRest([product("a"), product("b", { state: "GATE_FAILED" })]);
  assert.deepEqual([plan.productIDs, plan.notReady], [["a"], 1]);
});

test("Duyệt is blocked while any open product has unsaved edits", () => {
  const plan = planApproveRest([product("a"), product("b", { state: "DRAFT", dirty: true })]);
  assert.equal(plan.blocked, "unsaved");
});

test("Duyệt is blocked when a checked product has no version id", () => {
  assert.equal(planApproveRest([product("a", { versionID: "" })]).blocked, "no_version");
});

test("Duyệt is not blocked when everything open is saved and has a version", () => {
  assert.equal(planApproveRest([product("a"), product("b", { state: "APPROVED" })]).blocked, null);
});

test("nothing waiting means nothing to approve", () => {
  assert.deepEqual(planApproveRest([product("a", { state: "APPROVED" })]).productIDs, []);
});

test("the Duyệt confirmation states exact counts, including what stays open and what is done", () => {
  const plan = planApproveRest([
    product("a", { state: "APPROVED" }),
    product("b", { partCount: 5 }),
    product("c", { state: "GATE_FAILED" }),
  ]);
  assert.match(
    approveRestConfirmText(plan),
    /Duyệt 1 sản phẩm đã qua kiểm tra \(5 phần\)\.[\s\S]*Còn 1 sản phẩm chưa qua kiểm tra[\s\S]*1 sản phẩm đã được duyệt trước đó/,
  );
});
