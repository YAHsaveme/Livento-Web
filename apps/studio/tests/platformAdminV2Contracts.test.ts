import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import {
  parseAdminOverview,
  parseAdminRevenue,
  parseAdminUsers,
  parseFeedbackPage,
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
  feedbackListQueryString,
  surveyContactsQueryString,
} from "../src/features/platform-admin/query.ts";
import {
  readAdminOverview,
  readFeedbackSummary,
  readWebAnalytics,
} from "../src/features/platform-admin/client.ts";
import * as adminClient from "../src/features/platform-admin/client.ts";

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
const unsupported = { availability: "unsupported", value: null, reason: "producer_unavailable" };
const rate = (numerator: number, denominator: number) => ({
  availability: denominator ? "available" : "unknown",
  value: denominator ? (100 * numerator) / denominator : null,
  reason: denominator ? "recorded_source_value" : "no_eligible_denominator",
  numerator,
  denominator,
});
const missingRate = { ...unsupported, numerator: null, denominator: null };
const funnel = {
  id: "signup_to_first_paid_30d",
  availability: "available",
  reason:
    "recorded_signup_to_first_valid_payment_mature_user_cohort_not_marketing_or_trial_conversion",
  window: win,
  observed_at: to,
  bucket: "day",
  time_zone: "Asia/Ho_Chi_Minh",
  identity: "canonical_user_id_not_website_session_or_workspace",
  conversion_window_seconds: 2592000,
  followup_policy: "only_signups_with_complete_30_day_followup_before_window_end_in_denominator",
  steps: [
    { id: "signup", count: 4, conversion_rate: rate(4, 4) },
    { id: "first_paid", count: 1, conversion_rate: rate(1, 4) },
  ],
  overall_conversion: rate(1, 4),
  drop_off_count: available(3),
  drop_off_rate: rate(3, 4),
  largest_drop_off: { from_step: "signup", to_step: "first_paid", count: 3, rate: rate(3, 4) },
  maturing_signups: available(2),
  p50_time_to_convert_seconds: available(3600),
  series: [
    {
      at: from,
      eligible_signups: 4,
      converted: 1,
      maturing_signups: 2,
      conversion_rate: rate(1, 4),
    },
  ],
};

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
  observed_at: to,
  time_zone: "Asia/Ho_Chi_Minh",
  account_state_semantics: "current_account_flags_not_product_activity_or_historical_account_state",
  signup_payment_funnel: funnel,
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
  mrr: { ...missing, reason: "recurring billing semantics unverified" },
  arr: { ...missing, reason: "recurring billing semantics unverified" },
  refunds: { ...missing, reason: "refund producer unavailable" },
  series: [{ at: from, paid_count: 4, revenue_vnd: 400000 }],
  by_plan: [{ id: "71000000-0000-4000-8000-000000000001", paid_count: 4, revenue_vnd: 400000 }],
  by_merchant: [],
  limit: 25,
  offset: 0,
  bucket: "day",
  observed_at: to,
  time_zone: "Asia/Ho_Chi_Minh",
  transaction_status_semantics:
    "current_recorded_status_of_orders_created_in_window_not_historical_status_or_provider_attempts",
  payment_success_rate: rate(4, 5),
  first_time_payers: available(2),
  previous_period: {
    window: { from: "2026-09-24T00:00:00.000Z", to: from },
    paid_revenue_vnd: available(800000),
    delta_vnd: available(-400000),
    delta_percent: available(-50),
  },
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
    coverage_scope: "observed_events",
    latest_ingested_event_at: timestamp,
    latest_occurred_event_at: timestamp,
    source_freshness_seconds: metric,
    average_ingestion_lag_seconds: metric,
    heartbeat_producer_available: available(1),
    region_coverage_percent: metric,
    consented_event_coverage: metric,
    duplicate_events: metric,
    rejected_events: metric,
  });
  const quality = parseDataQuality({
    ...foundationQuality(),
    website: qualitySurface("website"),
    studio: qualitySurface("studio"),
  });
  assert.equal(quality.website.surface, "website");
});

