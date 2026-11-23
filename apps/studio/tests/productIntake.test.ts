import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import {
  NAME_HINT,
  OTHER_PRODUCT_LABEL,
  applyRowChange,
  claimTextRejection,
  withRiskConfirmation,
  RISK_CONFIRM_SENTENCE,
  buildCommitBody,
  claimsLeft,
  confirmCommitRisk,
  createAndApproveClaim,
  dropReasonText,
  droppedSummary,
  initialRows,
  intakeErrorMessage,
  isRisky,
  manualRow,
  mergeCommitted,
  normalizeFlags,
  riskFlags,
  riskIndexes,
  parseExtract,
  productIntakeFlag,
  retryMinutes,
  rowOrigin,
  validateRows,
  type ExtractedFact,
} from "../src/features/product-intake/adapter.ts";
import { createProductIntakeApi } from "../src/api/productIntake.ts";
import { parseLines, planClaimChanges } from "../src/features/products/productFields.ts";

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

test("dropped summary names the count and the reasons, preferring the Runtime's label", () => {
  const text = droppedSummary({
    facts: [],
    dropped_count: 3,
    warnings: [],
    dropped: [
      { reason: "evidence_not_in_source", count: 2 },
      { reason: "duplicate", count: 1, label: "trùng ý khác" },
    ],
  });
  assert.equal(text, "2 ý bị loại vì không có trong văn bản gốc; 1 ý bị loại vì trùng ý khác.");
});

test("dropped summary is empty when nothing was dropped", () => {
  assert.equal(droppedSummary({ facts: [], dropped_count: 0, dropped: [], warnings: [] }), "");
});

