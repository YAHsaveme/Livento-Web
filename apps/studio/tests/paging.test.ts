import assert from "node:assert/strict";
import test from "node:test";
import { clampPage, pageCount, pageOfIndex, slicePage } from "../src/components/common/paging.ts";

test("pageCount rounds up and never drops below one page", () => {
  assert.equal(pageCount(0, 20), 1);
  assert.equal(pageCount(20, 20), 1);
  assert.equal(pageCount(21, 20), 2);
  assert.equal(pageCount(45, 20), 3);
  assert.equal(pageCount(5, 0), 1);
  assert.equal(pageCount(Number.NaN, 20), 1);
});

test("clampPage keeps the page inside 1..last when the list shrinks or the input is bad", () => {
  assert.equal(clampPage(3, 45, 20), 3);
  assert.equal(clampPage(4, 45, 20), 3);
  assert.equal(clampPage(0, 45, 20), 1);
  assert.equal(clampPage(-2, 45, 20), 1);
  assert.equal(clampPage(2.7, 45, 20), 2);
  assert.equal(clampPage(Number.NaN, 45, 20), 1);
  assert.equal(clampPage(5, 0, 20), 1);
});

test("slicePage returns exactly the rows of the page, the short last page, and clamps", () => {
  const items = Array.from({ length: 45 }, (_, i) => i + 1);
  assert.deepEqual(slicePage(items, 1, 20), items.slice(0, 20));
  assert.deepEqual(slicePage(items, 3, 20), [41, 42, 43, 44, 45]);
  assert.deepEqual(slicePage(items, 9, 20), [41, 42, 43, 44, 45]);
  assert.deepEqual(slicePage([], 1, 20), []);
  assert.equal(slicePage(items, 2, 20).length, 20);
});

test("pageOfIndex finds the page that holds a selected row", () => {
  assert.equal(pageOfIndex(-1, 12), 1);
  assert.equal(pageOfIndex(0, 12), 1);
  assert.equal(pageOfIndex(11, 12), 1);
  assert.equal(pageOfIndex(12, 12), 2);
  assert.equal(pageOfIndex(30, 12), 3);
});
