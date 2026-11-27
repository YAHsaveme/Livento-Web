import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { signupTrendPoints } from "../src/features/platform-admin/signupTrend.ts";
import { buildIndexedTrendSegments } from "../src/features/platform-admin/components/metricFormatting.ts";
import {
  buildOverviewModel,
  livestreamNowFromOverview,
} from "../src/features/platform-admin/views/overviewModel.ts";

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

test("sparse Nov 1, 2 and 20 signups use elapsed ICT days and distinguish covered from unknown gaps", () => {
  const data = {
    bucket: "day" as const,
    time_zone: "Asia/Ho_Chi_Minh" as const,
    window: { from: "2026-10-31T17:00:00Z", to: "2026-11-20T17:00:00Z" },
    observed_at: "2026-11-20T17:00:00Z",
    new_users: 6,
    signup_series: [
      { at: "2026-11-01T00:00:00+07:00", users: 1 },
      { at: "2026-11-01T17:00:00Z", users: 2 },
      { at: "2026-11-19T17:00:00Z", users: 3 },
    ],
  };
  const covered = signupTrendPoints(data);
  assert.equal(covered.length, 20);
  assert.deepEqual(
    [covered[0].label, covered[1].label, covered[19].label],
    ["1/11/2026", "2/11/2026", "20/11/2026"],
  );
  assert.deepEqual(
    covered.map(({ value }) => value),
    [1, 2, ...Array(17).fill(0), 3],
  );
  const unknown = signupTrendPoints({ ...data, new_users: 7 });
  assert.deepEqual(
    unknown.map(({ value }) => value),
    [1, 2, ...Array(17).fill(null), 3],
  );
  assert.deepEqual(
    buildIndexedTrendSegments(unknown).map((segment) => segment.map(({ index }) => index)),
    [[0, 1], [19]],
  );
  assert.deepEqual(signupTrendPoints({ ...data, new_users: 0, signup_series: [] }), []);

  const partial = signupTrendPoints({
    ...data,
    window: { from: "2026-10-30T23:00:00Z", to: "2026-11-20T17:00:00.000001Z" },
  });
  assert.deepEqual(
    partial.map(({ value }) => value),
    [null, 1, 2, ...Array(17).fill(0), 3, null],
  );
  const observedEarly = signupTrendPoints({ ...data, observed_at: "2026-11-19T16:59:59.999999Z" });
  assert.equal(observedEarly[18].value, null);
  assert.equal(observedEarly[19].value, 3);
});

test("signup periods follow ICT Mondays, month lengths and year boundaries", () => {
  const data = {
    time_zone: "Asia/Ho_Chi_Minh" as const,
    observed_at: "2028-01-01T00:00:00Z",
    new_users: 2,
  };
  for (const [bucket, from, middle, last, to, labels] of [
    [
      "week",
      "2026-11-01T17:00:00Z",
      "2026-11-08T17:00:00Z",
      "2026-11-15T17:00:00Z",
      "2026-11-22T17:00:00Z",
      ["2/11/2026", "9/11/2026", "16/11/2026"],
    ],
    [
      "month",
      "2026-12-31T17:00:00Z",
      "2027-01-31T17:00:00Z",
      "2027-02-28T17:00:00Z",
      "2027-03-31T17:00:00Z",
      ["1/2027", "2/2027", "3/2027"],
    ],
  ] as const) {
    const points = signupTrendPoints({
      ...data,
      bucket,
      window: { from, to },
      signup_series: [
        { at: from, users: 1 },
        { at: last, users: 1 },
      ],
    });
    assert.deepEqual(
      points.map(({ label }) => label),
      labels,
    );
    assert.deepEqual(
      points.map(({ value }) => value),
      [1, 0, 1],
      middle,
    );
  }
  assert.deepEqual(
    signupTrendPoints({
      ...data,
      bucket: "year",
      window: { from: "2026-12-31T16:59:59Z", to: "2027-12-31T17:00:00Z" },
      signup_series: [{ at: "2025-12-31T17:00:00Z", users: 2 }],
    }),
    [
      { label: "2026", value: 2 },
      { label: "2027", value: 0 },
    ],
  );
});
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
    [
      "paid_revenue",
      "paid_transactions",
      "livestream_live",
      "total_users",
      "new_users",
      "website_visitors",
      "feedback_count",
      "studio_active_users",
      "studio_online",
    ],
  );
  assert.equal(model.cards[0].value, 0);
  assert.equal(model.cards[0].availability, "available");
  assert.equal(model.cards.find((card) => card.id === "feedback_count")?.value, 5);
});

test("one failed data family stays isolated and never blanks measured business results", () => {
  const model = buildOverviewModel(sources({ web: failed }));
  assert.equal(
    model.cards.find((card) => card.id === "website_visitors")?.availability,
    "unavailable",
  );
  assert.equal(model.cards.find((card) => card.id === "paid_transactions")?.value, 8);
  assert.equal(model.cards.find((card) => card.id === "total_users")?.value, 120);
  assert.equal(model.cards.find((card) => card.id === "feedback_count")?.value, 5);
  assert.ok(model.notices.some((notice) => notice.includes("lượt truy cập website")));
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
    "Giao dịch đã thanh toán",
    "Khách hàng",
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
  assert.match(css, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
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
      notice.includes("Không có quyền xem số liệu khách hàng"),
    ),
  );

  const failedRevenue = buildOverviewModel(sources({ revenue: failed }));
  assert.ok(failedRevenue.notices.some((notice) => notice.includes("chưa thể xác minh doanh thu")));
});

test("livestream card states exactly what is measured instead of claiming confirmed external broadcast", () => {
  const card = buildOverviewModel(sources()).cards.find((item) => item.id === "livestream_live");
  assert.equal(card?.label, "Phiên đang live");
  assert.match(card?.helper || "", /chưa xác nhận tín hiệu phát ra nền tảng/i);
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
  assert.match(view, /Đang hoạt động/);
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

test("legacy livestream source preserves loading and forbidden semantics in the overview", () => {
  const loading = buildOverviewModel(
    sources({ livestreamNow: { availability: "loading", value: null } }),
  );
  assert.equal(
    loading.cards.find((card) => card.id === "livestream_live")?.availability,
    "loading",
  );
  const forbidden = buildOverviewModel(
    sources({ livestreamNow: { availability: "forbidden", value: null } }),
  );
  assert.equal(
    forbidden.cards.find((card) => card.id === "livestream_live")?.availability,
    "forbidden",
  );
  assert.ok(forbidden.notices.some((notice) => notice.includes("trạng thái live")));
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

test("live-now adapter preserves loading and forbidden from the overview route", () => {
  assert.equal(livestreamNowFromOverview({ key: "k", kind: "loading" }).availability, "loading");
  assert.equal(
    livestreamNowFromOverview({ key: "k", kind: "forbidden" }).availability,
    "forbidden",
  );
  assert.equal(
    livestreamNowFromOverview({ key: "k", kind: "unavailable" }).availability,
    "unavailable",
  );
});

test("a live source that is not measured shows no data, never a misleading not-enabled notice", () => {
  const model = buildOverviewModel(
    sources({ livestreamNow: { availability: "unknown", value: null, reason: "not_available" } }),
  );
  assert.equal(model.cards.find((card) => card.id === "livestream_live")?.availability, "unknown");
  assert.ok(!model.notices.some((notice) => notice.includes("trạng thái live")));
});