// Independent approved ID list; do not derive this regression from a production constant.
const approvedFoundationIDs = [
  "website_users",
  "website_sessions",
  "website_session_frequency",
  "website_returning_visitors",
  "website_engagement",
  "website_realtime",
  "website_acquisition",
  "website_to_signup_conversion",
  "studio_users",
  "studio_sessions",
  "studio_engagement",
  "studio_session_frequency",
  "studio_retention_d7",
  "studio_realtime",
  "studio_active_shops",
  "website_geo_coverage",
  "studio_geo_coverage",
  "livestream_concurrency",
  "successful_sessions_count",
  "failed_sessions_count",
  "ai_live_hours_per_shop_week",
  "time_to_first_live_ms",
  "comment_answer_correctness_rate",
  "shops_live_week4",
  "live_retention_week4",
  "trial_paid_status",
  "trial_to_paid_conversion",
  "provider_cost_per_live_minute",
  "configured_provider_rate_per_minute",
  "sean_ellis_score",
  "voice_score",
  "request_volume",
  "request_error_rate",
  "request_latency_p95_ms",
  "dependency_health",
  "queue_delivery_drop_rate",
  "service_saturation",
  "service_freshness",
  "website_source_freshness",
  "studio_source_freshness",
  "llm_error_rate",
  "tts_error_rate",
  "lemonslice_error_rate",
  "slo_error_budget",
] as const;
// Snapshot of accepted foundations.go metadata; no sibling repo is needed to run tests.
const foundationFixtureSpecs = [
  [
    "website_users",
    "website",
    "count",
    "observed",
    "consented_web_traffic_events",
    "analytics/web",
    "consented_visitors_not_accounts",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    0,
    "",
  ],
  [
    "website_sessions",
    "website",
    "count",
    "observed",
    "consented_web_traffic_events",
    "analytics/web",
    "consented_session_ids",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    0,
    "",
  ],
  [
    "website_session_frequency",
    "website",
    "sessions/user",
    "derived",
    "consented_web_traffic_events",
    "analytics/web",
    "sessions_per_consented_visitor_in_window",
    "unknown",
    "read_source_route_with_nonempty_user_denominator",
    0,
    "",
  ],
  [
    "website_returning_visitors",
    "website",
    "count",
    "unsupported",
    "consented_web_traffic_events",
    "analytics/web",
    "returning_consented_visitors_not_accounts",
    "unsupported",
    "no_reviewed_admin_returning_visitor_history_aggregate",
    0,
    "",
  ],
  [
    "website_engagement",
    "website",
    "seconds/session",
    "derived",
    "consented_visible_heartbeats",
    "analytics/web",
    "visible_event_intervals_capped_at_45_seconds_not_continuous_attention",
    "unknown",
    "read_source_route_with_heartbeat_and_history_coverage",
    0,
    "",
  ],
  [
    "website_realtime",
    "website",
    "count",
    "observed",
    "consented_website_heartbeat",
    "analytics/realtime",
    "active_visitors_in_5m_not_livestreams",
    "unknown",
    "read_source_route_with_heartbeat_coverage",
    0,
    "",
  ],
  [
    "website_acquisition",
    "website",
    "count",
    "unsupported",
    "consented_web_traffic_events",
    "analytics/web",
    "acquisition_channels",
    "unsupported",
    "referrer_host_exists_but_no_reviewed_admin_acquisition_channel_aggregate",
    0,
    "",
  ],
  [
    "website_to_signup_conversion",
    "website",
    "percent",
    "unsupported",
    "none",
    "overview",
    "visitor_to_customer_identity_join",
    "unsupported",
    "no_reviewed_consented_website_visitor_to_customer_identity_attribution",
    0,
    "",
  ],
  [
    "studio_users",
    "studio",
    "count",
    "observed",
    "consented_authenticated_product_usage_events",
    "analytics/studio",
    "consented_workspace_user_pairs_not_accounts",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    0,
    "",
  ],
  [
    "studio_sessions",
    "studio",
    "count",
    "observed",
    "consented_authenticated_product_usage_events",
    "analytics/studio",
    "authenticated_session_ids",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    0,
    "",
  ],
  [
    "studio_engagement",
    "studio",
    "seconds/session",
    "derived",
    "consented_studio_visible_heartbeats",
    "analytics/studio",
    "visible_event_intervals_capped_at_45_seconds_not_continuous_attention",
    "unknown",
    "read_source_route_with_heartbeat_and_history_coverage",
    0,
    "",
  ],
  [
    "studio_session_frequency",
    "studio",
    "sessions/user",
    "derived",
    "consented_authenticated_product_usage_events",
    "analytics/studio",
    "sessions_per_authenticated_user_in_window",
    "unknown",
    "read_source_route_with_nonempty_user_denominator",
    0,
    "",
  ],
  [
    "studio_retention_d7",
    "studio",
    "ratio",
    "derived",
    "consented_authenticated_product_usage_events",
    "analytics/studio",
    "repeat_activity_not_signup_or_live_retention",
    "unknown",
    "read_source_route_with_complete_eight_day_followup",
    0,
    "",
  ],
  [
    "studio_realtime",
    "studio",
    "count",
    "observed",
    "consented_studio_heartbeat",
    "analytics/realtime",
    "online_authenticated_users_in_2m_not_livestreams",
    "unknown",
    "read_source_route_with_heartbeat_coverage",
    0,
    "",
  ],
  [
    "studio_active_shops",
    "studio",
    "count",
    "unsupported",
    "consented_authenticated_product_usage_events",
    "analytics/studio",
    "distinct_active_tenants",
    "unsupported",
    "tenant_scope_exists_but_no_reviewed_admin_distinct_active_shop_aggregate",
    0,
    "",
  ],
  [
    "website_geo_coverage",
    "geography",
    "percent",
    "derived",
    "consented_coarse_regions",
    "data-quality",
    "observed_website_events_unknown_regions_retained",
    "unknown",
    "analytics_quality_unavailable",
    0,
    "",
  ],
  [
    "studio_geo_coverage",
    "geography",
    "percent",
    "derived",
    "consented_coarse_regions",
    "data-quality",
    "observed_studio_events_unknown_regions_retained",
    "unknown",
    "analytics_quality_unavailable",
    0,
    "",
  ],
  [
    "livestream_concurrency",
    "livestream",
    "count",
    "unsupported",
    "stream_sessions_business_status",
    "dashboard",
    "current_provider_confirmed_on_air_sessions",
    "partial",
    "business_live_status_has_no_freshness_or_current_provider_confirmation",
    0,
    "",
  ],
  [
    "successful_sessions_count",
    "presentation",
    "count",
    "observed",
    "platform_admin_business_executions_v1",
    "dashboard",
    "distinct_final_business_sessions_last_execution_ended_after_evidenced_broadcast",
    "unknown",
    "window_measurement_served_by_dashboard_route",
    8,
    "gte",
  ],
  [
    "failed_sessions_count",
    "presentation",
    "count",
    "observed",
    "platform_admin_business_executions_v1",
    "dashboard",
    "distinct_final_business_sessions_last_execution_failed",
    "unknown",
    "window_measurement_served_by_dashboard_route",
    0,
    "",
  ],
  [
    "ai_live_hours_per_shop_week",
    "presentation",
    "hours/shop/week",
    "derived",
    "platform_admin_business_executions_v1",
    "dashboard",
    "exact_generation_first_evidenced_broadcast_to_terminal_per_live_shop_week",
    "unknown",
    "window_measurement_served_by_dashboard_route",
    2,
    "gte",
  ],
  [
    "time_to_first_live_ms",
    "presentation",
    "ms",
    "derived",
    "platform_admin_business_cohorts_v1",
    "dashboard",
    "median_workspace_creation_to_first_evidenced_broadcast_not_yet_live_excluded",
    "unknown",
    "window_measurement_served_by_dashboard_route",
    1800000,
    "lte",
  ],
  [
    "comment_answer_correctness_rate",
    "presentation",
    "percent",
    "unsupported",
    "none",
    "dashboard",
    "reviewed_delivered_answers",
    "unsupported",
    "no_correlated_delivered_answer_review_rubric_or_complete_denominator",
    70,
    "gte",
  ],
  [
    "shops_live_week4",
    "presentation",
    "count",
    "derived",
    "platform_admin_business_cohorts_v1+platform_admin_business_executions_v1",
    "dashboard",
    "mature_first_live_cohort_shops_with_evidenced_broadcast_21d_to_28d",
    "unknown",
    "window_measurement_served_by_dashboard_route",
    2,
    "gte",
  ],
  [
    "live_retention_week4",
    "presentation",
    "percent",
    "unsupported",
    "platform_admin_business_cohorts_v1",
    "dashboard",
    "mature_workspace_cohort_week_four_live_retention_not_studio_activity",
    "unsupported",
    "no_complete_week_four_live_cohort_followup_not_product_user_retention",
    0,
    "",
  ],
  [
    "trial_paid_status",
    "presentation",
    "count",
    "observed",
    "canonical_current_subscriptions_and_valid_payment_orders",
    "users",
    "current_subscription_status_separate_from_historical_payment",
    "partial",
    "current_subscription_facts_available_on_users_trial_enrollment_and_aggregate_not_produced",
    1,
    "gte",
  ],
  [
    "trial_to_paid_conversion",
    "presentation",
    "percent",
    "unsupported",
    "none",
    "dashboard",
    "historical_trial_enrollment_to_paid_transition",
    "unsupported",
    "no_canonical_trial_enrollment_or_trial_to_payment_attribution",
    0,
    "",
  ],
  [
    "provider_cost_per_live_minute",
    "presentation",
    "USD/minute",
    "unsupported",
    "none",
    "dashboard",
    "actual_vendor_billable_cost_over_actual_on_air_minutes",
    "unsupported",
    "actual_vendor_bill_coverage_and_complete_on_air_minute_denominator_missing",
    0,
    "",
  ],
  [
    "configured_provider_rate_per_minute",
    "presentation",
    "USD/minute",
    "configured_estimate",
    "operator_configured_provider_rates",
    "data-quality",
    "sum_of_configured_rates_assumes_all_four_providers_per_minute_not_actual_live_cost",
    "unknown",
    "all_four_finite_nonnegative_cost_inputs_required",
    0,
    "",
  ],
  [
    "sean_ellis_score",
    "manual",
    "percent",
    "manual",
    "none",
    "feedback/summary",
    "dedicated_manual_survey_rubric",
    "unsupported",
    "no_dedicated_sean_ellis_question_response_and_eligible_denominator",
    0,
    "",
  ],
  [
    "voice_score",
    "manual",
    "score/10",
    "manual",
    "none",
    "feedback/summary",
    "dedicated_manual_voice_review_rubric",
    "unsupported",
    "no_dedicated_voice_review_form_and_rubric_not_generic_feedback_rating",
    0,
    "",
  ],
  [
    "request_volume",
    "operability",
    "count",
    "unsupported",
    "request_logs_and_sampled_traces",
    "data-quality",
    "complete_bounded_service_requests",
    "unsupported",
    "no_privacy_safe_complete_request_aggregate_admin_read_model",
    0,
    "",
  ],
  [
    "request_error_rate",
    "operability",
    "percent",
    "unsupported",
    "request_logs_and_sampled_traces",
    "data-quality",
    "service_errors_over_all_requests",
    "unsupported",
    "no_complete_service_request_denominator_and_error_classification",
    0,
    "",
  ],
  [
    "request_latency_p95_ms",
    "operability",
    "ms",
    "unsupported",
    "request_logs_and_sampled_traces",
    "data-quality",
    "complete_bounded_service_request_duration_distribution",
    "unsupported",
    "no_complete_request_duration_histogram_admin_read_model",
    0,
    "",
  ],
  [
    "dependency_health",
    "operability",
    "state",
    "unsupported",
    "process_local_realtime_consumer_state",
    "data-quality",
    "whole_service_dependency_or_provider_health",
    "partial",
    "local_consumer_state_not_complete_dependency_health_no_admin_bridge",
    0,
    "",
  ],
  [
    "queue_delivery_drop_rate",
    "operability",
    "percent",
    "unsupported",
    "process_local_realtime_prometheus",
    "data-quality",
    "subscriber_delivery_attempts_not_published_events",
    "unsupported",
    "no_durable_windowed_delivered_plus_dropped_denominator_admin_read_model",
    0,
    "",
  ],
  [
    "service_saturation",
    "operability",
    "percent",
    "unsupported",
    "process_local_realtime_subscriber_gauges",
    "data-quality",
    "resource_utilization_over_configured_capacity",
    "unsupported",
    "no_capacity_denominator_or_bounded_admin_saturation_read_model",
    0,
    "",
  ],
  [
    "service_freshness",
    "operability",
    "seconds",
    "unsupported",
    "analytics_ingestion_freshness_only",
    "data-quality",
    "whole_service_heartbeat_coverage",
    "partial",
    "analytics_event_freshness_not_whole_service_heartbeat_coverage",
    0,
    "",
  ],
  [
    "website_source_freshness",
    "operability",
    "seconds",
    "derived",
    "consented_web_traffic_events",
    "data-quality",
    "latest_ingestion_in_selected_window_not_service_health",
    "unknown",
    "analytics_quality_unavailable",
    0,
    "",
  ],
  [
    "studio_source_freshness",
    "operability",
    "seconds",
    "derived",
    "consented_authenticated_product_usage_events",
    "data-quality",
    "latest_ingestion_in_selected_window_not_service_health",
    "unknown",
    "analytics_quality_unavailable",
    0,
    "",
  ],
  [
    "llm_error_rate",
    "operability",
    "percent",
    "unsupported",
    "none",
    "dashboard",
    "all_provider_attempts",
    "unsupported",
    "no_complete_provider_attempt_denominator",
    0,
    "",
  ],
  [
    "tts_error_rate",
    "operability",
    "percent",
    "unsupported",
    "none",
    "dashboard",
    "all_provider_attempts",
    "unsupported",
    "no_complete_provider_attempt_denominator",
    0,
    "",
  ],
  [
    "lemonslice_error_rate",
    "operability",
    "percent",
    "unsupported",
    "none",
    "dashboard",
    "all_provider_attempts",
    "unsupported",
    "no_complete_provider_attempt_denominator",
    0,
    "",
  ],
  [
    "slo_error_budget",
    "operability",
    "percent",
    "unsupported",
    "none",
    "data-quality",
    "configured_slo_over_complete_measurement",
    "unsupported",
    "no_configured_slo_target_and_complete_measurement",
    0,
    "",
  ],
] as const;
function foundationQuality() {
  const surface = (surface: string) => ({
    surface,
    from,
    to,
    coverage_scope: "observed_events",
    latest_ingested_event_at: { availability: "unknown", value: null },
    latest_occurred_event_at: { availability: "unknown", value: null },
    source_freshness_seconds: missing,
    average_ingestion_lag_seconds: missing,
    heartbeat_producer_available: missing,
    region_coverage_percent: missing,
    consented_event_coverage: unsupported,
    duplicate_events: unsupported,
    rejected_events: unsupported,
  });
  return {
    contract_version: "1.0",
    observed_at: to,
    window: win,
    time_zone: "UTC",
    availability: "partial",
    reason: "catalog_contains_missing_or_partial_producers",
    website: surface("website"),
    studio: surface("studio"),
    metric_catalog: foundationFixtureSpecs.map(
      ([
        id,
        category,
        unit,
        measurement_kind,
        source,
        route,
        coverage_scope,
        availability,
        producer_gap,
        target,
        operator,
      ]) => ({
        id,
        category,
        unit,
        measurement_kind,
        source,
        source_route: "/api/v1/platform-admin/" + route,
        coverage_scope,
        availability,
        producer_gap,
        value: null,
        reason: producer_gap,
        blocked_cards: [id],
        latest_source_event_at: { availability: "unknown", value: null },
        source_freshness_seconds: unsupported,
        ...(operator ? { target, target_operator: operator } : {}),
        ...(id === "configured_provider_rate_per_minute"
          ? {
              inputs: ["lemonslice_over_cap", "llm", "gpu", "livekit"].map((provider) => ({
                provider,
                availability: "unknown",
                value: null,
                unit: "USD/minute",
                provenance: "configured_estimate",
                reason: "cost_input_not_configured",
              })),
            }
          : {}),
      }),
    ),
  };
}

