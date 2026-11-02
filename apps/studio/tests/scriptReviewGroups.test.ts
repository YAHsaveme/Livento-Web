import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BULK_APPROVE_LABEL,
  bulkApproveConfirmText,
  flaggedPartIndexes,
  planBulkApprove,
  type BulkProduct,
} from "../src/features/studio-actions/scriptReviewGroups.ts";
import type { MerchantScriptPart } from "../src/types.ts";

const part = (index: number, source: "llm" | "fallback"): MerchantScriptPart => ({
  part_id: `p${index}`,
  segment_index: index,
  display_text: `Lời ${index}`,
  source,
  fallback_reason_code: source === "fallback" ? "coverage_missing" : undefined,
});
const block = (index: number) => ({
  text: `Lời ${index}`,
  partId: `p${index}`,
  segmentIndex: index,
});

const product = (id: string, patch: Partial<BulkProduct> = {}): BulkProduct => ({
  productID: id,
  state: "REVIEWABLE",
  versionID: `v-${id}`,
  dirty: false,
  partCount: 3,
  flaggedCount: 0,
  ...patch,
});

test("only server-flagged (fallback) parts are listed as needing a look", () => {
  const server = [part(0, "llm"), part(1, "fallback"), part(2, "llm"), part(3, "fallback")];
  assert.deepEqual(flaggedPartIndexes([0, 1, 2, 3].map(block), server), [1, 3]);
});

test("a flagged part the owner edited is no longer flagged", () => {
  const server = [part(0, "llm"), part(1, "fallback")];
  const edited = [block(0), { ...block(1), text: "Tôi tự viết lại" }];
  assert.deepEqual(flaggedPartIndexes(edited, server), []);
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

test("the confirmation says how many products and parts are approved and how many need a look", () => {
  const plan = planBulkApprove([product("a"), product("b", { flaggedCount: 4 })]);
  assert.match(
    bulkApproveConfirmText(plan),
    /Duyệt 1 sản phẩm không có phần nào cần xem \(3 phần\)\?[\s\S]*Còn 1 sản phẩm chưa duyệt, trong đó 4 phần cần xem/,
  );
});

test("the button is labelled in plain Vietnamese", () => {
  assert.equal(BULK_APPROVE_LABEL, "Duyệt các phần không có cảnh báo");
});
