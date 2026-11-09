import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parsePlans } from "../lib/publicReads.ts";

const ok = {
  code: "img10",
  name: "Ảnh 10",
  amount_vnd: 50000,
  checkout_enabled: true,
  photo_units: 10,
};

test("parsePlans keeps sellable plans and skips disabled ones", () => {
  const plans = parsePlans({
    success: true,
    data: [ok, { ...ok, code: "off", checkout_enabled: false }],
  });
  assert.deepEqual(
    plans.map((plan) => plan.code),
    ["img10"],
  );
  assert.deepEqual(parsePlans({ success: true, data: [] }), []);
});

test("parsePlans rejects a bad envelope or plan so the page shows retry, not a wrong price", () => {
  assert.throws(() => parsePlans(null));
  assert.throws(() => parsePlans({ success: false, data: [] }));
  assert.throws(() => parsePlans({ success: true, data: "x" }));
  assert.throws(() => parsePlans({ success: true, data: [{ ...ok, amount_vnd: 0 }] }));
  assert.throws(() => parsePlans({ success: true, data: [{ ...ok, photo_units: -1 }] }));
  assert.throws(() => parsePlans({ success: true, data: [ok, ok] }));
});

test("home pricing has loading, error with retry and empty states and links to checkout by plan code", () => {
  const source = readFileSync(new URL("../components/PlanCredits.tsx", import.meta.url), "utf8");
  assert.match(source, /\/api\/v1\/customer\/plans/);
  assert.match(source, /Đang tải bảng giá/);
  assert.match(source, /role="alert"/);
  assert.match(source, /Chưa tải được bảng giá\. Vui lòng thử lại\./);
  assert.match(source, /Thử lại/);
  assert.match(source, /Bảng giá mới đang được cập nhật/);
  assert.match(source, /\/thanh-toan\?plan=\$\{encodeURIComponent\(plan\.code\)\}/);
  assert.doesNotMatch(source, /credit(?!_validity|s)|đơn giá|số phiên/i);
});

test("the Bảng giá nav link targets the pricing section that exists on the homepage", () => {
  const page = readFileSync(new URL("../app/(marketing)/page.tsx", import.meta.url), "utf8");
  assert.match(page, /id="bang-gia"/);
});
