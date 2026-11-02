import { test } from "node:test";
import assert from "node:assert/strict";
import { scriptGateMessage } from "../src/features/studio-actions/scriptGateMessages.ts";

test("script errors name the failed check in Vietnamese and keep unknown codes bounded", () => {
  assert.match(scriptGateMessage("CLAIM_PRICE"), /Giá.*chưa khớp/);
  assert.match(scriptGateMessage("REPETITION_CROSS"), /lặp.*giữa các phần/);
  assert.match(scriptGateMessage("NEW_RULE"), /NEW_RULE/);
  assert.doesNotMatch(scriptGateMessage("secret=bad body"), /secret/);
});

test("a part that is too long says so plainly and offers the way out", () => {
  assert.match(
    scriptGateMessage("SPEECH_DURATION_SEGMENT"),
    /dài hơn 60 giây.*giữ thông tin gốc.*sửa hoặc xóa/,
  );
});

test("writer-side codes read as plain Vietnamese, never as the raw code", () => {
  for (const code of [
    "truncated",
    "coverage",
    "brand_repeat",
    "foreign_script",
    "hard_sell",
    "cta",
    "semantic_budget_exhausted",
  ])
    assert.doesNotMatch(scriptGateMessage(code), /_|guard|truncated|coverage|foreign|hard_sell/);
});

test("a name from the object prototype is not taken for a rule code", () => {
  assert.match(scriptGateMessage("constructor"), /Lời thoại chưa đạt một kiểm tra/);
});
