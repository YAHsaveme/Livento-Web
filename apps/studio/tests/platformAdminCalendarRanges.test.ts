import assert from "node:assert/strict";
import { test } from "node:test";
import {
  businessQueryString,
  operationalQueryString,
  rangeQuery,
} from "../src/features/platform-admin/query.ts";

// Calendar periods are counted in Asia/Ho_Chi_Minh (UTC+7, no daylight saving) like the API's own
// buckets, not in a rolling window from "now" in UTC: "Hôm nay" starts at 00:00 Vietnam time.
const at = (iso: string) => new Date(iso);

test("today starts at midnight in Vietnam", () => {
  // 03:30 on 25 Nov in Vietnam.
  const q = rangeQuery("today", at("2026-11-24T20:30:00Z"));
  assert.equal(q.from, "2026-11-24T17:00:00.000Z");
  assert.equal(q.to, "2026-11-24T20:30:00.000Z");
  assert.equal(q.bucket, "day");
});

test("the week starts on Monday in Vietnam", () => {
  // Wednesday 25 Nov, 10:00 in Vietnam -> Monday 23 Nov 00:00 in Vietnam.
  assert.equal(rangeQuery("week", at("2026-11-25T03:00:00Z")).from, "2026-11-22T17:00:00.000Z");
  // Sunday 29 Nov evening in Vietnam still belongs to the week that began on 23 Nov.
  assert.equal(rangeQuery("week", at("2026-11-29T12:00:00Z")).from, "2026-11-22T17:00:00.000Z");
  // Monday 30 Nov 00:30 in Vietnam starts a new week (Sunday 17:30 UTC is already Monday there).
  assert.equal(rangeQuery("week", at("2026-11-29T17:30:00Z")).from, "2026-11-29T17:00:00.000Z");
  assert.equal(rangeQuery("week", at("2026-11-25T03:00:00Z")).bucket, "day");
});

test("the month starts on the 1st in Vietnam", () => {
  const q = rangeQuery("month", at("2026-11-24T05:00:00Z"));
  assert.equal(q.from, "2026-10-31T17:00:00.000Z");
  assert.equal(q.bucket, "day");
  // 00:30 on 1 Dec in Vietnam is still 30 Nov in UTC but already December there.
  assert.equal(rangeQuery("month", at("2026-11-30T17:30:00Z")).from, "2026-11-30T17:00:00.000Z");
});

test("the year starts on 1 January in Vietnam and is grouped by month", () => {
  const q = rangeQuery("year", at("2026-11-24T05:00:00Z"));
  assert.equal(q.from, "2025-12-31T17:00:00.000Z");
  assert.equal(q.bucket, "month");
});

test("calendar windows never include data from the preceding period at ICT midnight", () => {
  // 1 January 2024 fell on a Monday.
  const start = "2023-12-31T17:00:00.000Z";
  for (const preset of ["today", "week", "month", "year"] as const) {
    const exact = rangeQuery(preset, at(start));
    assert.equal(exact.from, start, preset);
    assert.equal(exact.to, "2023-12-31T17:00:00.001Z", preset);
    const shortlyAfter = rangeQuery(preset, at("2023-12-31T17:00:30Z"));
    assert.equal(shortlyAfter.from, start, preset);
    assert.equal(shortlyAfter.to, "2023-12-31T17:00:30.000Z", preset);
  }
});

test("every calendar period is accepted by the API's business query limits", () => {
  for (const now of ["2026-06-24T05:00:00Z", "2026-01-31T16:59:00Z", "2026-03-01T00:00:00Z"]) {
    for (const preset of ["today", "week", "month", "year"] as const) {
      const q = rangeQuery(preset, at(now));
      assert.doesNotThrow(
        () => businessQueryString({ ...q, limit: 25, offset: 0 }),
        `${preset} ${now}`,
      );
    }
  }
});

test("today, the week and the month fit the 31-day operational limit; the year does not", () => {
  for (const now of ["2026-06-24T05:00:00Z", "2026-01-31T16:59:00Z", "2026-07-31T16:59:00Z"]) {
    for (const preset of ["today", "week", "month"] as const) {
      const q = rangeQuery(preset, at(now));
      assert.doesNotThrow(
        () => operationalQueryString({ ...q, limit: 25, offset: 0 }),
        `${preset} ${now}`,
      );
    }
  }
  const year = rangeQuery("year", at("2026-10-24T05:00:00Z"));
  assert.throws(() => operationalQueryString({ ...year, limit: 25, offset: 0 }));
});

test("the rolling presets are unchanged", () => {
  const now = at("2026-11-24T05:00:00Z");
  assert.equal(rangeQuery("day", now).from, "2026-11-23T05:00:00.000Z");
  assert.equal(rangeQuery("7d", now).from, "2026-11-17T05:00:00.000Z");
  assert.equal(rangeQuery("31d", now).from, "2026-10-24T05:00:00.000Z");
  assert.equal(rangeQuery("12m", now).bucket, "month");
});

test("the year grouping is read inside 366 days and nothing wider is asked for", () => {
  const to = "2026-06-01T00:00:00.000Z";
  const before = (days: number) => new Date(Date.parse(to) - days * 86_400_000).toISOString();
  assert.doesNotThrow(() =>
    businessQueryString({ from: before(366), to, bucket: "year", limit: 25, offset: 0 }),
  );
  assert.throws(() =>
    businessQueryString({ from: before(367), to, bucket: "year", limit: 25, offset: 0 }),
  );
});