// These mutations use valid enums/metadata belonging to another approved ID.
for (const field of [
  "category",
  "unit",
  "measurement_kind",
  "source",
  "source_route",
  "coverage_scope",
] as const) {
  test(`F1a review binds foundation ${field} to its version-1 metric ID`, () => {
    const fixture = foundationQuality();
    for (const [index, metric] of fixture.metric_catalog.entries()) {
      const other = fixture.metric_catalog.find((candidate) => candidate[field] !== metric[field])!;
      const changed = structuredClone(fixture);
      Object.assign(changed.metric_catalog[index], { [field]: other[field] });
      assert.throws(() => parseDataQuality(changed), /INVALID_RESPONSE/, `${metric.id}: ${field}`);
    }
  });
}

test("F1a review binds reference targets and operators to their metric IDs", () => {
  const fixture = foundationQuality();
  for (const [index, metric] of fixture.metric_catalog.entries()) {
    for (const patch of metric.target === undefined
      ? [{ target: 8, target_operator: "gte" }]
      : [
          { target: metric.target + 1 },
          { target_operator: metric.target_operator === "gte" ? "lte" : "gte" },
          { target: undefined, target_operator: undefined },
        ]) {
      const changed = structuredClone(fixture);
      Object.assign(changed.metric_catalog[index], patch);
      assert.throws(
        () => parseDataQuality(changed),
        /INVALID_RESPONSE/,
        `${metric.id}: reference target`,
      );
    }
  }
});

const dynamicFoundationIDs = [
  "website_geo_coverage",
  "studio_geo_coverage",
  "website_source_freshness",
  "studio_source_freshness",
  "configured_provider_rate_per_minute",
];
test("F1a review rejects invented measurements and erased producer gaps for every absent producer", () => {
  const fixture = foundationQuality();
  for (const [index, metric] of fixture.metric_catalog.entries()) {
    if (dynamicFoundationIDs.includes(metric.id)) continue;
    for (const patch of [
      {
        availability: "available",
        value: 0,
        measurement_kind: "observed",
        producer_gap: "",
        blocked_cards: [],
      },
      { availability: metric.availability === "unknown" ? "unsupported" : "unknown" },
      { producer_gap: "" },
      { blocked_cards: [] },
    ]) {
      const changed = structuredClone(fixture);
      Object.assign(changed.metric_catalog[index], patch);
      assert.throws(
        () => parseDataQuality(changed),
        /INVALID_RESPONSE/,
        `${metric.id}: absent producer`,
      );
    }
  }
});

test("F1a review never turns the successful-session reference target of 8 into observed evidence", () => {
  const fixture = foundationQuality();
  const metric = fixture.metric_catalog.find((item) => item.id === "successful_sessions_count")!;
  Object.assign(metric, {
    availability: "available",
    value: 8,
    measurement_kind: "observed",
    producer_gap: "",
    blocked_cards: [],
  });
  assert.throws(() => parseDataQuality(fixture), /INVALID_RESPONSE/);
});

