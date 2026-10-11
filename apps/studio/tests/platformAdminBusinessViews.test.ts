import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildOverviewModel } from "../src/features/platform-admin/views/overviewModel.ts";

const from = "2026-10-01T00:00:00Z";
const to = "2026-10-08T00:00:00Z";
const ready = <T>(data: T) => ({ key: "k", kind: "ready" as const, data });
const failed = { key: "k", kind: "unavailable" as const };
const available = (value: number) => ({ availability: "available" as const, value });
const unknown = { availability: "unknown" as const, value: null, reason: "not_measured" };

const overview = {
  window: { from, to },
  registered_users: 120,
  new_users: 9,
  total_workspaces: 45,
  new_workspaces: 4,
  active_users: 100,
  inactive_users: 20,
  customers_with_workspace: 90,
  customers_with_phone: 70,
  survey_email_eligible: 50,
  survey_phone_eligible: 30,
  signup_series: [],
  bucket: "day" as const,
};
const revenue = {
  window: { from, to },
  transactions: 12,
  pending: 1,
  failed: 2,
  cancelled: 0,
  expired: 0,
  paid_count: 8,
  paid_revenue_vnd: available(0),
  aov_vnd: available(0),
  mrr: unknown,
  arr: unknown,
  refunds: unknown,
  series: [],
  by_plan: [],
  by_merchant: [],
  limit: 25,
  offset: 0,
};
const surface = (surface: "website" | "studio", users: number) => ({
  bucket: "day" as const,
  summary: {
    surface,
    from,
    to,
    now: to,
    users: available(users),
    sessions: available(users + 2),
    sessions_per_user: available(1.2),
    average_engaged_seconds: available(75),
    active_now: unknown,
    active_30m: available(2),
    dau: available(users),
    wau: available(users),
    mau: unknown,
    top_routes: { availability: "available" as const, items: [] },
    top_features: { availability: "unknown" as const, items: [], reason: "not_measured" },
    retention_d7: {
      availability: "unknown" as const,
      cohort_users: null,
      returning_users: null,
      rate: null,
      reason: "not_measured",
    },
  },
  series: { availability: "available" as const, bucket: "day" as const, points: [] },
});
const realtime = {
  now: to,
  website_active_5m: available(3),
  website_active_30m: available(6),
  studio_online_2m: available(2),
};
const feedback = {
  availability: "available" as const,
  window: { from, to },
  bucket: "day" as const,
  submissions: 5,
  unique_customers: 4,
  average_rating: 4.5,
  rating_distribution: [],
  category_distribution: [],
  source_distribution: [],
  follow_up_allowed: 2,
  new_unresolved: 1,
  trend: [],
};

function sources(overrides = {}) {
  return {
    revenue: ready(revenue),
    overview: ready(overview),
    web: ready(surface("website", 31)),
    studio: ready(surface("studio", 14)),
    realtime: ready(realtime),
    feedback: ready(feedback),
    livestreamNow: available(1),
    ...overrides,
  };
}

test("overview leads with commercial KPIs in the agreed five-second scan order", () => {
  const model = buildOverviewModel(sources());
  assert.deepEqual(
    model.cards.map((card) => card.id),
    ["paid_revenue", "transactions", "total_users", "new_users", "feedback_count"],
  );
  assert.equal(model.cards[0].value, 0);
  assert.equal(model.cards[0].availability, "available");
  assert.equal(model.cards[1].value, 12);
  assert.equal(model.cards.at(-1)?.value, 5);
});

test("one failed data family stays isolated and never blanks measured business results", () => {
  const model = buildOverviewModel(sources({ web: failed }));
  assert.equal(model.cards.find((card) => card.id === "transactions")?.value, 12);
  assert.equal(model.cards.find((card) => card.id === "total_users")?.value, 120);
  assert.equal(model.cards.find((card) => card.id === "new_users")?.value, 9);
  assert.equal(model.cards.find((card) => card.id === "feedback_count")?.value, 5);
  assert.equal(
    model.cards.some((card) => card.id === "website_visitors"),
    false,
  );
});

test("missing producer evidence remains missing instead of becoming zero", () => {
  const model = buildOverviewModel(
    sources({
      feedback: ready({
        ...feedback,
        availability: "unknown" as const,
        submissions: null,
        unique_customers: null,
        average_rating: null,
        follow_up_allowed: null,
        new_unresolved: null,
      }),
    }),
  );
  const card = model.cards.find((item) => item.id === "feedback_count");
  assert.equal(card?.availability, "unknown");
  assert.equal(card?.value, null);
});

