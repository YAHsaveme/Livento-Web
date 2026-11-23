import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  brandPronunciationInput,
  completeness,
  hasPromoDate,
  parseLines,
  parseStockInput,
  parseVndInput,
  promotionDateProblem,
  normalizeBrandPronunciation,
  planClaimChanges,
  softWarnings,
  pronunciationRejection,
  validateFields,
  valuesFromClaims,
} from "../src/features/products/productFields.ts";
import type { ProductClaim } from "../src/types.ts";

const claim = (
  id: string,
  type: string,
  text: string,
  status: ProductClaim["status"],
): ProductClaim =>
  ({
    id,
    product_id: "p",
    claim_type: type,
    claim_text: text,
    status,
    created_at: "",
    updated_at: "",
  }) as ProductClaim;

test("lines are trimmed, empty lines dropped and repeats kept once", () => {
  assert.deepEqual(parseLines("  Có size M, L  \n\n Có size M, L\nĐổi trả 15 ngày\r\n"), [
    "Có size M, L",
    "Đổi trả 15 ngày",
  ]);
});

test("claims of the form's types come back as lines; rejected and unknown types do not", () => {
  const values = valuesFromClaims([
    claim("1", "feature", "Áo cotton cổ tròn", "approved"),
    claim("2", "feature", "Có 3 màu", "draft"),
    claim("3", "feature", "Đã ngừng dùng", "rejected"),
    claim("4", "weird", "Loại lạ không hiển thị", "approved"),
  ]);
  assert.equal(values.feature, "Áo cotton cổ tròn\nCó 3 màu");
  assert.equal(values.warranty, "");
});

test("saving keeps what matches, approves pending lines, archives removed ones and creates new ones", () => {
  const existing = [
    claim("1", "feature", "Áo cotton cổ tròn", "approved"),
    claim("2", "feature", "Có 3 màu", "draft"),
    claim("3", "feature", "Dòng cũ bị xóa", "approved"),
    claim("4", "warranty", "Đổi trả 15 ngày", "approved"),
  ];
  const plan = planClaimChanges(existing, "feature", [
    "Áo cotton cổ tròn",
    "Có 3 màu",
    "Có size M, L, XL",
  ]);
  assert.deepEqual(
    plan.approve.map((c) => c.id),
    ["2"],
  );
  assert.deepEqual(
    plan.archive.map((c) => c.id),
    ["3"],
  );
  assert.deepEqual(plan.create, ["Có size M, L, XL"]);
  // another type is untouched by this plan
  assert.deepEqual(planClaimChanges(existing, "warranty", ["Đổi trả 15 ngày"]), {
    approve: [],
    archive: [],
    create: [],
  });
});

test("a statement the form never showed is not archived", () => {
  const existing = [
    claim("1", "feature", "Dòng người khác vừa thêm", "approved"),
    claim("2", "feature", "Dòng đã hiện trên form", "approved"),
  ];
  const plan = planClaimChanges(
    existing,
    "feature",
    [],
    new Map([["2", "Dòng đã hiện trên form"]]),
  );
  assert.deepEqual(
    plan.archive.map((c) => c.id),
    ["2"],
  );
});

test("a statement reworded by someone else since the form showed it is not archived", () => {
  const existing = [claim("1", "feature", "Bản người khác vừa sửa", "approved")];
  const plan = planClaimChanges(existing, "feature", [], new Map([["1", "Bản cũ trên form"]]));
  assert.deepEqual(plan.archive, []);
});

test("a repeated stored line is archived once, not kept twice", () => {
  const plan = planClaimChanges(
    [
      claim("1", "feature", "Có size M", "approved"),
      claim("2", "feature", "Có size M", "approved"),
    ],
    "feature",
    ["Có size M"],
  );
  assert.deepEqual(
    plan.archive.map((c) => c.id),
    ["2"],
  );
});

