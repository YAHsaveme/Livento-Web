import assert from "node:assert/strict";
import { test } from "node:test";
import { safeReturnPath } from "../src/auth.ts";

test("return paths remain on the application origin after URL normalization", () => {
  const rejected = [
    null,
    "",
    "https://foreign.invalid",
    "//foreign.invalid",
    "/\\foreign.invalid",
    "\\\\foreign.invalid",
    " /studio",
    "/\t/foreign.invalid",
    "/\n/foreign.invalid",
    "/studio\u0000",
    "/studio\u007f",
    "/.//foreign.invalid",
    "/a/..//foreign.invalid",
  ];
  for (const value of rejected)
    assert.equal(safeReturnPath(value), "/studio", JSON.stringify(value));
  const origin = "https://app.invalid";
  for (const value of [
    "/",
    "/studio?project=abc#live",
    "/a/../studio",
    "/studio?returnTo=%2F%5Cforeign.invalid",
    "/my workspace",
  ]) {
    const result = safeReturnPath(value);
    assert.equal(new URL(result, origin).origin, origin);
    assert.equal(new URL(result, origin).href, new URL(value, origin).href);
  }
  assert.equal(safeReturnPath(null, "/dang-nhap"), "/dang-nhap");
  assert.equal(safeReturnPath(null, "//foreign.invalid"), "/studio");
});