test("primary overview language is commercial Vietnamese, not developer terminology", () => {
  const model = buildOverviewModel(sources());
  const text = JSON.stringify(model);
  assert.doesNotMatch(text, /API|JWT|ClickHouse|endpoint|producer|telemetry/i);
  for (const expected of [
    "Doanh thu đã thanh toán",
    "Tổng giao dịch",
    "Tổng người dùng",
    "Phản hồi người dùng",
    "Cần chú ý",
  ])
    assert.ok(text.includes(expected), `missing ${expected}`);
  const component = readFileSync(
    new URL("../src/features/platform-admin/views/OverviewView.tsx", import.meta.url),
    "utf8",
  );
  assert.match(component, /Tổng quan kinh doanh/);
  assert.match(component, /Cần chú ý/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
});

test("dashboard wires Overview from independent A/B/C reads before legacy operational fallback", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  for (const read of [
    "readAdminOverview",
    "readAdminRevenue",
    "readWebAnalytics",
    "readStudioAnalytics",
    "readRealtime",
    "readFeedbackSummary",
  ])
    assert.ok(dashboard.includes(read), `missing independent ${read}`);
  assert.ok((dashboard.match(/useAdminQuery/g) || []).length >= 6);
  const overviewAt = dashboard.indexOf("<OverviewView");
  const legacyFallbackAt = dashboard.search(/<section\s+className="platform-admin__legacy-detail"/);
  assert.ok(
    overviewAt >= 0 && legacyFallbackAt > overviewAt,
    "Overview must render before legacy dashboard fallback",
  );
});

test("overview puts real revenue trend directly below the core KPI row for the selected period", () => {
  const view = readFileSync(
    new URL("../src/features/platform-admin/views/OverviewView.tsx", import.meta.url),
    "utf8",
  );
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(view, /import \{ TrendChart \}/);
  assert.match(view, /sources\.revenue\.kind === "ready"/);
  assert.match(view, /Xu hướng doanh thu/);
  assert.match(view, /periodLabel/);
  assert.match(view, /Chưa có dữ liệu xu hướng doanh thu/);
  assert.match(dashboard, /periodLabel=\{rangeLabels\[rangePreset\]\}/);
});
test("commercial overview styling uses semantic theme tokens and responsive readable grids", () => {
  const css = readFileSync(
    new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
    "utf8",
  );
  for (const selector of [
    "platform-admin__overview",
    "platform-admin__metric-grid",
    "platform-admin__metric-card",
    "platform-admin__attention",
  ])
    assert.ok(css.includes(selector), `missing ${selector}`);
  for (const token of [
    "var(--pa-surface)",
    "var(--pa-text)",
    "var(--pa-text-muted)",
    "var(--pa-line)",
  ])
    assert.ok(css.includes(token), `missing semantic token ${token}`);
  assert.match(css, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*767px\)/);
});

test("loading and permission failures stay distinct and never produce a false all-clear", () => {
  const loadingRevenue = buildOverviewModel(
    sources({ revenue: { key: "k", kind: "loading" as const } }),
  );
  assert.equal(
    loadingRevenue.cards.find((card) => card.id === "paid_revenue")?.availability,
    "loading",
  );
  assert.ok(loadingRevenue.notices.some((notice) => notice.includes("Đang cập nhật")));
  assert.equal(
    loadingRevenue.notices.some((notice) => notice.includes("Không có vấn đề nổi bật")),
    false,
  );

  const forbiddenCustomers = buildOverviewModel(
    sources({ overview: { key: "k", kind: "forbidden" as const } }),
  );
  assert.equal(
    forbiddenCustomers.cards.find((card) => card.id === "total_users")?.availability,
    "forbidden",
  );
  assert.ok(
    forbiddenCustomers.notices.some((notice) =>
      notice.includes("Không có quyền xem số liệu người dùng"),
    ),
  );

  const failedRevenue = buildOverviewModel(sources({ revenue: failed }));
  assert.ok(failedRevenue.notices.some((notice) => notice.includes("chưa thể xác minh doanh thu")));
});

