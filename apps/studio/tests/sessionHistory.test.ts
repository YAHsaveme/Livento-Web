import assert from "node:assert/strict";
import { test } from "node:test";
import {
  historyQuery,
  minutesText,
  normalRate,
  vietnamDate,
} from "../src/features/session-history/model.ts";

test("history date filters use inclusive Vietnam dates and bounded UTC query", () => {
  const query = new URLSearchParams(
    historyQuery({ from: "2026-10-01", to: "2026-10-22", status: "ended" }, "opaque+cursor"),
  );
  assert.equal(query.get("from"), "2026-09-30T17:00:00.000Z");
  assert.equal(query.get("to"), "2026-10-22T17:00:00.000Z");
  assert.equal(query.get("cursor"), "opaque+cursor");
  assert.equal(query.get("status"), "ended");
  assert.equal(query.get("limit"), "20");
  assert.equal(vietnamDate(new Date("2026-10-21T18:00:00Z")), "2026-10-22");
  for (const [from, to] of [
    ["2026-02-31", "2026-03-01"],
    ["2026-10-22", "2026-10-01"],
    ["2020-01-01", "2026-01-01"],
    ["", "2026-01-01"],
  ]) {
    assert.throws(() => historyQuery({ from, to, status: "" }));
  }
});
test("history formats preserve measured zero and missing values separately", () => {
  assert.equal(minutesText(0), "0 phút");
  assert.equal(normalRate(0), "0%");
  assert.equal(normalRate(0.5), "50%");
  for (const unknown of [undefined, null, NaN, -1]) {
    assert.equal(minutesText(unknown), "Chưa có dữ liệu");
    assert.equal(normalRate(unknown), "Chưa có dữ liệu");
  }
  assert.equal(normalRate(5), "Chưa có dữ liệu");
});
