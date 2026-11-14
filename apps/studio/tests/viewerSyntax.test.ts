import assert from "node:assert/strict";
import { test } from "node:test";
import {
  VIEWER_SYNTAX_RULE,
  sampleComment,
  viewerSyntaxCopyText,
  viewerSyntaxLines,
} from "../src/features/order-tracking/adapter.ts";
import type { OrderSettingsCode } from "../src/features/order-tracking/types.ts";

// A code row as the server sends it in settings.codes (saved, not a draft).
const saved = (id: string, name: string, raw: string): OrderSettingsCode => ({
  session_product_id: id,
  product_id: `p-${id}`,
  product_name: name,
  code: raw,
  accepting: true,
});

test("viewer syntax: one line per saved code, saved order, example reuses sampleComment", () => {
  const lines = viewerSyntaxLines([saved("s1", "Áo khoác", "A01"), saved("s2", "Váy hoa", "b02")]);
  assert.deepEqual(lines, [
    { session_product_id: "s1", code: "A01", name: "Áo khoác", example: sampleComment("A01") },
    { session_product_id: "s2", code: "B02", name: "Váy hoa", example: sampleComment("B02") },
  ]);
  assert.equal(lines[0].example, "Chốt A01 1");
});

test("viewer syntax: products without a code drop out, the rest keeps their order", () => {
  const lines = viewerSyntaxLines([
    saved("s1", "Áo khoác", "A01"),
    saved("s2", "Chưa đặt mã", "   "),
    saved("s3", "Váy hoa", "B02"),
    saved("s4", "Cũng chưa", ""),
  ]);
  assert.deepEqual(
    lines.map((l) => [l.code, l.name]),
    [
      ["A01", "Áo khoác"],
      ["B02", "Váy hoa"],
    ],
  );
  const text = viewerSyntaxCopyText([
    saved("s1", "Áo khoác", "A01"),
    saved("s2", "Chưa đặt mã", ""),
    saved("s3", "Váy hoa", "B02"),
  ]);
  assert.ok(text.includes("A01: Áo khoác"));
  assert.ok(text.includes("B02: Váy hoa"));
  assert.ok(!text.includes("Chưa đặt mã"));
});

test("viewer syntax: copy text = the rule once, then MÃ: tên per saved code", () => {
  const text = viewerSyntaxCopyText([
    saved("s1", "Áo khoác", "A01"),
    saved("s2", "Váy hoa", "A02"),
  ]);
  assert.equal(text, "Muốn chốt: bình luận “Chốt <mã> <số lượng>”. A01: Áo khoác. A02: Váy hoa.");
  assert.ok(text.includes(VIEWER_SYNTAX_RULE));
});

test("viewer syntax: special characters in names pass through untouched", () => {
  const name = "Áo khoác (đen) — size M/L & “hàng giới hạn” 100%";
  const text = viewerSyntaxCopyText([saved("s1", name, "A01")]);
  assert.ok(text.includes(`A01: ${name}`));
  assert.ok(text.endsWith(`${name}.`));
});

test("viewer syntax: no saved code = no lines, empty copy text (the block hides)", () => {
  assert.deepEqual(viewerSyntaxLines([]), []);
  assert.equal(viewerSyntaxCopyText([]), "");
  assert.deepEqual(viewerSyntaxLines([saved("s1", "Không mã", "")]), []);
  assert.equal(viewerSyntaxCopyText([saved("s1", "Không mã", "")]), "");
});
