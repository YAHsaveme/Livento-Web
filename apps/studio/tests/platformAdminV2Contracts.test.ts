import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  parseAdminOverview,
  parseAdminRevenue,
  parseFeedbackSummary,
  parseGeography,
  parseDataQuality,
  parseStudioAnalytics,
  parseSurveyContacts,
  parseWebAnalytics,
} from "../src/features/platform-admin/contracts.ts";
import {
  analyticsQueryString,
  businessQueryString,
  operationalQueryString,
  rangeQuery,
} from "../src/features/platform-admin/query.ts";
import {
  readAdminOverview,
  readAdminRevenue,
  readAdminMerchants,
  readAuditSecurity,
  readStudioAnalytics,
  readRealtime,
  readGeography,
  readDataQuality,
  readFeedbackSummary,
  readWebAnalytics,
} from "../src/features/platform-admin/client.ts";

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;

function jwt() {
  return `h.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url")}.s`;
}

const from = "2026-10-01T00:00:00.000Z";
const to = "2026-10-08T00:00:00.000Z";
const win = { from, to };
const available = (value: number) => ({ availability: "available", value, reason: "" });
const missing = { availability: "unknown", value: null, reason: "producer_unavailable" };

const overview = {
  window: win,
  registered_users: 10,
  new_users: 2,
  total_workspaces: 4,
  new_workspaces: 1,
  active_users: 9,
  inactive_users: 1,
  customers_with_workspace: 8,
  customers_with_phone: 6,
  survey_email_eligible: 5,
  survey_phone_eligible: 3,
  signup_series: [{ at: from, users: 2 }],
  bucket: "day",
};

const revenue = {
  window: win,
  transactions: 5,
  pending: 1,
  failed: 0,
  cancelled: 0,
  expired: 0,
  paid_count: 4,
  paid_revenue_vnd: available(400000),
  aov_vnd: available(100000),
  mrr: missing,
  arr: missing,
  refunds: missing,
  series: [{ at: from, paid_count: 4, revenue_vnd: 400000 }],
  by_plan: [{ id: "71000000-0000-4000-8000-000000000001", paid_count: 4, revenue_vnd: 400000 }],
  by_merchant: [],
  limit: 25,
  offset: 0,
};

const webAnalytics = {
  bucket: "day",
  summary: {
    surface: "website",
    from,
    to,
    now: to,
    users: available(8),
    sessions: available(10),
    sessions_per_user: available(1.25),
    average_engaged_seconds: available(74),
    active_now: missing,
    active_30m: available(2),
    dau: available(4),
    wau: available(8),
    mau: missing,
    top_routes: { availability: "available", items: [{ key: "/", events: 10 }] },
    top_features: { availability: "unsupported", items: null, reason: "not_applicable" },
    retention_d7: {
      availability: "unknown",
      cohort_users: null,
      returning_users: null,
      rate: null,
      reason: "history_unavailable",
    },
  },
  series: {
    availability: "available",
    bucket: "day",
    points: [{ timestamp: from, users: 4, sessions: 5, events: 9 }],
  },
};

const feedbackSummary = {
  availability: "available",
  window: win,
  bucket: "day",
  submissions: 3,
  unique_customers: 2,
  average_rating: 4.5,
  rating_distribution: [{ rating: 5, count: 2 }],
  category_distribution: [{ key: "product", count: 3 }],
  source_distribution: [{ key: "studio", count: 3 }],
  follow_up_allowed: 1,
  new_unresolved: 2,
  trend: [{ at: from, count: 3 }],
};

beforeEach(() => {
  globalThis.window = { atob: globalThis.atob } as unknown as Window & typeof globalThis;
});
afterEach(() => {
  globalThis.window = originalWindow;
  globalThis.fetch = originalFetch;
});

test("range builders keep operational reads at 31 days and allow bounded 12-month aggregates", () => {
  const operational = rangeQuery("31d", new Date(to));
  assert.match(operationalQueryString({ ...operational, limit: 25, offset: 0 }), /limit=25/);
  const annual = rangeQuery("12m", new Date(to));
  assert.equal(annual.bucket, "month");
  assert.throws(() => operationalQueryString({ ...annual, limit: 25, offset: 0 }));
  assert.match(businessQueryString({ ...annual, limit: 25, offset: 0 }), /bucket=month/);
  assert.match(analyticsQueryString(annual), /bucket=month/);
});

test("A/C parsers preserve measured zero and reject negative counts, bad dates and fabricated availability", () => {
  assert.equal(parseAdminOverview(overview).new_users, 2);
  assert.equal(parseAdminRevenue(revenue).failed, 0);
  assert.equal(parseFeedbackSummary(feedbackSummary).submissions, 3);
  assert.throws(() => parseAdminOverview({ ...overview, registered_users: -1 }));
  assert.throws(() => parseAdminOverview({ ...overview, window: { from: "bad", to } }));
  assert.throws(() =>
    parseAdminRevenue({ ...revenue, paid_revenue_vnd: { availability: "unknown", value: 0 } }),
  );
  assert.throws(() =>
    parseFeedbackSummary({ ...feedbackSummary, availability: "available", submissions: null }),
  );
});

