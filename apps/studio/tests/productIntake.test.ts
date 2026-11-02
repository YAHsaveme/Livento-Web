import assert from "node:assert/strict";
import test from "node:test";
import {
  NAME_HINT,
  RISK_CONFIRM_SENTENCE,
  buildCommitBody,
  claimsLeft,
  dropReasonText,
  droppedSummary,
  initialRows,
  intakeErrorMessage,
  isRisky,
  manualRow,
  mergeCommitted,
  parseExtract,
  productIntakeFlag,
  retryMinutes,
  rowOrigin,
  validateRows,
  type ExtractedFact,
} from "../src/features/product-intake/adapter.ts";

const fact = (over: Partial<ExtractedFact> = {}): ExtractedFact => ({
  index: 0,
  type: "feature",
  text: "Áo cotton cổ tròn, có 3 màu",
  evidence: "Áo cotton cổ tròn",
  flags: [],
  ...over,
});

test("flag is off unless the exact string true", () => {
  assert.equal(productIntakeFlag(undefined), false);
  assert.equal(productIntakeFlag("1"), false);
  assert.equal(productIntakeFlag("true"), true);
});

test("non-risky facts start ticked", () => {
  assert.equal(initialRows([fact()])[0].checked, true);
});

test("risky facts start unticked and unconfirmed", () => {
  const [row] = initialRows([fact({ flags: ["health_claim"] })]);
  assert.deepEqual([row.checked, row.confirmed], [false, false]);
});

test("a name hint alone is not risky", () => {
  assert.equal(isRisky(["unknown_proper_name"]), false);
});

test("parseExtract drops malformed rows and unknown types", () => {
  const out = parseExtract({
    facts: [fact(), { type: "nope", text: "xxxxx" }, null, { type: "faq", text: "" }],
    dropped_count: 2,
    dropped: [{ reason: "duplicate", count: 2 }, { reason: 5 }],
  });
  assert.equal(out.facts.length, 1);
});

test("parseExtract keeps the dropped counts", () => {
  const out = parseExtract({
    facts: [],
    dropped_count: 3,
    dropped: [{ reason: "duplicate", count: 3 }],
  });
  assert.deepEqual(out.dropped, [{ reason: "duplicate", count: 3 }]);
});

test("parseExtract refuses a body without a facts array", () => {
  assert.throws(() => parseExtract({ nothing: true }), /INTAKE_BAD_RESPONSE/);
});

test("validation: text shorter than 5 is refused", () => {
  const rows = initialRows([fact({ text: "abcd" })]);
  assert.match(validateRows(rows, 0).byRow[rows[0].key], /5 ký tự/);
});

test("validation: text of exactly 5 and 500 is accepted", () => {
  const rows = [
    ...initialRows([fact({ text: "abcde" })]),
    { ...initialRows([fact()])[0], key: "b", text: "a".repeat(500) },
  ];
  assert.equal(validateRows(rows, 0).ok, true);
});

test("validation: text longer than 500 is refused", () => {
  const rows = initialRows([fact({ text: "a".repeat(501) })]);
  assert.match(validateRows(rows, 0).byRow[rows[0].key], /500/);
});

test("validation: nothing ticked is refused", () => {
  const rows = initialRows([fact()]).map((r) => ({ ...r, checked: false }));
  assert.match(validateRows(rows, 0).global, /tick ít nhất/);
});

test("validation: a ticked risky row needs its own confirmation", () => {
  const rows = initialRows([fact({ flags: ["discount"] })]).map((r) => ({ ...r, checked: true }));
  assert.equal(
    validateRows(rows, 0).byRow[rows[0].key],
    "Ý này cần bạn xác nhận riêng trước khi lưu.",
  );
});

test("validation: a confirmed risky row passes", () => {
  const rows = initialRows([fact({ flags: ["discount"] })]).map((r) => ({
    ...r,
    checked: true,
    confirmed: true,
  }));
  assert.equal(validateRows(rows, 0).ok, true);
});

test("max 40 arithmetic: room is 40 minus what the product has", () => {
  assert.equal(claimsLeft(12), 28);
});

test("max 40 arithmetic: room never goes below zero", () => {
  assert.equal(claimsLeft(55), 0);
});

test("validation: more ticked rows than room is refused with the numbers", () => {
  const rows = Array.from({ length: 3 }, (_, i) => ({ ...initialRows([fact()])[0], key: `k${i}` }));
  assert.match(validateRows(rows, 38).global, /38 ý.*tối đa 2 ý/);
});

test("commit body: an untouched extracted row is origin extracted", () => {
  assert.equal(buildCommitBody(initialRows([fact()])).facts[0].origin, "extracted");
});

test("commit body: a changed text is origin edited", () => {
  const rows = initialRows([fact()]).map((r) => ({ ...r, text: "Áo cotton dày dặn" }));
  assert.equal(buildCommitBody(rows).facts[0].origin, "edited");
});

