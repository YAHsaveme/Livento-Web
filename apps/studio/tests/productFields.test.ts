import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  brandPronunciationInput,
  completeness,
  parseLines,
  planClaimChanges,
  validateBrandPronunciation,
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
  assert.match(validateFields({}, ""), /ít nhất một thông tin/);
  assert.match(validateFields({ feature: "ok" }, ""), /quá ngắn/);
  assert.equal(validateFields({ feature: "Áo cotton cổ tròn" }, ""), "");
  assert.equal(validateFields({}, "Có thêm quà tặng nhỏ"), "");
  const many = Array.from({ length: 41 }, (_, i) => `Thông tin số ${i + 1} của sản phẩm`).join(
    "\n",
  );
  assert.match(validateFields({ feature: many }, ""), /tối đa 40/);
});

test("brand pronunciation follows the API rules", () => {
  assert.equal(validateBrandPronunciation("Livento", "Lai-ven-to"), "");
  assert.equal(validateBrandPronunciation("Livento", "  Lai  ven - tô "), "");
  assert.equal(validateBrandPronunciation("", ""), "");
  assert.equal(validateBrandPronunciation("Livento", "   "), "");
  assert.match(validateBrandPronunciation(" ", "Lai-ven-to"), /nhập thương hiệu trước/);
  assert.match(validateBrandPronunciation("Livento", "Lai ven 2"), /chỉ dùng chữ cái/);
  assert.match(validateBrandPronunciation("Livento", "Lai.ven"), /chỉ dùng chữ cái/);
  assert.match(validateBrandPronunciation("Livento", "L"), /từ 2 đến 120/);
  assert.match(validateBrandPronunciation("Livento", "- a -"), /từ 2 đến 120/);
  assert.match(validateBrandPronunciation("Livento", "a".repeat(121)), /từ 2 đến 120/);
  assert.match(validateBrandPronunciation("Livento", "a b c d e f g h i"), /8 âm tiết/);
  assert.equal(validateBrandPronunciation("Livento", "a b c d e f g h"), "");
  // the brand itself as a whole word, ignoring case and diacritics, would be substituted again
  assert.match(validateBrandPronunciation("Livento", "đọc LIVÉNTO nhé"), /không được chứa/);
  assert.match(validateBrandPronunciation("Đẹp Shop", "dep-shop"), /không được chứa/);
  assert.equal(validateBrandPronunciation("Livento", "Liventos"), "");
});

test("pronunciation goes into the payload only when set or clearing a stored value", () => {
  assert.deepEqual(brandPronunciationInput("Lai-ven-to", undefined), {
    brand_pronunciation: "Lai-ven-to",
  });
  assert.deepEqual(brandPronunciationInput("", "Lai-ven-to"), { brand_pronunciation: "" });
  assert.deepEqual(brandPronunciationInput("", undefined), {});
  assert.deepEqual(brandPronunciationInput("", ""), {});
});

test("the product editor asks how to say the brand only once a brand is typed", () => {
  const editor = readFileSync(
    new URL("../src/components/products/ProductGuidedEditor.tsx", import.meta.url),
    "utf8",
  );
  assert.match(editor, /\{hasBrand && \(\s*<label>\s*Cách đọc thương hiệu/);
  assert.match(editor, /placeholder="Lai-ven-to"/);
  assert.match(editor, /Chỉ dùng chữ cái, dấu cách hoặc gạch nối/);
  assert.match(editor, /validateBrandPronunciation\(brand, spokenBrand\)/);
  assert.match(editor, /brandPronunciationInput\(spokenBrand, product\?\.brand_pronunciation\)/);
});

test("completeness counts the core groups and says which are missing", () => {
  const result = completeness({ feature: "Áo cotton cổ tròn", warranty: "Đổi trả 15 ngày" }, "");
  assert.equal(result.filled, 2);
  assert.ok(result.total > 2);
  assert.ok(result.missing.some((field) => field.type === "limitation"));
});