test("F1a review preserves only backend geography/freshness and configured-estimate transitions", () => {
  for (const id of dynamicFoundationIDs.slice(0, 4)) {
    for (const availability of ["available", "unknown", "unsupported", "unavailable"]) {
      const fixture = foundationQuality();
      const metric = fixture.metric_catalog.find((item) => item.id === id)!;
      Object.assign(metric, {
        availability,
        value: availability === "available" ? 0 : null,
        reason:
          availability === "available"
            ? "recorded_consented_event_aggregate_in_selected_window"
            : "source_unavailable",
        ...(availability === "available" ? { producer_gap: "", blocked_cards: [] } : {}),
      });
      assert.equal(
        parseDataQuality(fixture).metric_catalog.find((item) => item.id === id)!.value,
        metric.value,
      );
      Object.assign(metric, { availability: "partial", value: null });
      assert.throws(() => parseDataQuality(fixture), /INVALID_RESPONSE/);
    }
    const invalidEvidence = foundationQuality();
    Object.assign(
      invalidEvidence.metric_catalog.find((item) => item.id === id)!,
      {
        availability: "unknown",
        value: null,
        reason: "invalid_numeric_source_evidence",
        producer_gap: "valid_numeric_source_evidence_required",
      },
    );
    assert.doesNotThrow(() => parseDataQuality(invalidEvidence));
  }
});

test("F1a review normalizes exact 366-day and 31-day duration boundaries to backend microseconds", () => {
  const wide = {
    from: "2025-10-07T00:00:00.000000000Z",
    to: "2026-10-08T00:00:00.000000999Z",
    bucket: "day" as const,
    limit: 25,
    offset: 0,
    channel: "email" as const,
    cohort: "new_customer" as const,
  };
  for (const serialize of [
    businessQueryString,
    analyticsQueryString,
    feedbackListQueryString,
    surveyContactsQueryString,
  ]) {
    assert.doesNotThrow(() => serialize(wide));
    assert.throws(
      () => serialize({ ...wide, to: "2026-10-08T00:00:00.000001000Z" }),
      /INVALID_QUERY/,
    );
  }
  const operational = { ...wide, from: "2026-09-07T00:00:00.000000000Z" };
  assert.doesNotThrow(() => operationalQueryString(operational));
  assert.throws(
    () => operationalQueryString({ ...operational, to: "2026-10-08T00:00:00.000001000Z" }),
    /INVALID_QUERY/,
  );
});

test("F1a review rejects windows collapsed by microsecond truncation and keeps raw future-minute admission", () => {
  const query = {
    ...win,
    bucket: "day" as const,
    limit: 25,
    offset: 0,
    channel: "email" as const,
    cohort: "new_customer" as const,
  };
  const realNow = Date.now;
  Date.now = () => Date.parse(to);
  try {
    for (const serialize of [
      businessQueryString,
      analyticsQueryString,
      feedbackListQueryString,
      surveyContactsQueryString,
      operationalQueryString,
    ]) {
      assert.throws(
        () =>
          serialize({
            ...query,
            from: "2026-10-01T00:00:00.000000001Z",
            to: "2026-10-01T00:00:00.000000999Z",
          }),
        /INVALID_QUERY/,
      );
      assert.doesNotThrow(() => serialize({ ...query, to: "2026-10-08T00:01:00.000000000Z" }));
      assert.throws(
        () => serialize({ ...query, to: "2026-10-08T00:01:00.000000001Z" }),
        /INVALID_QUERY/,
      );
    }
  } finally {
    Date.now = realNow;
  }
});

test("F1a review ties payment-success denominator to created transactions without equating paid-time counts", () => {
  assert.throws(
    () => parseAdminRevenue({ ...revenue, payment_success_rate: rate(4, 6) }),
    /INVALID_RESPONSE/,
  );
  const distinct = parseAdminRevenue({ ...revenue, payment_success_rate: rate(3, 5) });
  assert.equal(distinct.payment_success_rate.denominator, distinct.transactions);
  assert.equal(distinct.payment_success_rate.numerator, 3);
  assert.equal(distinct.paid_count, 4);
  const empty = parseAdminRevenue({
    ...revenue,
    transactions: 0,
    payment_success_rate: rate(0, 0),
  });
  assert.equal(empty.payment_success_rate.value, null);
  assert.equal(empty.paid_count, 4);
});

test("F1a M1 rejects catalog drift, duplicates, missing extension and invalid foundation values", () => {
  const fixture = foundationQuality();
  const parsed = parseDataQuality(fixture);
  assert.deepEqual(
    parsed.metric_catalog.map((metric) => metric.id).sort(),
    [...approvedFoundationIDs].sort(),
  );
  assert.equal(new Set(parsed.metric_catalog.map((metric) => metric.id)).size, 44);
  const live = parsed.metric_catalog.find((metric) => metric.id === "live_retention_week4")!;
  assert.equal(live.availability, "unsupported");
  assert.equal(live.value, null);
  assert.equal(
    live.producer_gap,
    "no_complete_week_four_live_cohort_followup_not_product_user_retention",
  );
  assert.equal(
    parsed.metric_catalog.find((metric) => metric.id === "successful_sessions_count")?.value,
    null,
  );
  assert.throws(() => parseDataQuality({ website: fixture.website, studio: fixture.studio }));
  const badCatalog = (mutate: (metrics: typeof fixture.metric_catalog) => void) => {
    const changed = structuredClone(fixture);
    mutate(changed.metric_catalog);
    return changed;
  };
  assert.throws(() =>
    parseDataQuality(
      badCatalog((metrics) => {
        metrics[1] = metrics[0];
      }),
    ),
  );
  assert.throws(() =>
    parseDataQuality({ ...fixture, metric_catalog: fixture.metric_catalog.slice(1) }),
  );
  for (const patch of [
    { id: "unexpected_metric" },
    { availability: "available", value: null },
    { availability: "partial", value: 0 },
    { availability: "available", value: Infinity },
    { availability: "available", value: -1 },
    { availability: "unsupported", value: 0 },
    { reason: 12 },
    { unit: 12 },
    { source_route: "/api/v1/customer" },
    { measurement_kind: "inferred" },
    { target: NaN },
    { target: 8, target_operator: "eq" },
    { blocked_cards: Array(10001).fill("blocked") },
    { latest_source_event_at: { availability: "available", value: "2026-02-30T00:00:00Z" } },
    { source_freshness_seconds: { availability: "partial", value: null } },
  ])
    assert.throws(
      () =>
        parseDataQuality(
          badCatalog((metrics) => {
            Object.assign(metrics[0], patch);
          }),
        ),
      JSON.stringify(patch),
    );
  assert.throws(() =>
    parseDataQuality(
      badCatalog((metrics) => {
        Object.assign(metrics[24], {
          producer_gap: "studio_retention_d7",
          availability: "available",
          value: 0,
        });
      }),
    ),
  );
  for (const patch of [
    { contract_version: "2.0" },
    { observed_at: "yesterday" },
    { time_zone: "local" },
    { availability: "available" },
    { reason: 0 },
  ])
    assert.throws(() => parseDataQuality({ ...fixture, ...patch }));
});

test("F1a M1 accepts measured foundation zero, provenance and configured estimate without measuring targets", () => {
  const fixture = foundationQuality();
  Object.assign(fixture.metric_catalog[15], {
    availability: "available",
    value: 0,
    category: "geography",
    unit: "percent",
    measurement_kind: "derived",
    producer_gap: "",
    blocked_cards: [],
    reason: "recorded_consented_event_aggregate_in_selected_window",
  });
  const parsed = parseDataQuality(fixture);
  assert.equal(parsed.metric_catalog[15].value, 0);
  assert.equal(parsed.metric_catalog[18].target, 8);
  assert.equal(parsed.metric_catalog[18].value, null);
  assert.equal(parsed.metric_catalog[0].source_route, "/api/v1/platform-admin/analytics/web");
  assert.equal(parsed.metric_catalog[17].availability, "partial");
  const configured = fixture.metric_catalog[28];
  Object.assign(configured, {
    availability: "available",
    value: 0,
    producer_gap: "",
    blocked_cards: [],
    reason: "configured_estimate_assumes_all_four_provider_rates_per_minute_not_actual_spend",
  });
  configured.inputs = configured.inputs!.map((input) => ({
    ...input,
    availability: "available",
    value: 0,
    reason: "operator_configured_estimate_not_observed_spend",
  }));
  assert.equal(
    parseDataQuality(fixture).metric_catalog[28].measurement_kind,
    "configured_estimate",
  );
  assert.equal(parseDataQuality(fixture).metric_catalog[28].value, 0);
});