test("B analytics parser keeps unknown distinct from zero and validates surface/window", () => {
  const parsed = parseWebAnalytics(webAnalytics);
  assert.equal(parsed.summary.users.value, 8);
  assert.equal(parsed.summary.mau.value, null);
  assert.deepEqual(parsed.summary.top_features.items, []);
  assert.throws(() =>
    parseWebAnalytics({ ...webAnalytics, summary: { ...webAnalytics.summary, surface: "studio" } }),
  );
  assert.throws(() =>
    parseWebAnalytics({
      ...webAnalytics,
      summary: { ...webAnalytics.summary, users: { availability: "unknown", value: 0 } },
    }),
  );
});

test("analytics parsers accept backend website discriminator, nil rankings, empty retention and website geo/quality", () => {
  const emptyRetentionStudio = {
    ...webAnalytics,
    summary: {
      ...webAnalytics.summary,
      surface: "studio",
      top_features: { availability: "unknown", items: null, reason: "producer_unavailable" },
      retention_d7: {
        availability: "available",
        cohort_users: 0,
        returning_users: 0,
        rate: null,
        reason: "empty_cohort",
      },
    },
  };
  const studio = parseStudioAnalytics(emptyRetentionStudio);
  assert.deepEqual(studio.summary.top_features.items, []);
  assert.equal(studio.summary.retention_d7.rate, null);

  const metric = { availability: "available", value: 50, reason: "" };
  const geo = parseGeography({
    website: {
      surface: "website",
      from,
      to,
      availability: "available",
      coverage_scope: "coarse_region",
      history_availability: "available",
      total_events: 10,
      covered_events: 5,
      unknown_events: 5,
      region_coverage_percent: metric,
      regions: [],
    },
    studio: {
      surface: "studio",
      from,
      to,
      availability: "available",
      coverage_scope: "coarse_region",
      history_availability: "available",
      total_events: 10,
      covered_events: 5,
      unknown_events: 5,
      region_coverage_percent: metric,
      regions: [],
    },
  });
  assert.equal(geo.website.surface, "website");

  const timestamp = { availability: "available", value: to };
  const qualitySurface = (surface) => ({
    surface,
    from,
    to,
    coverage_scope: "bounded",
    latest_ingested_event_at: timestamp,
    latest_occurred_event_at: timestamp,
    source_freshness_seconds: metric,
    average_ingestion_lag_seconds: metric,
    heartbeat_producer_available: metric,
    region_coverage_percent: metric,
    consented_event_coverage: metric,
    duplicate_events: metric,
    rejected_events: metric,
  });
  const quality = parseDataQuality({
    website: qualitySurface("website"),
    studio: qualitySurface("studio"),
  });
  assert.equal(quality.website.surface, "website");
});

test("survey contacts remain channel-minimized and reject opposite-channel PII", () => {
  const emailPage = {
    availability: "available",
    window: win,
    channel: "email",
    cohort: "new_customer",
    items: [
      {
        user_id: "71000000-0000-4000-8000-000000000001",
        name: "KhÃ¡ch hÃ ng",
        email: "customer@example.com",
        phone: null,
        signup_at: from,
        consent_updated_at: from,
        current_subscriptions: [],
        last_paid_at: null,
      },
    ],
    limit: 25,
    offset: 0,
    evaluated_candidates: 1,
    has_more_candidates: false,
  };
  assert.equal(parseSurveyContacts(emailPage).items[0].email, "customer@example.com");
  assert.throws(() =>
    parseSurveyContacts({
      ...emailPage,
      items: [{ ...emailPage.items[0], phone: "+84901234567" }],
    }),
  );
  const phonePage = {
    ...emailPage,
    channel: "phone",
    items: [{ ...emailPage.items[0], email: null, phone: "+84901234567" }],
  };
  assert.equal(parseSurveyContacts(phonePage).items[0].phone, "+84901234567");
  assert.throws(() =>
    parseSurveyContacts({
      ...phonePage,
      items: [{ ...phonePage.items[0], email: "leak@example.com" }],
    }),
  );
});

test("unverified aggregate routes stay unavailable even when fetch offers measured fixtures", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json(overview);
  };
  const q = { from, to, bucket: "day" as const, limit: 25, offset: 0 };
  for (const reader of [
    readAdminOverview,
    readAdminRevenue,
    readAdminMerchants,
    readAuditSecurity,
    readWebAnalytics,
    readStudioAnalytics,
    readGeography,
    readDataQuality,
    readFeedbackSummary,
  ])
    await assert.rejects(reader(jwt(), q, new AbortController().signal), { status: 404 });
  await assert.rejects(readRealtime(jwt(), new AbortController().signal), { status: 404 });
  assert.equal(calls, 0);
});

test("revenue missing counts and bucket gaps never become measured zero", () => {
  const data = parseAdminRevenue({
    ...revenue,
    transactions: null,
    paid_count: null,
    bucket: "day",
    time_zone: "Asia/Ho_Chi_Minh",
    series: [{ at: from, paid_count: null, revenue_vnd: null }],
  });
  assert.equal(data.transactions, null);
  assert.equal(data.series[0].revenue_vnd, null);
  assert.deepEqual(
    parseAdminRevenue(revenue).series,
    [],
    "unverified bucket metadata withholds trends",
  );
  assert.throws(() => parseAdminRevenue({ ...revenue, time_zone: "UTC" }));
});
