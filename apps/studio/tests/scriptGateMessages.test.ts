import { test } from "node:test";
import assert from "node:assert/strict";
import {
  gateViolationView,
  splitGateViolations,
  scriptGateMessage,
} from "../src/features/studio-actions/scriptGateMessages.ts";

test("gate violations show the first quoted price or number with a Vietnamese explanation", () => {
  for (const [rule_id, message, snippet] of [
    ["CLAIM_PRICE", "Price '299.000d' is not among the authoritative product prices.", "299.000d"],
    ["CLAIM_FACTUAL", "Number '12 gio' contradicts the approved claim.", "12 gio"],
  ]) {
    assert.deepEqual(gateViolationView({ rule_id, message }), {
      text: scriptGateMessage(rule_id),
      snippet,
    });
  }
});

test("gate snippets handle Python repr delimiters, escaped quotes and surrounding space", () => {
  for (const [message, expected] of [
    [`Claim ' a "b" c ' is not allowed; 'later' is ignored.`, `a "b" c`],
    [`Claim " a 'b' c " is not allowed.`, "a 'b' c"],
    [String.raw`Claim ' a \'b\' c ' is not allowed.`, "a 'b' c"],
    [String.raw`Claim " a \"b\" c " is not allowed.`, `a "b" c`],
  ]) {
    const snippet = gateViolationView({ message, rule_id: "CLAIM_FACTUAL" }).snippet;
    assert.equal(snippet, expected);
  }
});

test("gate snippets are absent for missing, unquoted, unclosed or blank messages", () => {
  for (const message of [undefined, "No approved claim", "Claim 'unfinished", "Claim '  '"]) {
    assert.deepEqual(gateViolationView({ message }), {
      text: scriptGateMessage(),
      snippet: null,
    });
  }
});

test("gate snippets cap long quoted text at 120 characters including the ellipsis", () => {
  assert.equal(
    gateViolationView({ message: `'${"a".repeat(121)}'` }).snippet,
    `${"a".repeat(119)}…`,
  );
  assert.equal(gateViolationView({ message: `'${"a".repeat(120)}'` }).snippet, "a".repeat(120));
});

test("script errors name the failed check in Vietnamese and keep unknown codes bounded", () => {
  assert.match(scriptGateMessage("CLAIM_PRICE"), /Giá.*chưa khớp/);
  assert.match(scriptGateMessage("REPETITION_CROSS"), /lặp.*giữa các phần/);
  assert.match(scriptGateMessage("NEW_RULE"), /NEW_RULE/);
  assert.doesNotMatch(scriptGateMessage("secret=bad body"), /secret/);
});

test("a part that is too long says so plainly and offers the way out", () => {
  assert.match(
    scriptGateMessage("SPEECH_DURATION_SEGMENT"),
    /dài hơn giới hạn của một phần.*rút ngắn hoặc tách thành hai phần/,
  );
});

test("the too-long message also fits text the owner wrote: no AI claim, no hard-coded seconds", () => {
  assert.doesNotMatch(
    scriptGateMessage("SPEECH_DURATION_SEGMENT"),
    /AI không viết được|lấy nguyên từ thông tin sản phẩm|\d+ giây/,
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

test("warnings are separated from errors and missing severity remains an error", () => {
  const legacy = { message: "Legacy finding", rule_id: "CLAIM_PRICE" };
  const error = { message: "Error", severity: "error" as const };
  const warning = {
    message: "Warning '299.000d'",
    rule_id: "CLAIM_PRICE",
    severity: "warning" as const,
  };
  assert.deepEqual(splitGateViolations([legacy, warning, error]), {
    errors: [legacy, error],
    warnings: [warning],
  });
  assert.deepEqual(splitGateViolations([]), { errors: [], warnings: [] });
  assert.deepEqual(gateViolationView(warning), {
    text: scriptGateMessage("CLAIM_PRICE"),
    snippet: "299.000d",
  });
});
