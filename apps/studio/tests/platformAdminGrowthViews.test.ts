import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function view(name: string) {
  return readFileSync(
    new URL(`../src/features/platform-admin/views/${name}.tsx`, import.meta.url),
    "utf8",
  );
}

test("growth views are semantic read-only presentations", () => {
  for (const name of ["WebAnalyticsView", "ProductUsageView", "RealtimeView", "GeographyView"]) {
    const source = view(name);
    assert.match(source, /<h2/);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|method=["'](?:post|put|patch|delete)/i);
  }
});

test("website and Studio usage keep separate identities and availability", () => {
  const web = view("WebAnalyticsView");
  const studio = view("ProductUsageView");
  assert.match(web, /Khách truy cập website/);
  assert.match(web, /summary\.users/);
  assert.doesNotMatch(web, /studio_online_2m|DAU Studio/);
  assert.match(studio, /Người dùng Studio/);
  for (const field of [
    "dau",
    "wau",
    "mau",
    "sessions",
    "average_engaged_seconds",
    "top_routes",
    "top_features",
    "retention_d7",
  ])
    assert.ok(studio.includes(field), `Studio view missing ${field}`);
  assert.doesNotMatch(studio, /website_active_5m|Khách truy cập website/);
});

test("realtime explains every window independently and does not infer livestream from analytics", () => {
  const source = view("RealtimeView");
  for (const field of ["website_active_5m", "website_active_30m", "studio_online_2m"])
    assert.ok(source.includes(field), `missing ${field}`);
  for (const text of ["5 phút", "30 phút", "2 phút", "Livestream"])
    assert.ok(source.includes(text), `missing ${text}`);
  assert.match(source, /livestreamNow/);
});

test("geography is coarse, shows coverage and unknown, and never exposes IP precision", () => {
  const source = view("GeographyView");
  for (const field of [
    "region_coverage_percent",
    "unknown_events",
    "regions",
    "country_code",
    "region_name",
  ])
    assert.ok(source.includes(field), `missing geography field ${field}`);
  assert.match(source, /Khu vực gần đúng/);
  assert.match(source, /Không xác định/);
  assert.doesNotMatch(source, /raw.?ip|ip_address|latitude|longitude|tọa độ|bản đồ chính xác/i);
});

test("growth trends and rankings provide accessible alternatives through shared primitives", () => {
  assert.match(view("WebAnalyticsView"), /TrendChart/);
  assert.match(view("ProductUsageView"), /TrendChart/);
  assert.match(view("ProductUsageView"), /DataTable|BreakdownChart/);
  assert.match(view("GeographyView"), /DataTable/);
});

test("growth views are reachable from bounded navigation and use independent read-only sources", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const navigation = readFileSync(
    new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
    "utf8",
  );
  for (const name of ["WebAnalyticsView", "ProductUsageView", "RealtimeView", "GeographyView"])
    assert.ok(dashboard.includes(name), `dashboard must render ${name}`);
  for (const reader of ["readWebAnalytics", "readStudioAnalytics", "readRealtime", "readGeography"])
    assert.ok(dashboard.includes(reader), `dashboard must use ${reader}`);
  for (const id of ["web-analytics", "studio-usage", "geography"])
    assert.match(dashboard, new RegExp(`activeView === ["']${id}["']`));
  // "Đang hoạt động" is a block of the overview, shown only once its source answered.
  assert.match(
    dashboard,
    /activity=\{[\s\S]*?realtimeState\.kind === "ready"[\s\S]*?<RealtimeView/,
  );
  assert.match(navigation, /fullNavigationItems/);
});
test("empty Studio retention cohort is missing, never an available null metric", () => {
  const studio = view("ProductUsageView");
  assert.match(
    studio,
    /retention\.availability === "available" && retention\.rate === null\s*\? "unknown"\s*:\s*retention\.availability/,
  );
  assert.match(studio, /value:\s*retention\.rate === null \? null : retention\.rate \* 100/);
});
test("Studio product-usage copy discloses consent-only coverage without relabeling realtime", () => {
  const studio = view("ProductUsageView");
  const overview = readFileSync(
    new URL("../src/features/platform-admin/views/overviewModel.ts", import.meta.url),
    "utf8",
  );
  assert.match(studio, /chỉ[^.\n]*người dùng[^.\n]*đồng ý[^.\n]*đo lường Studio/i);
  assert.match(
    overview,
    /id:\s*"studio_active_users"[\s\S]{0,300}helper:\s*"[^"]*đồng ý[^"]*đo lường Studio/i,
  );
  assert.doesNotMatch(
    overview,
    /id:\s*"studio_online"[\s\S]{0,240}helper:\s*"[^"]*đồng ý[^"]*đo lường Studio/i,
  );
});