test("F1a M3 validates overview metadata and ordered bounded funnel including unavailable and zero-denominator evidence", () => {
  assert.equal(parseAdminOverview(overview).signup_payment_funnel.overall_conversion.value, 25);
  for (const patch of [
    { observed_at: "bad" },
    { time_zone: "UTC" },
    { account_state_semantics: null },
    { signup_payment_funnel: undefined },
  ])
    assert.throws(() => parseAdminOverview({ ...overview, ...patch }));
  for (const patch of [
    { overall_conversion: { ...rate(1, 4), value: null } },
    { overall_conversion: { ...rate(1, 4), numerator: 5 } },
    { availability: "partial" },
    { conversion_window_seconds: 0 },
    { steps: Array(3).fill(funnel.steps[0]) },
    { series: Array(368).fill(funnel.series[0]) },
    { observed_at: "2026-02-30T00:00:00Z" },
    { largest_drop_off: { ...funnel.largest_drop_off, count: -1 } },
    { window: { ...win, from: "2026-10-02T00:00:00Z" } },
  ])
    assert.throws(() =>
      parseAdminOverview({ ...overview, signup_payment_funnel: { ...funnel, ...patch } }),
    );
  const empty = {
    ...funnel,
    steps: [
      { id: "signup", count: 0, conversion_rate: rate(0, 0) },
      { id: "first_paid", count: 0, conversion_rate: rate(0, 0) },
    ],
    overall_conversion: rate(0, 0),
    drop_off_count: available(0),
    drop_off_rate: rate(0, 0),
    largest_drop_off: null,
    p50_time_to_convert_seconds: missing,
    series: [],
  };
  assert.equal(
    parseAdminOverview({ ...overview, signup_payment_funnel: empty }).signup_payment_funnel
      .overall_conversion.value,
    null,
  );
  const unavailable = {
    ...funnel,
    availability: "unsupported",
    steps: [],
    overall_conversion: missingRate,
    drop_off_count: unsupported,
    drop_off_rate: missingRate,
    largest_drop_off: null,
    maturing_signups: unsupported,
    p50_time_to_convert_seconds: unsupported,
    series: [],
  };
  assert.equal(
    parseAdminOverview({ ...overview, signup_payment_funnel: unavailable }).signup_payment_funnel
      .availability,
    "unsupported",
  );
});

test("F1a M3 revenue validates current fields and signed comparison without fabricating MRR ARR or refunds", () => {
  assert.equal(parseAdminRevenue(revenue).previous_period.delta_vnd.value, -400000);
  assert.equal(parseAdminRevenue(revenue).previous_period.delta_percent.value, -50);
  for (const patch of [
    { bucket: "hour" },
    { observed_at: "bad" },
    { time_zone: "UTC" },
    { transaction_status_semantics: false },
    { first_time_payers: { availability: "available", value: null } },
    { payment_success_rate: { ...rate(1, 4), denominator: -1 } },
    { mrr: available(0) },
    { arr: available(0) },
    { previous_period: { ...revenue.previous_period, delta_vnd: available(Infinity) } },
    { previous_period: { ...revenue.previous_period, window: win } },
    { paid_revenue_vnd: available(-1) },
  ])
    assert.throws(() => parseAdminRevenue({ ...revenue, ...patch }));
  const noPrevious = {
    ...revenue.previous_period,
    paid_revenue_vnd: available(0),
    delta_vnd: available(400000),
    delta_percent: { ...missing, reason: "nonzero_previous_revenue_required" },
  };
  assert.equal(
    parseAdminRevenue({ ...revenue, previous_period: noPrevious }).previous_period.delta_percent
      .value,
    null,
  );
});

// Provenance: tests/fixtures/platform-admin-revenue.golden.json is a byte copy of
// Livento-API docs/testdata/platform-admin-revenue.golden.json (API worktree admin-json-20261125,
// commit fe1c4d3, sha256 dab702c6579b7661035ae2779d0fd53c9495d04dde17630036523e4c5318177f),
// emitted by the API PostgreSQL contract test. Synthetic 1995 dates and fixture UUIDs; no real PII.
// `refunds` is the full-refund total of the paid-order cohort whose clawback completed (a recorded
// completed-record value), not independently settled money or refund-period cash.
const revenueGolden = () =>
  JSON.parse(
    readFileSync(`${process.cwd()}/tests/fixtures/platform-admin-revenue.golden.json`, "utf8"),
  ) as Record<string, unknown>;

test("real API revenue golden parses unchanged, including measured zero refunds", () => {
  const raw = revenueGolden();
  const parsed = parseAdminRevenue(raw);
  assert.deepEqual(parsed, raw);
  assert.deepEqual(parsed.refunds, {
    availability: "available",
    reason: "recorded_source_value",
    value: 0,
  });
  assert.equal(parsed.mrr.availability, "unknown");
  assert.equal(parsed.arr.availability, "unknown");
});

test("revenue refunds accept measured nonnegative integer VND and unknown or unsupported legacy values only", () => {
  const raw = revenueGolden();
  const reason = "recorded_source_value";
  for (const value of [0, 1, 150000])
    assert.equal(
      parseAdminRevenue({ ...raw, refunds: { availability: "available", reason, value } }).refunds
        .value,
      value,
    );
  for (const refunds of [
    { availability: "unknown", reason: "refund producer unavailable", value: null },
    { availability: "unsupported", reason: "refund producer unavailable", value: null },
  ])
    assert.equal(parseAdminRevenue({ ...raw, refunds }).refunds.value, null);
  for (const refunds of [
    { availability: "available", reason, value: -1 },
    { availability: "available", reason, value: 1.5 },
    { availability: "available", reason, value: Infinity },
    { availability: "available", reason, value: NaN },
    { availability: "available", reason, value: "0" },
    { availability: "available", reason, value: null },
    { availability: "available", reason, value: Number.MAX_SAFE_INTEGER + 1 },
    { availability: "unknown", reason, value: 0 },
    { availability: "available", value: 0 },
    { availability: "unavailable", reason, value: null },
    null,
  ])
    assert.throws(() => parseAdminRevenue({ ...raw, refunds }), /INVALID_RESPONSE/);
  assert.throws(() => {
    const { refunds: _omitted, ...withoutRefunds } = raw;
    parseAdminRevenue(withoutRefunds);
  }, /INVALID_RESPONSE/);
  // MRR/ARR stay strict: available values are still rejected.
  for (const key of ["mrr", "arr"])
    assert.throws(() => parseAdminRevenue({ ...raw, [key]: available(0) }), /INVALID_RESPONSE/);
});