test("executive overview keeps operational livestream metrics out of the core KPI row", () => {
  const model = buildOverviewModel(sources());
  assert.equal(
    model.cards.some((item) => item.id === "livestream_live"),
    false,
  );
  assert.equal(model.cards.length, 5);
});

test("overview uses one concise live status and keeps legacy navigation inside a semantic detail section", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const view = readFileSync(
    new URL("../src/features/platform-admin/views/OverviewView.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(dashboard, /id="admin-content"[^>]*aria-live=/);
  assert.match(view, /aria-busy=/);
  assert.equal((view.match(/role="status"/g) || []).length, 1);
  assert.match(view, /Khoảng thời gian/);
  assert.match(view, /Trạng thái dữ liệu/);
  assert.match(dashboard, /<section\s+className="platform-admin__legacy-detail"/);
  assert.match(dashboard, /id="admin-legacy-title"/);
  assert.ok(dashboard.indexOf('role="tablist"') > dashboard.indexOf('id="admin-legacy-title"'));
});

test("realtime context text matches the actual query state instead of claiming endless loading", async () => {
  const { realtimeContextLabel } =
    await import("../src/features/platform-admin/views/overviewModel.ts");
  assert.equal(realtimeContextLabel({ key: "k", kind: "loading" }), "đang cập nhật");
  assert.equal(realtimeContextLabel({ key: "k", kind: "forbidden" }), "không có quyền xem");
  assert.equal(realtimeContextLabel({ key: "k", kind: "disabled" }), "chưa được bật");
  assert.equal(realtimeContextLabel({ key: "k", kind: "unavailable" }), "tạm thời không khả dụng");
  assert.match(realtimeContextLabel(ready(realtime)), /^cập nhật lúc /);
});

test("operational livestream state does not clutter the executive overview", () => {
  const loading = buildOverviewModel(
    sources({ livestreamNow: { availability: "loading", value: null } }),
  );
  const forbidden = buildOverviewModel(
    sources({ livestreamNow: { availability: "forbidden", value: null } }),
  );
  assert.equal(
    loading.cards.some((card) => card.id === "livestream_live"),
    false,
  );
  assert.equal(
    forbidden.cards.some((card) => card.id === "livestream_live"),
    false,
  );
  assert.equal(
    forbidden.notices.some((notice) => notice.includes("trạng thái live")),
    false,
  );
});

test("overview announces only the settled summary and uses a truthful Vietnamese time context", () => {
  const view = readFileSync(
    new URL("../src/features/platform-admin/views/OverviewView.tsx", import.meta.url),
    "utf8",
  );
  assert.match(view, /settled/);
  assert.match(view, /settled\s*\?\s*\(/);
  assert.match(view, /Đã tải xong/);
  assert.match(view, /giờ Việt Nam/);
  assert.doesNotMatch(view, /realtimeAt \? `cập nhật lúc/);
});

test("legacy operational detail uses a correct heading hierarchy and accessible tab counters", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const legacyAt = dashboard.indexOf('id="admin-legacy-title"');
  assert.ok(legacyAt >= 0);
  const legacy = dashboard.slice(legacyAt);
  assert.match(legacy, /<h3>/);
  assert.doesNotMatch(legacy, /<span aria-label={`đã đo/);
  assert.match(legacy, /platform-admin__sr-only/);
  assert.match(legacy, /aria-hidden="true"/);
});

test("legacy livestream adapter preserves loading and forbidden before Overview", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const start = dashboard.indexOf("const livestreamNow");
  const end = dashboard.indexOf("if (!authorized)", start);
  const adapter = dashboard.slice(start, end);
  assert.match(adapter, /visible\.kind === "loading"[\s\S]*availability: "loading"/);
  assert.match(adapter, /visible\.kind === "forbidden"[\s\S]*availability: "forbidden"/);
});

test("overview transaction statuses come only from the revenue contract and stay missing, never zero, when unavailable", () => {
  const view = readFileSync(
    new URL("../src/features/platform-admin/views/OverviewView.tsx", import.meta.url),
    "utf8",
  );
  for (const key of ["paid_count", "pending", "failed", "cancelled", "expired"])
    assert.ok(view.includes(`["${key}", "`), key);
  assert.match(view, /revenueData \? \(/);
  assert.match(view, /<AdminState kind=\{sources\.revenue\.kind/);
  assert.match(view, /value === null\s*\?\s*"Chưa có dữ liệu"/);
});
