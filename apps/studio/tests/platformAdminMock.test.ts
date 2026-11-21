import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { isPlatformAdminMock } from "../src/features/platform-admin/mockMode.ts";
import * as mock from "../src/features/platform-admin/mockData.ts";
import { rangeQuery } from "../src/features/platform-admin/query.ts";

test("mock requires literal DEV true and explicit flag true", () => {
  for (const DEV of [false, undefined, true]) {
    for (const flag of [undefined, "false", "1", "TRUE", "true"]) {
      assert.equal(
        isPlatformAdminMock({ DEV, VITE_P0_PLATFORM_ADMIN_MOCK: flag }),
        DEV === true && flag === "true",
      );
    }
  }
  assert.equal(isPlatformAdminMock(undefined), false);
});

test("all mock readers provide rich scoped aggregates without fetching or login", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("Mock must never fetch");
  };
  try {
    for (const preset of ["day", "7d", "31d", "12m"] as const) {
      const q = { ...rangeQuery(preset), limit: 25, offset: 0 };
      const overview = await mock.readAdminOverview("", q);
      assert.ok(overview.registered_users > 10000 && overview.new_users > 0);
      assert.equal(overview.signup_series.length, 12);
      const revenue = await mock.readAdminRevenue("", q);
      assert.ok(revenue.paid_revenue_vnd.value! > 0);
      assert.equal(
        revenue.series.reduce((sum, row) => sum + row.paid_count!, 0),
        revenue.paid_count,
      );
      assert.equal(
        revenue.series.reduce((sum, row) => sum + row.revenue_vnd!, 0),
        revenue.paid_revenue_vnd.value,
      );
      assert.equal(
        revenue.by_plan.reduce((sum, row) => sum + row.paid_count, 0),
        revenue.paid_count,
      );
      assert.equal(
        overview.signup_series.reduce((sum, row) => sum + row.users, 0),
        overview.new_users,
      );
      assert.ok(
        revenue.pending! > 0 &&
          revenue.failed! > 0 &&
          revenue.cancelled! > 0 &&
          revenue.expired! > 0,
      );
      assert.deepEqual(revenue.window, { from: q.from, to: q.to });
      for (const reader of [mock.readWebAnalytics, mock.readStudioAnalytics]) {
        const data = await reader("", q);
        assert.ok(data.summary.average_engaged_seconds.value! > 0);
        assert.ok(data.summary.retention_d7.returning_users! > 0);
        assert.equal(data.summary.retention_d7.rate, 0.68);
        assert.equal(data.series.points.length, 12);
      }
      assert.equal((await mock.readGeography("", q)).website.regions.length, 3);
      assert.ok((await mock.readDataQuality("", q)).studio.region_coverage_percent.value! > 0);
      assert.equal((await mock.readFeedbackSummary("", q)).rating_distribution.length, 5);
      assert.equal((await mock.readAdminMerchants("", q)).items.length, 0);
      assert.equal(revenue.by_merchant.length, 0);
      assert.ok((await mock.readAuditSecurity("", q)).items.length > 0);
      assert.ok((await mock.readDashboard("", q)).metrics.length > 15);
    }
    assert.equal("mockConcurrentViewers" in mock, false);
    assert.equal("loginPlatformAdmin" in mock, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("preview banner and reader isolation leave production contract gate intact", () => {
  const source = (name: string) =>
    readFileSync(new URL(`../src/features/platform-admin/${name}`, import.meta.url), "utf8");
  assert.match(source("PlatformAdminDashboard.tsx"), /DỮ LIỆU MẪU — LOCAL PREVIEW/);
  assert.match(source("PlatformAdminDashboard.tsx"), /if \(mock\) return;/);
  assert.match(source("client.ts"), /verifiedAggregateRoutes = new Set<string>\(\)/);
  assert.doesNotMatch(source("client.ts"), /mockData|mockMode/);
  assert.doesNotMatch(source("mockData.ts"), /fetch\(|\bemail:|\bphone:|\bmessage:|Authorization/);
});

test("preview comment_to_speech_ms stays unsupported without a correlated speech producer", async () => {
  const q = { ...rangeQuery("7d"), limit: 25, offset: 0 };
  const metric = (await mock.readDashboard("", q)).metrics.find(
    (item) => item.id === "comment_to_speech_ms",
  );
  assert.ok(metric);
  assert.equal(metric.availability, "unsupported");
  assert.equal(metric.value, null);
  assert.equal(metric.unit, "ms");
  assert.ok(metric.reason && /producer/.test(metric.reason));
  assert.notEqual(metric.reason, "synthetic_preview");
});

test("preview shows a disabled, explained sign-out button instead of hiding it", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(dashboard, /hidden=\{mock\}/);
  assert.match(dashboard, /disabled=\{mock\}/);
  assert.match(
    dashboard,
    /title=\{mock \? "Chế độ xem thử không có phiên quản trị thật để đăng xuất" : undefined\}/,
  );
  assert.match(dashboard, /if \(mock\) return;/);
});