const user = {
  id: "71000000-0000-4000-8000-000000000001",
  name: "Fixture",
  email_masked: "f***@e***.test",
  active: true,
  signup_at: from,
  phone_masked: null,
  phone_verified_at: null,
  email_consent: "unknown",
  phone_consent: "unknown",
  consent_updated_at: null,
  last_paid_at: null,
  workspaces: [],
  workspaces_has_more: false,
  subscriptions_has_more: false,
  last_activity: {
    availability: "available",
    value: null,
    reason: "no_product_activity_in_window",
  },
  auth_provider: { availability: "unsupported", reason: "no_safe_producer" },
};
const userPage = { items: [user], total: 1, limit: 25, offset: 0 };
test("F1a M4 explicit measured absence is allowed only for user last activity", () => {
  assert.equal(parseAdminUsers(userPage).items[0].last_activity.value, null);
  assert.throws(() =>
    parseAdminUsers({
      ...userPage,
      items: [{ ...user, last_activity: { ...user.last_activity, reason: "arbitrary" } }],
    }),
  );
  assert.throws(() =>
    parseAdminRevenue({ ...revenue, paid_revenue_vnd: { ...user.last_activity } }),
  );
  const fixture = foundationQuality();
  fixture.website.latest_ingested_event_at = user.last_activity;
  assert.throws(() => parseDataQuality(fixture));
});