test("validation explains what to fix", () => {
  // name + price alone must save: information is optional here
  assert.equal(validateFields({}, ""), "");
  assert.match(validateFields({ feature: "ok" }, ""), /quá ngắn/);
  assert.equal(validateFields({ feature: "Áo cotton cổ tròn" }, ""), "");
  assert.equal(validateFields({}, "Có thêm quà tặng nhỏ"), "");
  const many = Array.from({ length: 41 }, (_, i) => `Thông tin số ${i + 1} của sản phẩm`).join(
    "\n",
  );
  assert.match(validateFields({ feature: many }, ""), /tối đa 40/);
});

// Same table as the API's TestNormalizePronunciation (usecase/product_test.go). The brand is one no
// case contains, so only the format rules apply.
test("pronunciation format matches the API's normalizePronunciation table", () => {
  const cases: [string, string, boolean][] = [
    ["Lai-ven-to", "Lai-ven-to", true],
    ["Lai - ven   to", "Lai-ven to", true],
    ["Lai--ven", "Lai-ven", true],
    ["-Lai-ven-", "Lai-ven", true],
    ["Lơ-rê-an", "Lơ-rê-an", true],
    ["", "", true],
    ["a".repeat(120), "a".repeat(120), true],
    ["một hai ba bốn năm sáu bảy tám", "một hai ba bốn năm sáu bảy tám", true],
    ["Lai-ven-to 2", "", false],
    ["Lai.ven", "", false],
    ["Lai_ven", "", false],
    ["L", "", false],
    ["a".repeat(121), "", false],
    ["một hai ba bốn năm sáu bảy tám chín", "", false],
  ];
  for (const [typed, want, ok] of cases) {
    const got = normalizeBrandPronunciation("Zzz", typed);
    if (ok) assert.deepEqual(got, { value: want, error: "" }, typed);
    else assert.ok(got.error && got.value === "", typed);
  }
});

// Same table as the API's TestCheckBrandPronunciation (domain/brand_pronunciation_test.go) plus
// TestCreateProductBrandPronunciation's bad pairs.
test("brand and pronunciation pair matches the API's CheckBrandPronunciation table", () => {
  const cases: [string, string, boolean][] = [
    ["Livento", "Lai-ven-to", true],
    ["Livento", "", true],
    ["", "", true],
    ["Lai", "Laila", true],
    ["", "Lai-ven-to", false],
    ["   ", "Lai-ven-to", false],
    ["Livento", "livento", false],
    ["Livento", "Lai Livento", false],
    ["Đông Á", "Dong A", false],
    ["Ven", "Lai-ven-to", false],
    ["Livento", "Lai ven 2", false],
  ];
  for (const [brand, typed, ok] of cases)
    assert.equal(normalizeBrandPronunciation(brand, typed).error === "", ok, `${brand}/${typed}`);
  assert.equal(
    normalizeBrandPronunciation("Livento", " Lai -  ven-to ").value,
    "Lai-ven-to",
    "stored as the API stores it",
  );
  assert.match(normalizeBrandPronunciation(" ", "Lai-ven-to").error, /nhập thương hiệu trước/);
  assert.match(normalizeBrandPronunciation("Livento", "đọc LIVÉNTO nhé").error, /không được chứa/);
});

test("pronunciation parity edge cases: NFC, Go whitespace, code points, separators only", () => {
  const norm = (typed: string) => normalizeBrandPronunciation("Livento", typed);
  // decomposed input is composed first, as the API does
  assert.deepEqual(norm("Lài-ven-to"), { value: "Lài-ven-to", error: "" });
  // a mark that cannot compose is kept inside a word, refused at the start of one
  assert.deepEqual(norm("à́b"), { value: "à́b", error: "" });
  assert.match(norm("̀ab").error, /chỉ dùng chữ cái/);
  // U+FEFF is not whitespace for Go: refused inside and at the edges, not trimmed
  assert.match(norm("a﻿b").error, /chỉ dùng chữ cái/);
  assert.match(norm("﻿Lai ven").error, /chỉ dùng chữ cái/);
  assert.match(norm("Lai​ven").error, /chỉ dùng chữ cái/);
  // Unicode White_Space is trimmed and separates syllables
  assert.deepEqual(norm(" Lai　ven\t"), { value: "Lai ven", error: "" });
  // length counts code points, not UTF-16 units
  const astral = "\u{1D400}";
  assert.deepEqual(norm(astral.repeat(120)), { value: astral.repeat(120), error: "" });
  assert.match(norm(astral.repeat(121)).error, /từ 2 đến 120/);
  // separators only normalize to empty: the API stores "" (clear), so no error, even with no brand
  assert.deepEqual(norm("--"), { value: "", error: "" });
  assert.deepEqual(normalizeBrandPronunciation("", " - - "), { value: "", error: "" });
  assert.match(norm("a\0b").error, /chỉ dùng chữ cái/);
});

