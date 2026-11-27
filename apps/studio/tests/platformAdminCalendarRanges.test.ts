import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  businessQueryString,
  operationalQueryString,
  rangeQuery,
  revenueOrdersQueryString,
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

test("Vietnam quarters roll over at ICT midnight on Jan, Apr, Jul and Oct 1", () => {
  const starts = [
    "2025-09-30T17:00:00.000Z",
    "2025-12-31T17:00:00.000Z",
    "2026-03-31T17:00:00.000Z",
    "2026-06-30T17:00:00.000Z",
    "2026-09-30T17:00:00.000Z",
  ];
  for (const [index, start] of starts.slice(1).entries()) {
    const before = at(start);
    before.setTime(before.getTime() - 1);
    const after = at(start);
    after.setUTCMinutes(after.getUTCMinutes() + 30);
    assert.deepEqual(rangeQuery("quarter", before), {
      from: starts[index], to: before.toISOString(), bucket: "day",
    });
    assert.equal(rangeQuery("quarter", at(start)).from, start);
    assert.equal(Date.parse(rangeQuery("quarter", at(start)).to), Date.parse(start) + 1);
    assert.deepEqual(rangeQuery("quarter", after), {
      from: start, to: after.toISOString(), bucket: "day",
    });
  }
});

test("quarter bounds serialize identically for summary and both order time bases", () => {
  const quarter = rangeQuery("quarter", at("2026-09-30T16:59:59.999Z"));
  const summary = new URLSearchParams(businessQueryString({ ...quarter, limit: 25, offset: 0 }));
  for (const basis of ["created_at", "paid_at"] as const) {
    const orders = new URLSearchParams(revenueOrdersQueryString({
      ...quarter, limit: 25, offset: 25, time_basis: basis,
    }));
    for (const key of ["from", "to", "bucket"] as const) {
      assert.equal(summary.get(key), quarter[key]);
      assert.equal(orders.get(key), quarter[key]);
    }
    assert.equal(orders.get("time_basis"), basis === "paid_at" ? basis : null);
  }
});

test("selecting and refreshing the revenue quarter resets order pagination", () => {
  const dashboard = readFileSync(new URL(
    "../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url,
  ), "utf8");
  const select = dashboard.match(/  function changeRangePreset\([\s\S]*?\n  \}/)?.[0];
  const refresh = dashboard.match(/  function refresh\([\s\S]*?\n  \}/)?.[0];
  assert.ok(select && refresh);
  assert.match(dashboard, /onChange=\{\(event\) => changeRangePreset\(/);
  assert.match(dashboard, /activeView === "revenue" \? <option value="quarter">Quý này<\/option>/);
  assert.match(dashboard, /const revenueRange = activeQuarterRange \?\? v2Range/);
  assert.match(dashboard, /readAdminRevenue\(token, \{ \.\.\.revenueRange,/);
  assert.match(dashboard, /readRevenueByPlan\(token, revenueRange\)/);
  assert.match(dashboard, /realReadRevenueByPlan\(token, revenueRange,/);
  assert.match(dashboard, /const revenueOrdersQuery: RevenueOrdersQuery = \{\s*\.\.\.revenueRange,/);
  let offset = 50;
  const window = rangeQuery("quarter", at("2026-10-07T17:00:00Z"));
  const ranges: (typeof window | null)[] = [];
  const legacy: string[] = [];
  const handlers = runInNewContext(
    stripTypeScriptTypes(`${select}\n${refresh}\n({ changeRangePreset, refresh })`),
    {
      rangeQuery: () => window,
      activeQuarterRange: { ...window, bucket: "week" },
      setQuarterRange: (value: typeof window | null) => ranges.push(value && { ...value }),
      setRevenueOrdersOffset: (value: number) => { offset = value; },
      applyRangePreset: (preset: string) => legacy.push(preset),
      setRevision: () => {},
    },
  );
  handlers.changeRangePreset("quarter");
  assert.equal(offset, 0);
  offset = 25;
  handlers.refresh();
  assert.equal(offset, 0);
  handlers.changeRangePreset("month");
  assert.deepEqual(ranges, [window, { ...window, bucket: "week" }, null]);
  assert.deepEqual(legacy, ["month"]);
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