test("F1a M4 year queries preserve bounds and revenue rejects returned bucket mismatch", async () => {
  const q = { from, to, bucket: "year" as const, limit: 25, offset: 0 };
  assert.equal(
    businessQueryString(q),
    new URLSearchParams({ from, to, bucket: "year", limit: "25", offset: "0" }).toString(),
  );
  assert.equal(
    parseAdminOverview({
      ...overview,
      bucket: "year",
      signup_payment_funnel: { ...funnel, bucket: "year" },
    }).bucket,
    "year",
  );
  globalThis.fetch = async () => Response.json(revenue);
  await assert.rejects(
    () => adminClient.readAdminRevenue(jwt(), q, new AbortController().signal),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
});

test("F1a query edges fail closed on malformed bounded filters and admit exactly the future minute", () => {
  const business = { ...win, bucket: "year" as const, limit: 100, offset: 10000 };
  const feedback = { ...win, limit: 100, offset: 10000 };
  const survey = { ...feedback, channel: "phone" as const, cohort: "paying_customer" as const };
  for (const patch of [{ category: "raw_comments" }, { follow_up: "true" }])
    assert.throws(() => feedbackListQueryString({ ...feedback, ...patch } as never));
  for (const patch of [{ channel: "both" }, { cohort: "all" }, { channel: undefined }])
    assert.throws(() => surveyContactsQueryString({ ...survey, ...patch } as never));
  for (const serialize of [
    businessQueryString,
    analyticsQueryString,
    feedbackListQueryString,
    surveyContactsQueryString,
  ]) {
    const q = { ...business, ...survey };
    for (const patch of [
      { from: "2026-02-30T00:00:00Z" },
      { to: "2026-10-08" },
      { limit: 101 },
      { offset: 10001 },
    ]) {
      if (serialize === analyticsQueryString && ("limit" in patch || "offset" in patch)) continue;
      assert.throws(() => serialize({ ...q, ...patch } as never));
    }
    assert.throws(() => serialize({ ...q, from: "2025-10-06T00:00:00Z" } as never));
  }
  const realNow = Date.now;
  Date.now = () => Date.parse(to);
  try {
    const future = { ...business, ...survey, to: "2026-10-08T00:01:00.000Z" };
    for (const serialize of [
      businessQueryString,
      analyticsQueryString,
      feedbackListQueryString,
      surveyContactsQueryString,
    ]) {
      assert.ok(serialize(future));
      assert.throws(() => serialize({ ...future, to: "2026-10-08T00:01:00.001Z" }));
    }
  } finally {
    Date.now = realNow;
  }
});

test("F1a foundation rejects malformed source surfaces, optional targets and estimate inputs", () => {
  const fixture = foundationQuality();
  for (const patch of [
    { coverage_scope: "all_users" },
    { region_coverage_percent: available(101) },
    { heartbeat_producer_available: available(2) },
  ])
    assert.throws(() =>
      parseDataQuality({ ...fixture, website: { ...fixture.website, ...patch } }),
    );
  const config = fixture.metric_catalog[28];
  for (const patch of [
    { inputs: Array(5).fill(config.inputs![0]) },
    { inputs: Array(4).fill(config.inputs![0]) },
    { inputs: [{ ...config.inputs![0], value: Infinity }, ...config.inputs!.slice(1)] },
  ]) {
    const changed = structuredClone(fixture);
    Object.assign(changed.metric_catalog[28], patch);
    assert.throws(() => parseDataQuality(changed));
  }
  for (const timestamp of [
    "2026-10-08",
    "2026-10-08T25:00:00Z",
    "2026-10-08T00:00:00",
    "2026-10-08T00:00:00.1234567890Z",
  ])
    assert.throws(() => parseDataQuality({ ...fixture, observed_at: timestamp }));
});

test("F1a revenue comparison accepts exact backend microsecond duration", () => {
  const fromMicro = "2026-10-01T00:00:00.000900Z";
  const toMicro = "2026-10-08T00:00:00.000100Z";
  const previous = { from: "2026-09-24T00:00:00.001700Z", to: fromMicro };
  assert.equal(
    parseAdminRevenue({
      ...revenue,
      window: { from: fromMicro, to: toMicro },
      previous_period: { ...revenue.previous_period, window: previous },
    }).previous_period.window.from,
    previous.from,
  );
});

test("F1a enum fields reject array coercion in foundation and business measurements", () => {
  const fixture = foundationQuality();
  for (const patch of [
    { category: ["website"] },
    { unit: ["count"] },
    { measurement_kind: ["observed"] },
    { availability: ["unknown"] },
  ]) {
    const changed = structuredClone(fixture);
    Object.assign(changed.metric_catalog[0], patch);
    assert.throws(() => parseDataQuality(changed));
  }
  assert.throws(() =>
    parseDataQuality({ ...fixture, reason: ["catalog_contains_missing_or_partial_producers"] }),
  );
  assert.throws(() =>
    parseDataQuality({
      ...fixture,
      website: {
        ...fixture.website,
        source_freshness_seconds: { ...missing, availability: ["unknown"] },
      },
    }),
  );
  assert.throws(() =>
    parseDataQuality({
      ...fixture,
      website: {
        ...fixture.website,
        latest_ingested_event_at: { availability: ["unknown"], value: null },
      },
    }),
  );
  assert.throws(() =>
    parseAdminRevenue({ ...revenue, mrr: { ...missing, availability: ["unknown"] } }),
  );
  assert.throws(() => parseAdminRevenue({ ...revenue, bucket: ["day"] }));
  assert.throws(() =>
    parseAdminOverview({
      ...overview,
      bucket: ["day"],
      signup_payment_funnel: { ...funnel, bucket: ["day"] },
    }),
  );
});

test("F1a microsecond scopes reject mismatches and preserve positive submillisecond windows", async () => {
  const tiny = { from: "2026-10-01T00:00:00.000100Z", to: "2026-10-01T00:00:00.000900Z" };
  const tinyOverview = {
    ...overview,
    window: tiny,
    signup_payment_funnel: { ...funnel, window: tiny },
  };
  assert.equal(parseAdminOverview(tinyOverview).window.to, tiny.to);
  globalThis.fetch = async () =>
    Response.json({
      ...overview,
      window: { ...win, from: "2026-10-01T00:00:00.000100Z" },
      signup_payment_funnel: { ...funnel, window: { ...win, from: "2026-10-01T00:00:00.000100Z" } },
    });
  await assert.rejects(
    () =>
      readAdminOverview(
        jwt(),
        { ...win, bucket: "day", limit: 25, offset: 0 },
        new AbortController().signal,
      ),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  const fixture = foundationQuality();
  assert.throws(() =>
    parseDataQuality({
      ...fixture,
      website: { ...fixture.website, from: "2026-10-01T00:00:00.000100Z" },
    }),
  );
});

test("F1a readers compare nanosecond query scopes after backend microsecond truncation", async () => {
  const q = {
    from: "2026-10-01T00:00:00.000100999Z",
    to: "2026-10-08T00:00:00.000900999Z",
    bucket: "day",
    limit: 25,
    offset: 0,
  };
  const normalized = { from: "2026-10-01T00:00:00.000100Z", to: "2026-10-08T00:00:00.000900Z" };
  globalThis.fetch = async (url) => {
    assert.ok(String(url).includes(encodeURIComponent(q.from)));
    assert.ok(String(url).includes(encodeURIComponent(q.to)));
    return Response.json({
      ...overview,
      window: normalized,
      signup_payment_funnel: { ...funnel, window: normalized },
    });
  };
  assert.deepEqual(
    (await readAdminOverview(jwt(), q as never, new AbortController().signal)).window,
    normalized,
  );
});

test("F1a configured provider estimate requires four complete matching inputs", () => {
  const fixture = foundationQuality();
  const ready = {
    availability: "available",
    value: 5,
    producer_gap: "",
    blocked_cards: [],
    reason: "configured_estimate_assumes_all_four_provider_rates_per_minute_not_actual_spend",
  };
  const incomplete = structuredClone(fixture);
  Object.assign(incomplete.metric_catalog[28], ready);
  assert.throws(() => parseDataQuality(incomplete));
  delete incomplete.metric_catalog[28].inputs;
  assert.throws(() => parseDataQuality(incomplete));
  const mismatch = structuredClone(fixture);
  Object.assign(mismatch.metric_catalog[28], ready);
  mismatch.metric_catalog[28].inputs = mismatch.metric_catalog[28].inputs!.map((input) => ({
    ...input,
    availability: "available",
    value: 1,
    reason: "operator_configured_estimate_not_observed_spend",
  }));
  assert.throws(() => parseDataQuality(mismatch));
  Object.assign(mismatch.metric_catalog[28], { value: 4 });
  assert.equal(parseDataQuality(mismatch).metric_catalog[28].value, 4);
  Object.assign(mismatch.metric_catalog[28], { measurement_kind: "observed" });
  assert.throws(() => parseDataQuality(mismatch));
});

test("F1a funnel rejects conflicting cohort counts, out-of-window median and distinct observation clocks", () => {
  for (const patch of [
    { p50_time_to_convert_seconds: available(2592000) },
    { steps: [funnel.steps[0], { ...funnel.steps[1], count: 5 }] },
    { overall_conversion: rate(2, 4) },
    { drop_off_count: available(2) },
    { drop_off_rate: rate(2, 4) },
    { series: [{ ...funnel.series[0], conversion_rate: rate(2, 4) }] },
    { largest_drop_off: null },
    { maturing_signups: missing },
    { observed_at: "2026-10-08T00:00:00.000100Z" },
  ])
    assert.throws(() =>
      parseAdminOverview({ ...overview, signup_payment_funnel: { ...funnel, ...patch } }),
    );
});

test("F1a M2 bounded read clients preserve admin transport, page scope and survey minimization", async () => {
  const clients = adminClient as Record<string, Function>;
  for (const name of ["readAdminUsers", "readFeedbackPage", "readSurveyContacts"])
    assert.equal(typeof clients[name], "function", name);
  const token = jwt();
  const signal = new AbortController().signal;
  const survey = {
    availability: "available",
    window: win,
    channel: "email",
    cohort: "new_customer",
    items: [],
    limit: 25,
    offset: 0,
    evaluated_candidates: 0,
    has_more_candidates: false,
  };
  const feedback = {
    availability: "available",
    items: [],
    total: 0,
    limit: 25,
    offset: 0,
    has_more: false,
  };
  const q = {
    ...win,
    bucket: "day",
    limit: 25,
    offset: 0,
    search: "fixture +",
    state: "active",
    plan: "pro",
  };
  const feedbackQ = {
    ...win,
    limit: 25,
    offset: 0,
    category: "billing" as const,
    rating: 1,
    follow_up: true,
  };
  const surveyQ = {
    ...win,
    limit: 25,
    offset: 0,
    channel: "email" as const,
    cohort: "new_customer" as const,
  };
  const seen: string[] = [];
  globalThis.fetch = async (url, init) => {
    seen.push(String(url));
    assert.equal(init?.method, "GET");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.signal, signal);
    assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${token}`);
    if (String(url).includes("/users?")) return Response.json(userPage);
    if (String(url).includes("/feedback?")) return Response.json(feedback);
    return Response.json(survey);
  };
  await clients.readAdminUsers(token, q, signal);
  await clients.readFeedbackPage(token, feedbackQ, signal);
  await clients.readSurveyContacts(
    token,
    {
      ...surveyQ,
      search: "must-not-serialize",
      email: "must-not-serialize",
      phone: "+84901234567",
    },
    signal,
  );
  assert.deepEqual(seen, [
    `/api/v1/platform-admin/users?${new URLSearchParams({ ...win, bucket: "day", limit: "25", offset: "0", search: "fixture +", state: "active", plan: "pro" })}`,
    `/api/v1/platform-admin/feedback?${feedbackListQueryString(feedbackQ)}`,
    `/api/v1/platform-admin/survey-contacts?${surveyContactsQueryString(surveyQ)}`,
  ]);
  globalThis.fetch = async () => Response.json({ ...survey, channel: "phone" });
  await assert.rejects(
    () => clients.readSurveyContacts(token, surveyQ, signal),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  globalThis.fetch = async () => Response.json({ ...userPage, offset: 25 });
  await assert.rejects(() => clients.readAdminUsers(token, q, signal), /MISMATCHED_RESPONSE_SCOPE/);
  const filteredQuery = { ...feedbackQ, status: "closed" as const };
  assert.equal(new URLSearchParams(feedbackListQueryString(filteredQuery)).get("status"), "closed");
  globalThis.fetch = async () => Response.json(feedback);
  await assert.rejects(
    () => clients.readFeedbackPage(token, filteredQuery, signal),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  globalThis.fetch = async () => Response.json({ ...feedback, applied_status: "reviewed" });
  await assert.rejects(
    () => clients.readFeedbackPage(token, filteredQuery, signal),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  globalThis.fetch = async () => Response.json({ ...feedback, applied_status: "closed" });
  assert.equal(
    (await clients.readFeedbackPage(token, filteredQuery, signal)).applied_status,
    "closed",
  );
  globalThis.fetch = async () => Response.json({ ...feedback, limit: 100 });
  await assert.rejects(
    () => clients.readFeedbackPage(token, feedbackQ, signal),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  globalThis.fetch = async () => new Response("private backend detail", { status: 503 });
  await assert.rejects(
    () => clients.readAdminUsers(token, q, signal),
    (error: Error) =>
      error instanceof adminClient.PlatformReadError && error.message === "PLATFORM_READ_FAILED",
  );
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
        email_masked: "c***@e***.com",
        phone_masked: null,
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
  assert.equal(parseSurveyContacts(emailPage).items[0].email_masked, "c***@e***.com");
  assert.throws(() =>
    parseSurveyContacts({
      ...emailPage,
      items: [{ ...emailPage.items[0], phone_masked: "+84***67" }],
    }),
  );
  const phonePage = {
    ...emailPage,
    channel: "phone",
    items: [{ ...emailPage.items[0], email_masked: null, phone_masked: "+84***67" }],
  };
  assert.equal(parseSurveyContacts(phonePage).items[0].phone_masked, "+84***67");
  assert.throws(() =>
    parseSurveyContacts({
      ...phonePage,
      items: [{ ...phonePage.items[0], email_masked: "l***@e***.com" }],
    }),
  );
});

test("V2 readers use only dedicated admin bearer transport, exact routes, omit cookies and propagate abort", async () => {
  const token = jwt();
  const controller = new AbortController();
  const seen: string[] = [];
  globalThis.fetch = async (url, init) => {
    seen.push(String(url));
    assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${token}`);
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.signal, controller.signal);
    if (String(url).includes("/overview?")) return Response.json(overview);
    if (String(url).includes("/analytics/web?")) return Response.json(webAnalytics);
    if (String(url).includes("/feedback/summary?")) return Response.json(feedbackSummary);
    return new Response(null, { status: 404 });
  };
  const q = { from, to, bucket: "day" as const, limit: 25, offset: 0 };
  await readAdminOverview(token, q, controller.signal);
  await readWebAnalytics(token, q, controller.signal);
  await readFeedbackSummary(token, q, controller.signal);
  assert.ok(seen.some((url) => url.includes("/platform-admin/overview?")));
  assert.ok(seen.some((url) => url.includes("/platform-admin/analytics/web?")));
  assert.ok(seen.some((url) => url.includes("/platform-admin/feedback/summary?")));
});