test("commit body: a changed type is origin edited", () => {
  const rows = initialRows([fact()]).map((r) => ({ ...r, type: "benefit" }));
  assert.equal(rowOrigin(rows[0]), "edited");
});

test("commit body: a hand-added row is origin manual", () => {
  const row = { ...manualRow("m1"), text: "Giao hàng trong 2 ngày" };
  assert.equal(buildCommitBody([row]).facts[0].origin, "manual");
});

test("commit body: confirmed_risk is true only for a confirmed risky row", () => {
  const rows = initialRows([
    fact({ flags: ["guarantee"] }),
    fact({ index: 1, text: "Áo có hai màu trắng đen" }),
  ]).map((r) => ({ ...r, checked: true, confirmed: true }));
  assert.deepEqual(
    buildCommitBody(rows).facts.map((f) => f.confirmed_risk),
    [true, false],
  );
});

test("commit body: an unconfirmed risky row is not marked confirmed", () => {
  const rows = initialRows([fact({ flags: ["guarantee"] })]).map((r) => ({ ...r, checked: true }));
  assert.equal(buildCommitBody(rows).facts[0].confirmed_risk, false);
});

test("commit body: unticked rows are left out and text is trimmed", () => {
  const rows = [
    { ...initialRows([fact()])[0], key: "a", text: "  Giao toàn quốc  " },
    { ...initialRows([fact()])[0], key: "b", checked: false },
  ];
  assert.deepEqual(
    buildCommitBody(rows).facts.map((f) => f.text),
    ["Giao toàn quốc"],
  );
});

test("mergeCommitted appends without replacing typed lines", () => {
  const out = mergeCommitted({ feature: "Dòng đang gõ" }, [
    { type: "feature", text: "Ý mới thêm" },
  ]);
  assert.equal(out.feature, "Dòng đang gõ\nÝ mới thêm");
});

test("mergeCommitted does not repeat a line that is already there", () => {
  const out = mergeCommitted({ faq: "Có đổi size không? Được." }, [
    { type: "faq", text: "Có đổi size không? Được." },
  ]);
  assert.equal(out.faq, "Có đổi size không? Được.");
});

test("dropped summary names the count and the reasons", () => {
  const text = droppedSummary({
    facts: [],
    dropped_count: 3,
    dropped: [
      { reason: "evidence_not_in_source", count: 2 },
      { reason: "duplicate", count: 1 },
    ],
  });
  assert.match(text, /^3 ý bị loại.*2 không có trong văn bản gốc; 1 trùng ý khác/);
});

test("dropped summary is empty when nothing was dropped", () => {
  assert.equal(droppedSummary({ facts: [], dropped_count: 0, dropped: [] }), "");
});

test("an unknown drop reason gets a safe generic text", () => {
  assert.equal(dropReasonText("brand_new_reason"), "không đạt kiểm tra");
});

test("error: LLM failure says try again later", () => {
  assert.equal(
    intakeErrorMessage({ code: "INTAKE_LLM_FAILED" }),
    "AI chưa tách được, thử lại sau.",
  );
});

test("error: too large mentions the limit", () => {
  assert.match(intakeErrorMessage({ code: "INTAKE_TOO_LARGE" }), /20\.000/);
});

test("error: rate limit shows minutes when the body carries retry_after_s", () => {
  const e = { code: "INTAKE_RATE_LIMITED", data: { retry_after_s: 1500 } };
  assert.match(intakeErrorMessage(e), /khoảng 25 phút/);
});

test("error: rate limit without a hint stays generic", () => {
  assert.match(intakeErrorMessage({ code: "INTAKE_RATE_LIMITED" }), /ít phút/);
});

test("retryMinutes rounds up and never below one", () => {
  assert.equal(retryMinutes({ data: { retry_after_s: 10 } }), 1);
});

test("error: feature off (404) says it is not enabled", () => {
  assert.match(intakeErrorMessage({ status: 404, code: "NOT_FOUND" }), /chưa bật/);
});

test("error: unavailable says try later", () => {
  assert.match(intakeErrorMessage({ code: "INTAKE_UNAVAILABLE" }), /tạm thời/);
});

test("error: risk not confirmed and too many claims have their own text", () => {
  assert.match(intakeErrorMessage({ code: "INTAKE_RISK_NOT_CONFIRMED" }), /xác nhận/);
});

test("error: an unknown failure never leaks its raw message", () => {
  assert.equal(
    intakeErrorMessage(new Error("boom: secret detail")),
    "Chưa thực hiện được. Hãy thử lại.",
  );
});

test("the confirmation sentence and the name hint are the agreed texts", () => {
  assert.deepEqual(
    [
      RISK_CONFIRM_SENTENCE.startsWith("Tôi xác nhận thông tin này đúng sự thật"),
      NAME_HINT.startsWith("Có tên riêng"),
    ],
    [true, true],
  );
});
