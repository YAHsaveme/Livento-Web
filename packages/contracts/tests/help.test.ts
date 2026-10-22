import assert from "node:assert/strict";
import { test } from "node:test";
import { findHelpArticles, helpArticles, helpCategories } from "../src/help.ts";
import { routePaths } from "../src/routes.ts";

test("help search handles unaccented Vietnamese and multiword queries", () => {
  assert.ok(findHelpArticles("XUAT du lieu").some((article) => article.id === "xuat-du-lieu"));
  assert.ok(findHelpArticles("điều khoản").some((article) => article.id === "xac-minh-email"));
  assert.deepEqual(findHelpArticles("khongcobaivietnay"), []);
  assert.equal(findHelpArticles(" ").length, helpArticles.length);
  assert.ok(
    findHelpArticles("", "Thanh toán").every((article) => article.category === "Thanh toán"),
  );
});
test("shared help links and stable article IDs remain valid", () => {
  assert.equal(new Set(helpArticles.map((article) => article.id)).size, helpArticles.length);
  const paths = new Set<string>(Object.values(routePaths));
  for (const article of helpArticles) {
    assert.match(article.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(helpCategories.includes(article.category));
    assert.ok(paths.has(article.action.href));
    assert.ok(article.steps.length > 0);
  }
});