test("foundation visual fixture matches all 44 backend-approved 5542f2a semantics", async () => {
  const { readFileSync } = await import("node:fs");
  const fixture = JSON.parse(
    readFileSync(
      new URL("../tools/fixtures/platform-admin-foundation.json", import.meta.url),
      "utf8",
    ),
  );
  const approved = JSON.parse(
    readFileSync(
      new URL("./fixtures/platform-admin-foundation-5542f2a.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(fixture.length, 44);
  assert.deepEqual(foundationFixtureSpecs, approved);
  assert.deepEqual(fixture, approved);
});

// Contact fields match platform-admin-service at accepted backend HEAD 5542f2a.
// Raw literals are deliberate privacy rejection sentinels, never positive fixtures.
const rawContactSentinels = { email: "private@example.test", phone: "+84901234567" };
const maskedCustomer = (() => {
  return { ...user, email_masked: "a***@g***.com", phone_masked: "+84***67" };
})();
const maskedFeedback = {
  id: maskedCustomer.id,
  submitted_at: from,
  category: "product",
  rating: 4,
  message: "Useful feedback",
  allow_follow_up: true,
  status: "new",
  source: "studio",
  customer_id: maskedCustomer.id,
  customer_name: null,
  email_masked: "f***@e***.test",
  phone_masked: "+84***67",
  workspace_id: maskedCustomer.id,
  workspace_name: null,
  plan_summary: [],
};
const maskedSurveyContact = {
  user_id: maskedCustomer.id,
  name: null,
  email_masked: "a***@g***.com",
  phone_masked: null,
  signup_at: from,
  consent_updated_at: null,
  current_subscriptions: [],
  last_paid_at: null,
};
const contactPageCases = [
  {
    name: "users",
    parse: parseAdminUsers,
    item: maskedCustomer,
    page: { total: 1, limit: 25, offset: 0 },
  },
  {
    name: "feedback",
    parse: parseFeedbackPage,
    item: maskedFeedback,
    page: { availability: "available", total: 1, limit: 25, offset: 0, has_more: false },
  },
  ...(["email", "phone"] as const).map((channel) => ({
    name: `survey ${channel}`,
    parse: parseSurveyContacts,
    item: {
      ...maskedSurveyContact,
      email_masked: channel === "email" ? "a***@g***.com" : null,
      phone_masked: channel === "phone" ? "+84***67" : null,
    },
    page: {
      availability: "available",
      window: win,
      channel,
      cohort: "new_customer",
      limit: 25,
      offset: 0,
      evaluated_candidates: 1,
      has_more_candidates: false,
    },
  })),
];
for (const { name, parse, item, page } of contactPageCases) {
  test(`masked contract: ${name} accepts backend-valid required nullable masked fields`, () => {
    assert.deepEqual(parse({ ...page, items: [item] }).items[0], item);
    const minimal = {
      ...item,
      email_masked: item.email_masked === null ? null : "***",
      phone_masked: item.phone_masked === null ? null : "***",
    };
    assert.deepEqual(parse({ ...page, items: [minimal] }).items[0], minimal);
    if (name === "users" || name === "feedback") {
      assert.doesNotThrow(() =>
        parse({ ...page, items: [{ ...item, email_masked: null, phone_masked: null }] }),
      );
    }
  });
  test(`masked contract: ${name} rejects stale raw-only and explicit raw contact keys`, () => {
    const { email_masked, phone_masked, ...rest } = item;
    const rawOnly = {
      ...rest,
      email: name === "survey phone" ? null : rawContactSentinels.email,
      phone: name === "survey email" ? null : rawContactSentinels.phone,
    };
    assert.throws(() => parse({ ...page, items: [rawOnly] }), /INVALID_RESPONSE/);
    for (const key of ["email", "phone"] as const) {
      for (const value of [rawContactSentinels[key], null, undefined]) {
        assert.throws(
          () => parse({ ...page, items: [{ ...item, [key]: value }] }),
          /INVALID_RESPONSE/,
        );
      }
    }
  });
  test(`masked contract: ${name} requires both fields and bounds masked text`, () => {
    for (const key of ["email_masked", "phone_masked"] as const) {
      const missing = { ...item };
      delete missing[key];
      assert.throws(() => parse({ ...page, items: [missing] }), /INVALID_RESPONSE/);
      for (const value of [undefined, 1, {}, "", "x".repeat(321)]) {
        assert.throws(
          () => parse({ ...page, items: [{ ...item, [key]: value }] }),
          /INVALID_RESPONSE/,
        );
      }
      const maxLength = key === "email_masked" ? 320 : 32;
      assert.throws(
        () => parse({ ...page, items: [{ ...item, [key]: "*".repeat(maxLength + 1) }] }),
        /INVALID_RESPONSE/,
      );
      if (item[key] !== null) {
        const validMaskedForm = key === "email_masked" ? "a***@e***.test" : "+84***67";
        assert.doesNotThrow(() => parse({ ...page, items: [{ ...item, [key]: validMaskedForm }] }));
      }
    }
  });
  test(`masked contract: ${name} rejects readable contacts in masked fields`, () => {
    for (const key of ["email_masked", "phone_masked"] as const) {
      if (item[key] === null) continue;
      const readableContact =
        key === "email_masked" ? rawContactSentinels.email : rawContactSentinels.phone;
      assert.throws(
        () => parse({ ...page, items: [{ ...item, [key]: readableContact }] }),
        /INVALID_RESPONSE/,
      );
    }
  });
}
for (const channel of ["email", "phone"] as const) {
  test(`masked contract: survey ${channel} rejects opposite-channel disclosure and missing selected contact`, () => {
    const entry = contactPageCases.find((entry) => entry.name === `survey ${channel}`)!;
    const opposite = channel === "email" ? "phone_masked" : "email_masked";
    assert.throws(
      () => parseSurveyContacts({ ...entry.page, items: [{ ...entry.item, [opposite]: "***" }] }),
      /INVALID_RESPONSE/,
    );
    assert.throws(
      () =>
        parseSurveyContacts({
          ...entry.page,
          items: [{ ...entry.item, [`${channel}_masked`]: null }],
        }),
      /INVALID_RESPONSE/,
    );
  });
}

test("overview live_sessions_now is optional (old API) and validated when present", async () => {
  const { livestreamNowFromOverview } =
    await import("../src/features/platform-admin/views/overviewModel.ts");
  const ready = (data: unknown) => ({ key: "k", kind: "ready" as const, data: data as never });
  assert.equal(parseAdminOverview(overview).live_sessions_now, undefined);
  assert.deepEqual(livestreamNowFromOverview(ready(parseAdminOverview(overview))), {
    availability: "unknown",
    value: null,
    reason: "not_available",
  });
  const withLive = parseAdminOverview({
    ...overview,
    live_sessions_now: { availability: "available", reason: "r", value: 2 },
  });
  assert.equal(livestreamNowFromOverview(ready(withLive)).value, 2);
  assert.throws(() =>
    parseAdminOverview({
      ...overview,
      live_sessions_now: { availability: "available", value: -1 },
    }),
  );
  assert.equal(livestreamNowFromOverview({ key: "k", kind: "loading" }).availability, "loading");
});