test("pronunciation goes into the payload when set or when clearing a persisted value", () => {
  assert.deepEqual(brandPronunciationInput("Lai-ven-to", ""), {
    brand_pronunciation: "Lai-ven-to",
  });
  assert.deepEqual(brandPronunciationInput("", "Lai-ven-to"), { brand_pronunciation: "" });
  assert.deepEqual(brandPronunciationInput("", undefined), {});
  assert.deepEqual(brandPronunciationInput("", ""), {});
});

test("a retry after a half-finished save clears the pronunciation that save stored", () => {
  // The form opened with none stored; the first save wrote "Lai-ven-to", then a claims step failed.
  let persisted = "";
  assert.deepEqual(brandPronunciationInput("Lai-ven-to", persisted), {
    brand_pronunciation: "Lai-ven-to",
  });
  persisted = "Lai-ven-to"; // what the product write returned
  // The owner clears the field and retries: "" must be sent, not left out.
  assert.deepEqual(brandPronunciationInput("", persisted), { brand_pronunciation: "" });
});

test("the product editor asks how to say the brand only once a brand is typed", () => {
  const editor = readFileSync(
    new URL("../src/components/products/ProductGuidedEditor.tsx", import.meta.url),
    "utf8",
  );
  assert.match(editor, /\{hasBrand && \(\s*<label>\s*Cách đọc thương hiệu/);
  assert.match(editor, /placeholder="Lai-ven-to"/);
  assert.match(editor, /Chỉ dùng chữ cái, dấu cách hoặc gạch nối/);
  assert.match(
    editor,
    /normalizeBrandPronunciation\(brand\.trim\(\), hasBrand \? brandPronunciation : ""\)/,
  );
  assert.match(editor, /brandPronunciationInput\(spoken\.value, persistedPronunciation\.current\)/);
  // the persisted value follows each successful product write, not the prop the form opened with
  assert.match(
    editor,
    /createdID\.current = saved\.id;\s*persistedPronunciation\.current = saved\.brand_pronunciation \|\| "";/,
  );
  // no UTF-16 maxLength on the pronunciation input: 120 astral letters are valid for the API
  const input = editor.slice(editor.indexOf("value={brandPronunciation}"));
  assert.doesNotMatch(input.slice(0, input.indexOf("/>")), /maxLength/);
  // an API rejection is shown next to the field
  assert.match(
    editor,
    /setPronunciationError\(pronunciationRejection\(error, input\.brand_pronunciation\)\)/,
  );
  assert.match(
    editor,
    /\{pronunciationError && \(\s*<small className="products-notice danger" role="alert">/,
  );
});

test("an API PRODUCT_INVALID after sending a pronunciation points to the pronunciation", () => {
  const invalid = { code: "PRODUCT_INVALID", status: 400, message: "x" };
  assert.match(pronunciationRejection(invalid, "Lai-ven-to"), /chưa nhận cách đọc thương hiệu/);
  assert.equal(pronunciationRejection(invalid, ""), "");
  assert.equal(pronunciationRejection(invalid, undefined), "");
  assert.equal(pronunciationRejection({ code: "PRODUCT_SKU_TAKEN" }, "Lai-ven-to"), "");
  assert.equal(pronunciationRejection(new Error("network"), "Lai-ven-to"), "");
  assert.equal(pronunciationRejection(null, "Lai-ven-to"), "");
});

test("completeness counts the core groups and says which are missing", () => {
  const result = completeness({ feature: "Áo cotton cổ tròn", warranty: "Đổi trả 15 ngày" }, "");
  assert.equal(result.filled, 2);
  assert.ok(result.total > 2);
  assert.ok(result.missing.some((field) => field.type === "limitation"));
});

const hamster = {
  feature: 'Sống ở những đồng cỏ gần nguồn nước\nTên là "Gặm nhấm"',
  ingredient: "Sản xuất tại Việt Nam\nBằng da bằng thịt 100%",
  promotion: "Giảm 100% vì dễ bắt",
  warranty: "Mua rồi miễn đổi trả",
  faq: "Có đổi trả được không? Được 100%",
};

test("a return denial that contradicts a return promise warns, naming both lines, and does not block", () => {
  const values = { warranty: hamster.warranty, faq: hamster.faq };
  assert.equal(validateFields(values, ""), "");
  const warning = softWarnings(values, "", "Chuột").join("\n");
  assert.match(warning, /Mua rồi miễn đổi trả/);
  assert.match(warning, /Có đổi trả được không\? Được 100%/);
  assert.match(warning, /bỏ qua/);
});

test("validateFields refuses a 100% product discount", () => {
  assert.match(validateFields({ promotion: hamster.promotion }, ""), /100%/);
});

test("validateFields keeps a free-shipping discount", () => {
  assert.equal(validateFields({ promotion: "Giảm 100% phí vận chuyển cho đơn từ 300k" }, ""), "");
});

test("validateFields keeps scoped denials and agreeing policies", () => {
  assert.equal(
    validateFields(
      {
        warranty: "Bảo hành 12 tháng\nKhông bảo hành khi rơi vỡ",
        faq: "Có đổi trả được không? Được trong 7 ngày",
      },
      "",
    ),
    "",
  );
});

test("validateFields keeps a return denial next to a warranty promise", () => {
  assert.equal(validateFields({ warranty: "Không đổi trả\nBảo hành 12 tháng" }, ""), "");
});

test("softWarnings flags a vague trust line but not a specific one", () => {
  const vague = softWarnings({ compliance: "Hàng tự nhiên" }, "", "Chuột");
  const specific = softWarnings({ compliance: "Hàng chính hãng, có hóa đơn đầy đủ" }, "", "Chuột");
  assert.deepEqual([vague.length, specific.length], [1, 0]);
});

test("softWarnings flags a 100% material line", () => {
  assert.equal(softWarnings({ ingredient: hamster.ingredient }, "", "Chuột").length, 1);
});

test("softWarnings flags a quoted name that is not the product name", () => {
  assert.match(
    softWarnings({ feature: hamster.feature }, "", "Chuột Hamster đuôi dài").join("\n"),
    /tên khác tên sản phẩm/,
  );
});

test("softWarnings accepts a quoted name that is the product name", () => {
  assert.equal(
    softWarnings({ feature: 'Tên là "Chuột Hamster"' }, "", "Chuột Hamster đuôi dài").length,
    0,
  );
});

test("softWarnings flags near-duplicate lines", () => {
  const out = softWarnings(
    {
      feature:
        "Chuột hamster đuôi dài có chiếc đuôi dài nổi bật.\nChuột Hamster đuôi dài nhỏ bé, có cái đuôi dài",
    },
    "",
    "Chuột",
  );
  assert.match(out.join("\n"), /gần giống nhau/);
});

test("softWarnings stays quiet for different lines", () => {
  assert.deepEqual(
    softWarnings(
      { feature: "Lông nâu xám, bụng sáng màu\nHoạt động chủ yếu về đêm, thích đào hang" },
      "",
      "Chuột",
    ),
    [],
  );
});

test("parseVndInput reads the ways a shop owner types a price", () => {
  const cases: Array<[string, number | null]> = [
    ["189000", 189000],
    ["199.000", 199000],
    ["199,000", 199000],
    ["1.200.000", 1200000],
    ["199k", 199000],
    ["199 K", 199000],
    ["1tr2", 1200000],
    ["1tr", 1000000],
    ["1,5tr", 1500000],
    ["1tr250", 1250000],
    ["1tr05", 1050000],
    ["1k5", 1500],
    ["1.5 triệu", 1500000],
    ["150.000đ", 150000],
    ["150000 vnd", 150000],
    ["150 000 đồng", 150000],
    ["1,000,000", 1000000],
    ["1,001k", null],
    ["1.200k", null],
    ["1.250tr", null],
    ["0", 0],
    ["", null],
    ["1.5", null],
    ["abc", null],
    ["-5", null],
    ["1,5tr2", null],
    ["0,0001k", null],
    ["9.007.199.254.740.993", null],
  ];
  for (const [input, expected] of cases) assert.equal(parseVndInput(input), expected, input);
});

test("stock accepts a count and rejects currency suffixes", () => {
  for (const input of ["1000", "1.000", "1,000", "1 000", "1k"])
    assert.equal(parseStockInput(input), 1000, input);
  for (const input of ["1000đ", "1000 VND", "1000 đồng", "-1"])
    assert.equal(parseStockInput(input), null, input);
});

test("the product editor uses the numeric keyboard for stock and shows the invalid price hint", () => {
  const editor = readFileSync(
    new URL("../src/components/products/ProductGuidedEditor.tsx", import.meta.url),
    "utf8",
  );
  assert.match(editor, /<input\s+inputMode="numeric"\s+value=\{stock\}/);
  assert.match(editor, /<input\s+value=\{price\}/);
  assert.match(editor, /priceValue === null[\s\S]*?Giá bán là số nguyên không âm/);
});

test("promotionDateProblem asks for an end date on new offer lines only", () => {
  assert.equal(hasPromoDate("Giảm 10% đến 30/11"), true);
  assert.equal(hasPromoDate("Giảm 10% đến 5/1/2027"), true);
  assert.equal(hasPromoDate("Giảm 10% trong tháng này"), false);
  assert.equal(hasPromoDate("Giảm 10% đến 31/11"), false);
  assert.equal(hasPromoDate("Giảm 10% đến 29/2/2027"), false);
  assert.equal(hasPromoDate("Giảm 10% đến 29/2/2028"), true);
  assert.equal(hasPromoDate("Giảm 10% đến 30/11/26"), false);
  assert.equal(hasPromoDate("Chỉ còn 1/2 giá, hỗ trợ 24/7"), false);
  assert.equal(hasPromoDate("Mua 1/2 GIÁ"), false);
  assert.equal(hasPromoDate("Giảm đến 00/12 hoặc 32/1 hay 1/13"), false);
  assert.equal(hasPromoDate("Còn 1/2 giá đến 30/11"), true);
  assert.equal(hasPromoDate("Giảm đến 24/7/2027"), true);
  assert.equal(promotionDateProblem({ promotion: "Giảm 10% đến 30/11" }, []), "");
  assert.match(
    promotionDateProblem({ promotion: "Mua 2 tặng 1 móc khóa" }, []),
    /Ghi rõ ưu đãi đến ngày nào \(ví dụ: đến 30\/11\)/,
  );
  // A line already stored is kept as is, so an older offer never blocks an unrelated edit.
  assert.equal(
    promotionDateProblem({ promotion: "Mua 2 tặng 1 móc khóa" }, ["Mua 2 tặng 1 móc khóa"]),
    "",
  );
});

test("hasPromoDate accepts dates before giá and excludes common price fractions", () => {
  assert.equal(hasPromoDate("Đến 30/11 giá chỉ còn 199k"), true);
  assert.equal(hasPromoDate("Đến 1/2/2027 giá chỉ còn 199k"), true);
  assert.equal(hasPromoDate("Đến 2/4 giá chỉ còn 199k"), true);
  for (const fraction of ["1/2", "1/3", "2/3", "1/4", "3/4"]) {
    assert.equal(hasPromoDate(`Mua với ${fraction} giá`), false, fraction);
  }
});