test("parseExtract keeps policy warnings and tolerates a Runtime that sends none", () => {
  const facts = [
    { index: 0, type: "warranty", text: "Lỗi do nhà sản xuất đổi mới trong 7 ngày", evidence: "x" },
    { index: 1, type: "warranty", text: "Đổi trả trong 30 ngày", evidence: "y" },
  ];
  const message = "Hai ý về đổi trả/bảo hành có thời hạn khác nhau, hãy kiểm tra trước khi dùng";
  const out = parseExtract({
    facts,
    dropped_count: 0,
    warnings: [
      { code: "policy_period_conflict", kind: "return", facts: [0, 1], message },
      { code: 5 },
    ],
  });
  assert.deepEqual(out.warnings, [{ code: "policy_period_conflict", message, facts: [0, 1] }]);
  assert.deepEqual(parseExtract({ facts }).warnings, []);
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

const confirmedRisky = () => ({
  ...initialRows([fact({ flags: ["guarantee"] })])[0],
  checked: true,
  confirmed: true,
});

test("confirmation: editing the text withdraws it and flags the reset", () => {
  const next = applyRowChange(confirmedRisky(), { text: "Bảo hành trọn đời" });
  assert.deepEqual([next.confirmed, next.confirmReset], [false, true]);
});

test("confirmation: changing the type withdraws it", () => {
  assert.equal(applyRowChange(confirmedRisky(), { type: "warranty" }).confirmed, false);
});

test("confirmation: unticking withdraws it without the edit hint", () => {
  const next = applyRowChange(confirmedRisky(), { checked: false });
  assert.deepEqual([next.confirmed, next.confirmReset], [false, false]);
});

test("confirmation: ticking again does not restore an old confirmation", () => {
  const unticked = applyRowChange(confirmedRisky(), { checked: false });
  assert.equal(applyRowChange(unticked, { checked: true }).confirmed, false);
});

test("confirmation: ticking the confirm box clears the reset hint", () => {
  const edited = applyRowChange(confirmedRisky(), { text: "Bảo hành 5 năm" });
  assert.equal(applyRowChange(edited, { confirmed: true }).confirmReset, false);
});

test("confirmation: a change to the same text keeps it", () => {
  const row = confirmedRisky();
  assert.equal(applyRowChange(row, { text: row.text }).confirmed, true);
});

test("a ticked row with an invalid type is refused by validation", () => {
  const rows = initialRows([fact()]).map((r) => ({ ...r, type: "bogus" }));
  assert.equal(validateRows(rows, 0).byRow[rows[0].key], "Hãy chọn loại thông tin.");
});

test("after a commit the next save keeps the committed claim instead of archiving it", () => {
  const created = [{ id: "c1", type: "feature", text: "Áo cotton cổ tròn" }];
  const values = mergeCommitted({ feature: "" }, created);
  const shown = new Map([["c1", "Áo cotton cổ tròn"]]);
  const existing = [
    {
      id: "c1",
      product_id: "p",
      claim_type: "feature",
      claim_text: "Áo cotton cổ tròn",
      status: "approved" as const,
      created_at: "",
      updated_at: "",
    },
  ];
  const plan = planClaimChanges(existing, "feature", parseLines(values.feature), shown);
  assert.deepEqual([plan.archive.length, plan.create.length], [0, 0]);
});

test("a claim added elsewhere and absent from shown is never archived", () => {
  const values = mergeCommitted({ feature: "" }, [
    { id: "c1", type: "feature", text: "Áo cotton cổ tròn" },
  ]);
  const claim = (id: string, text: string) => ({
    id,
    product_id: "p",
    claim_type: "feature",
    claim_text: text,
    status: "approved" as const,
    created_at: "",
    updated_at: "",
  });
  const plan = planClaimChanges(
    [claim("c1", "Áo cotton cổ tròn"), claim("other", "Ý người khác thêm")],
    "feature",
    parseLines(values.feature),
    new Map([["c1", "Áo cotton cổ tròn"]]),
  );
  assert.equal(plan.archive.length, 0);
});

test("flag health (the Runtime name) makes a row risky and unticked", () => {
  const [row] = initialRows([fact({ flags: ["health"] })]);
  assert.deepEqual([isRisky(row.flags), row.checked], [true, false]);
});

test("flag health needs its own confirmation when ticked", () => {
  const rows = initialRows([fact({ flags: ["health"] })]).map((r) => ({ ...r, checked: true }));
  assert.equal(
    validateRows(rows, 0).byRow[rows[0].key],
    "Ý này cần bạn xác nhận riêng trước khi lưu.",
  );
});

test("the alias health_claim behaves like health", () => {
  const [row] = initialRows(parseExtract({ facts: [fact({ flags: ["health_claim"] })] }).facts);
  assert.deepEqual(
    [isRisky(row.flags), row.checked, riskFlags(row.flags)],
    [true, false, ["health"]],
  );
});

test("parseExtract normalises health_claim to health", () => {
  const out = parseExtract({ facts: [fact({ flags: ["health_claim", "health"] })] });
  assert.deepEqual(out.facts[0].flags, ["health"]);
});

test("buildCommitBody sends health even when the row carries the alias", () => {
  const rows = initialRows([fact({ flags: ["health_claim"] })]).map((r) => ({
    ...r,
    checked: true,
    confirmed: true,
  }));
  assert.deepEqual(buildCommitBody(rows).facts[0].flags, ["health"]);
});

test("normalizeFlags keeps the soft hint and the other risk names", () => {
  assert.deepEqual(normalizeFlags(["certification", "unknown_proper_name", "time_limited"]), [
    "certification",
    "unknown_proper_name",
    "time_limited",
  ]);
});

test("error: INTAKE_BUSY says the AI is busy", () => {
  assert.equal(
    intakeErrorMessage({ code: "INTAKE_BUSY", status: 503 }),
    "AI đang bận, thử lại sau ít phút.",
  );
});

test("error: PRODUCT_IN_USE explains the live session lock", () => {
  assert.equal(
    intakeErrorMessage({ code: "PRODUCT_IN_USE", status: 409 }),
    "Sản phẩm đang dùng trong một phiên đã kết nối avatar, chưa sửa được lúc này.",
  );
});

test("error: rate limit reads error.retry_after_s from the envelope error object", () => {
  const e = {
    code: "INTAKE_RATE_LIMITED",
    status: 429,
    details: { code: "INTAKE_RATE_LIMITED", retry_after_s: 900 },
  };
  assert.match(intakeErrorMessage(e), /khoảng 15 phút/);
});

test("error: the Retry-After header wins over the body", () => {
  const e = { code: "INTAKE_RATE_LIMITED", retryAfterS: 120, details: { retry_after_s: 900 } };
  assert.equal(retryMinutes(e), 2);
});

test("error: risk not confirmed counts error.indexes", () => {
  const e = { code: "INTAKE_RISK_NOT_CONFIRMED", details: { indexes: [0, 2] } };
  assert.match(intakeErrorMessage(e), /Còn 2 ý rủi ro/);
});

test("riskIndexes is empty when the API sent none", () => {
  assert.deepEqual(riskIndexes({ code: "INTAKE_RISK_NOT_CONFIRMED" }), []);
});

const recorder = (answer: unknown) => {
  const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
  const transport = {
    request: async (path: string, opts: { method?: string; body?: unknown }) => {
      calls.push({ path, method: opts.method, body: opts.body });
      return answer;
    },
  };
  return { calls, api: createProductIntakeApi(transport as never) };
};

test("extract goes to the ai-runtime products route", async () => {
  const { calls, api } = recorder({ facts: [], dropped_count: 0, dropped: [] });
  await api.extractProductIntake("t 1", "p/1", "mô tả");
  assert.equal(calls[0].path, "/workspaces/t%201/ai-runtime/products/p%2F1/intake/extract");
});

test("extract posts the pasted text", async () => {
  const { calls, api } = recorder({ facts: [], dropped_count: 0, dropped: [] });
  await api.extractProductIntake("t", "p", "mô tả");
  assert.deepEqual([calls[0].method, calls[0].body], ["POST", { text: "mô tả" }]);
});

test("extract returns the unwrapped data parsed", async () => {
  const { api } = recorder({
    facts: [fact()],
    dropped_count: 1,
    dropped: [{ reason: "duplicate", count: 1 }],
  });
  assert.equal((await api.extractProductIntake("t", "p", "x")).facts.length, 1);
});

test("commit goes to the ai-runtime products route with the facts", async () => {
  const { calls, api } = recorder({
    created: [{ id: "c1", type: "feature", text: "Áo cotton" }],
    skipped_duplicates: 2,
  });
  const out = await api.commitProductIntake("t", "p", []);
  assert.deepEqual(
    [calls[0].path, out.skipped_duplicates],
    ["/workspaces/t/ai-runtime/products/p/intake/commit", 2],
  );
  assert.deepEqual(out.warnings, []);
});

test("commit keeps meaningful string warnings from the server", async () => {
  const { api } = recorder({ warnings: ["Cần kiểm tra giá.", "", null, 3] });
  assert.deepEqual((await api.commitProductIntake("t", "p", [])).warnings, ["Cần kiểm tra giá."]);
});

test("the product editor keeps one key while a new product is saved (no remount, no lost paste)", () => {
  const panel = readFileSync(
    new URL("../src/components/ProductsPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panel, /key=\{editorKey\.current\}/);
  assert.doesNotMatch(panel, /key=\{editing === "new"/);
  const intake = readFileSync(
    new URL("../src/components/products/ProductIntakePanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(intake, /if \(before === "" && productID !== ""\) return;/);
});

test("ticking an other_product row includes it with no API risk confirmation", () => {
  const [row] = initialRows([fact({ flags: ["other_product"] })]);
  assert.equal(row.checked, false);
  assert.equal(isRisky(row.flags), false);
  assert.equal(OTHER_PRODUCT_LABEL, "Có vẻ là thông tin của sản phẩm khác");
  assert.deepEqual(buildCommitBody([row]), { facts: [] });
  const ticked = applyRowChange(row, { checked: true });
  assert.equal(validateRows([ticked], 0).ok, true);
  assert.deepEqual(buildCommitBody([ticked]), {
    facts: [
      {
        type: row.type,
        text: row.text,
        origin: "extracted",
        flags: [],
        confirmed_risk: false,
      },
    ],
  });
});

test("the server's wording warning still applies to a ticked other_product row", async () => {
  const [row] = initialRows([fact({ text: "Chữa khỏi tiểu đường", flags: ["other_product"] })]);
  const { facts } = buildCommitBody([applyRowChange(row, { checked: true })]);
  const warning = Object.assign(new Error("Câu có cụm “chữa khỏi”."), {
    code: "CLAIM_RISK_CONFIRMATION_REQUIRED",
    status: 409,
    details: { indexes: [0] },
  });
  const sent: boolean[] = [];
  const result = {
    created: [{ id: "claim", type: row.type, text: row.text }],
    skipped_duplicates: 0,
  };
  const transport = {
    request: async (_path: string, { body }: { body: { facts: typeof facts } }) => {
      const [submitted] = body.facts;
      assert.deepEqual(submitted.flags, []);
      sent.push(submitted.confirmed_risk);
      if (!submitted.confirmed_risk) throw warning;
      return result;
    },
  };
  const api = createProductIntakeApi(transport as never);
  const send = (confirmed: boolean, error?: unknown) =>
    api.commitProductIntake("t", "p", confirmed ? confirmCommitRisk(facts, error) : facts);

  await assert.rejects(
    withRiskConfirmation(send, () => false),
    warning,
  );
  assert.deepEqual(sent, [false]);

  sent.length = 0;
  const saved = await withRiskConfirmation(send, (message) => {
    assert.match(message, /chữa khỏi/);
    return true;
  });
  assert.deepEqual(saved.value.created, result.created);
  assert.deepEqual(sent, [false, true]);
});

test("an other_product row with a health flag still requires the risk checkbox", () => {
  const [row] = initialRows([fact({ flags: ["other_product", "health"] })]);
  const ticked = applyRowChange(row, { checked: true });
  assert.equal(validateRows([ticked], 0).ok, false);
  assert.equal(buildCommitBody([ticked]).facts[0].confirmed_risk, false);

  const confirmed = applyRowChange(ticked, { confirmed: true });
  assert.equal(validateRows([confirmed], 0).ok, true);
  const [submitted] = buildCommitBody([confirmed]).facts;
  assert.deepEqual(submitted.flags, ["health"]);
  assert.equal(submitted.confirmed_risk, true);
});

test("a ticked offer (promotion or time_limited) must carry its end date", () => {
  const hint = "Ghi rõ ưu đãi đến ngày nào (ví dụ: đến 30/11).";
  const promo = { ...manualRow("m1", "promotion"), text: "Giảm 20% cho đơn đầu tiên" };
  assert.equal(validateRows([promo], 0).byRow.m1, hint);
  assert.equal(validateRows([{ ...promo, text: "Giảm 20% đến 30/11" }], 0).ok, true);
  assert.equal(validateRows([{ ...promo, text: "Giảm 20% đến hết 30/11/2026" }], 0).ok, true);
  const limited = {
    ...manualRow("m2"),
    text: "Tặng kèm túi vải trong tuần này",
    flags: ["time_limited"],
    confirmed: true,
  };
  assert.equal(validateRows([limited], 0).byRow.m2, hint);
  // An unticked offer is not checked.
  assert.equal(
    validateRows(
      [
        { ...promo, checked: false },
        { ...manualRow("m3"), text: "Áo cotton mát" },
      ],
      0,
    ).ok,
    true,
  );
});

test("an accepted intake warning adds confirmation to the affected submitted facts", () => {
  const { facts } = buildCommitBody([
    { ...manualRow("m1"), text: "Áo cotton mát" },
    { ...manualRow("m2"), text: "Ý bỏ qua", checked: false },
    { ...manualRow("m3"), text: "Lời giới thiệu cần xác nhận" },
  ]);
  assert.deepEqual(confirmCommitRisk(facts, { details: { indexes: [1] } }), [
    facts[0],
    { ...facts[1], confirmed_risk: true },
  ]);
  assert.deepEqual(
    facts.map((fact) => fact.confirmed_risk),
    [false, false],
  );
  assert.deepEqual(
    confirmCommitRisk(facts, {}).map((fact) => fact.confirmed_risk),
    [true, true],
  );
});

test("withRiskConfirmation resends with confirmed only after the owner agrees", async () => {
  const refusal = Object.assign(new Error("Câu có cụm “chữa khỏi”."), {
    code: "CLAIM_RISK_CONFIRMATION_REQUIRED",
    status: 409,
  });
  const sent: boolean[] = [];
  const send = async (confirmed: boolean) => {
    sent.push(confirmed);
    if (!confirmed) throw refusal;
    return "saved";
  };
  let asked = "";
  assert.deepEqual(await withRiskConfirmation(send, (m) => ((asked = m), true)), {
    value: "saved",
    confirmed: true,
  });
  assert.deepEqual(sent, [false, true]);
  assert.match(asked, /chữa khỏi/);
  sent.length = 0;
  await assert.rejects(
    withRiskConfirmation(send, () => false),
    refusal,
  );
  assert.deepEqual(sent, [false]);
  const other = Object.assign(new Error("x"), { code: "PRODUCT_INVALID" });
  await assert.rejects(
    withRiskConfirmation(
      async () => Promise.reject(other),
      () => assert.fail("not asked"),
    ),
    other,
  );
});

test("a new claim asks once whether the risk is found on create or approve", async () => {
  const refusal = Object.assign(new Error("Câu cần xác nhận."), {
    code: "CLAIM_RISK_CONFIRMATION_REQUIRED",
  });
  const draft = { id: "new-claim", claim_text: "Câu cần xác nhận." };
  for (const riskyOnCreate of [true, false]) {
    const calls: Array<[string, boolean]> = [];
    let prompts = 0;
    await createAndApproveClaim(
      async (confirmed) => {
        calls.push(["create", confirmed]);
        if (riskyOnCreate && !confirmed) throw refusal;
        return draft;
      },
      async (claim, confirmed) => {
        assert.equal(claim, draft);
        calls.push(["approve", confirmed]);
        if (!confirmed) throw refusal;
      },
      () => {
        prompts++;
        return true;
      },
    );
    assert.equal(prompts, 1);
    assert.deepEqual(
      calls,
      riskyOnCreate
        ? [
            ["create", false],
            ["create", true],
            ["approve", true],
          ]
        : [
            ["create", false],
            ["approve", false],
            ["approve", true],
          ],
    );
  }
});

test("claimTextRejection returns the server reason only for CLAIM_TEXT_NOT_ALLOWED", () => {
  const refused = Object.assign(new Error("Không ghi cam kết chữa bệnh."), {
    code: "CLAIM_TEXT_NOT_ALLOWED",
  });
  assert.equal(claimTextRejection(refused), "Không ghi cam kết chữa bệnh.");
  assert.equal(intakeErrorMessage(refused), "Không ghi cam kết chữa bệnh.");
  assert.equal(claimTextRejection(Object.assign(new Error("y"), { code: "OTHER" })), "");
  assert.equal(claimTextRejection(null), "");
});
