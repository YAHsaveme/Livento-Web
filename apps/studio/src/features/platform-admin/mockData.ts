// Synthetic UI samples only; no transport, credentials, PII or contract parsing.
import type * as C from "./contracts.ts";
import type { Communications } from "./operationsContracts.ts";
import type { AdminRangeQuery as Q, AdminPagedQuery as P, RevenueOrdersQuery } from "./query.ts";
import type * as SC from "./sessionCostContracts.ts";
import type * as TC from "./tenantCostContracts.ts";
import type { TenantWallets } from "./walletContracts.ts";
import type { RevenuePlans } from "./revenuePlansContracts.ts";
const m = (value: number): C.MeasuredValue => ({ availability: "available", value });
const business = (value: number): C.BusinessMeasuredValue => ({
  availability: "available",
  value,
  reason: "synthetic_preview",
});
const unsupported = (): C.BusinessMeasuredValue => ({
  availability: "unsupported",
  value: null,
  reason: "synthetic_preview_no_supported_producer",
});
const rate = (numerator: number, denominator: number): C.BusinessRateValue => ({
  availability: denominator ? "available" : "unknown",
  value: denominator ? (100 * numerator) / denominator : null,
  numerator,
  denominator,
  reason: "synthetic_preview",
});
const now = () => new Date().toISOString();
const win = (q: { from: string; to: string }) => ({ from: q.from, to: q.to });
// Preserve totals while distributing synthetic activity across chart buckets.
const counts = (total: number) => {
  let weight = 0;
  return [6, 8, 7, 10, 9, 12, 8, 11, 7, 9, 6, 7].map((part) => {
    const previous = Math.floor((total * weight) / 100);
    weight += part;
    return Math.floor((total * weight) / 100) - previous;
  });
};
const points = (q: Q) =>
  Array.from({ length: 12 }, (_, i) => ({
    at: new Date(
      Date.parse(q.from) + ((Date.parse(q.to) - Date.parse(q.from)) * i) / 12,
    ).toISOString(),
    n: 120 + i * 23 + [12, 45, 8, 32][i % 4],
  }));
export async function readAdminOverview(_t: string, q: P): Promise<C.AdminOverviewV2> {
  const observed_at = now();
  // Short sample windows have no signups with complete thirty-day followup.
  const eligible = Math.max(
    0,
    684 - Math.ceil(684 * Math.min(1, 2592000000 / (Date.parse(q.to) - Date.parse(q.from)))),
  );
  const converted = Math.floor(eligible / 4);
  const dropped = eligible - converted;
  return {
    observed_at,
    time_zone: "Asia/Ho_Chi_Minh",
    account_state_semantics:
      "current_account_flags_not_product_activity_or_historical_account_state",
    signup_payment_funnel: {
      id: "signup_to_first_paid_30d",
      availability: "available",
      reason: "synthetic_preview",
      window: win(q),
      observed_at,
      bucket: q.bucket,
      time_zone: "Asia/Ho_Chi_Minh",
      identity: "canonical_user_id_not_website_session_or_workspace",
      conversion_window_seconds: 2592000,
      followup_policy:
        "only_signups_with_complete_30_day_followup_before_window_end_in_denominator",
      steps: [
        { id: "signup", count: eligible, conversion_rate: rate(eligible, eligible) },
        { id: "first_paid", count: converted, conversion_rate: rate(converted, eligible) },
      ],
      overall_conversion: rate(converted, eligible),
      drop_off_count: business(dropped),
      drop_off_rate: rate(dropped, eligible),
      largest_drop_off: dropped
        ? {
            from_step: "signup",
            to_step: "first_paid",
            count: dropped,
            rate: rate(dropped, eligible),
          }
        : null,
      maturing_signups: business(684 - eligible),
      p50_time_to_convert_seconds: converted
        ? business(86400)
        : { availability: "unknown", value: null, reason: "synthetic_preview_no_conversions" },
      series: [],
    },
    window: win(q),
    bucket: q.bucket,
    registered_users: 12840,
    new_users: 684,
    total_workspaces: 4820,
    new_workspaces: 218,
    active_users: 8640,
    inactive_users: 4200,
    customers_with_workspace: 9210,
    customers_with_phone: 5420,
    survey_email_eligible: 3260,
    survey_phone_eligible: 1840,
    live_sessions_now: { availability: "available", reason: "mock", value: 2 },
    signup_series: points(q).map((p, i) => ({ at: p.at, users: counts(684)[i] })),
  };
}
export async function readAdminRevenue(_t: string, q: P): Promise<C.AdminRevenueV2> {
  return {
    observed_at: now(),
    transaction_status_semantics:
      "current_recorded_status_of_orders_created_in_window_not_historical_status_or_provider_attempts",
    payment_success_rate: rate(1120, 1280),
    first_time_payers: business(420),
    previous_period: {
      window: {
        from: new Date(2 * Date.parse(q.from) - Date.parse(q.to)).toISOString(),
        to: q.from,
      },
      paid_revenue_vnd: business(400000000),
      delta_vnd: business(48000000),
      delta_percent: business(12),
    },
    window: win(q),
    bucket: q.bucket,
    time_zone: "Asia/Ho_Chi_Minh",
    transactions: 1280,
    pending: 80,
    failed: 35,
    cancelled: 20,
    expired: 25,
    paid_count: 1120,
    paid_revenue_vnd: business(448000000),
    aov_vnd: business(400000),
    mrr: unsupported(),
    arr: unsupported(),
    refunds: unsupported(),
    series: points(q).map((p, i) => ({
      at: p.at,
      paid_count: counts(1120)[i],
      revenue_vnd: counts(1120)[i] * 400000,
    })),
    by_plan: ["SAMPLE-START", "SAMPLE-GROW", "SAMPLE-PRO"].map((id, i) => ({
      id,
      paid_count: [120, 360, 640][i],
      revenue_vnd: [120, 360, 640][i] * 400000,
    })),
    by_merchant: [],
    by_provider: [
      { id: "momo", paid_count: 560, revenue_vnd: 224000000 },
      { id: "payos", paid_count: 560, revenue_vnd: 224000000 },
    ],
    payment_operations: {
      unsettled_orders: 0,
      credit_grant_pending: 2,
      credit_grant_failed: 1,
      paid_after_expiry: 0,
      reconciled_orders: 4,
    },
    limit: q.limit,
    offset: q.offset,
  };
}
export async function readAdminRevenueOrders(
  _t: string,
  q: RevenueOrdersQuery,
): Promise<C.AdminRevenueOrdersV2> {
  const orders: C.AdminRevenueOrder[] = [
    {
      order_id: "81000000-0000-4000-8000-000000000001",
      created_at: q.to,
      paid_at: q.to,
      status: "paid",
      amount_vnd: 990000,
      currency: "VND",
      provider: "payos",
      plan_code: "topup_60",
      product_kind: "topup",
      credit_grant_status: "failed",
      paid_after_expiry: false,
      merchant_id: "82000000-0000-4000-8000-000000000001",
      workspace_name: "Cửa hàng mẫu",
      customer_email_masked: "c***@e***.com",
      refund_state: null,
      refund_amount_vnd: null,
    },
    ...(["02:pending", "03:paid", "04:paid"] as const).map((spec): C.AdminRevenueOrder => {
      const [n, status] = spec.split(":") as [string, "pending" | "paid"];
      return {
        order_id: `81000000-0000-4000-8000-0000000000${n}`,
        created_at: q.to,
        paid_at: status === "paid" ? q.to : null,
        status,
        amount_vnd: 399000,
        currency: "VND",
        provider: "payos",
        plan_code: "pro",
        product_kind: "plan",
        credit_grant_status: status === "paid" ? "granted" : "none",
        refund_state: null,
        refund_amount_vnd: null,
        paid_after_expiry: false,
        merchant_id: "82000000-0000-4000-8000-000000000001",
        workspace_name: "Cửa hàng mẫu",
        customer_email_masked: "c***@e***.com",
      };
    }),
  ];
  let items = orders.filter(
    (item) =>
      (!q.order_status || item.status === q.order_status) &&
      (!q.credit_grant || item.credit_grant_status === q.credit_grant),
  );
  if (q.time_basis === "paid_at") {
    // The paid cohort: paid inside [from, to), newest paid first, including an order created before the window.
    const start = Date.parse(q.from);
    const span = Date.parse(q.to) - start;
    const at = (fraction: number) => new Date(start + span * fraction).toISOString();
    const paidAt = [0.9, 0.6, 0.4, 0.1];
    const carried: C.AdminRevenueOrder = {
      ...orders[2],
      order_id: "81000000-0000-4000-8000-000000000005",
      created_at: new Date(start - 3 * 86_400_000).toISOString(),
    };
    items = [...orders.filter((item) => item.status === "paid"), carried]
      .map((item, index) => ({
        ...item,
        paid_at: at(paidAt[index]),
        created_at: item === carried ? item.created_at : at(paidAt[index] - 0.001),
      }))
      .filter(
        (item) =>
          (!q.order_status || item.status === q.order_status) &&
          (!q.credit_grant || item.credit_grant_status === q.credit_grant),
      );
  }
  items = items.filter(
    (item) =>
      (!q.order_id || item.order_id === q.order_id.toLowerCase()) &&
      (!q.plan_code || item.plan_code === q.plan_code) &&
      (!q.product_kind || item.product_kind === q.product_kind),
  );
  return {
    window: win(q),
    items: q.plan_code || q.product_kind ? items.slice(q.offset, q.offset + q.limit) : items,
    total: items.length,
    limit: q.limit,
    offset: q.offset,
    plan_code: q.plan_code,
    product_kind: q.product_kind,
    order_status: q.order_status ?? "",
    credit_grant: q.credit_grant ?? "",
    time_zone: "Asia/Ho_Chi_Minh",
    observed_at: now(),
    // The preview implements the basis, so it echoes it like a supporting API does.
    ...(q.time_basis === "paid_at" ? { time_basis: "paid_at" as const } : {}),
  };
}
export async function readAdminMerchants(_t: string, q: P): Promise<C.AdminMerchantsV2> {
  return {
    items: [],
    total: 48,
    limit: q.limit,
    offset: q.offset,
  };
}
async function surface(surface: "website" | "studio", q: Q): Promise<C.AnalyticsSurfaceReportV2> {
  return {
    bucket: q.bucket,
    summary: {
      surface,
      ...win(q),
      now: now(),
      users: m(surface === "website" ? 24680 : 8640),
      sessions: m((surface === "website" ? 24680 : 8640) * 2.8),
      sessions_per_user: m(2.8),
      average_engaged_seconds: m(surface === "website" ? 246 : 1840),
      active_now: m(surface === "website" ? 426 : 138),
      active_30m: m(1240),
      dau: m(2840),
      wau: m(6240),
      mau: m(8640),
      top_routes: {
        availability: "available",
        items: ["/mau/trang-chu", "/mau/san-pham", "/mau/studio"].map((key, i) => ({
          key,
          events: 4200 - i * 800,
        })),
      },
      top_features: {
        availability: "available",
        items: ["sample_live", "sample_products", "sample_script"].map((key, i) => ({
          key,
          events: 3200 - i * 600,
        })),
      },
      retention_d7: {
        availability: "available",
        cohort_users: 1000,
        returning_users: 680,
        rate: 0.68,
      },
    },
    series: {
      availability: "available",
      bucket: q.bucket,
      points: points(q).map((p) => ({
        timestamp: p.at,
        users: p.n,
        sessions: p.n * 2,
        events: p.n * 5,
      })),
    },
  };
}
export const readWebAnalytics = (_t: string, q: Q) => surface("website", q);
export const readStudioAnalytics = (_t: string, q: Q) => surface("studio", q);
export async function readRealtime(): Promise<C.AnalyticsRealtimeV2> {
  return {
    now: now(),
    website_active_5m: m(426),
    website_active_30m: m(1240),
    studio_online_2m: m(138),
  };
}
export async function readGeography(_t: string, q: Q): Promise<C.AnalyticsGeographyV2> {
  const geo = (surface: "website" | "studio"): C.AnalyticsGeographySurfaceV2 => ({
    surface,
    ...win(q),
    availability: "available",
    coverage_scope: "synthetic_aggregate",
    history_availability: "available",
    total_events: 10000,
    covered_events: 9600,
    unknown_events: 400,
    region_coverage_percent: m(96),
    regions: [
      "Ha Noi / North (SAMPLE)",
      "Da Nang / Central (SAMPLE)",
      "Ho Chi Minh City / South (SAMPLE)",
    ].map((region_name, i) => ({
      country_code: "VN",
      region_code: "SAMPLE-" + i,
      region_name,
      accuracy_class: "region",
      events: [3200, 2400, 4000][i],
    })),
  });
  return { website: geo("website"), studio: geo("studio") };
}
export async function readCommunications(_t: string, q: Q): Promise<Communications> {
  return {
    contract_version: "1.0",
    observed_at: now(),
    window: win(q),
    time_zone: "Asia/Ho_Chi_Minh",
    email_outbox: {
      pending: 3,
      sending: 0,
      sent: 128,
      dead: 0,
      cancelled: 2,
      oldest_pending_at: { availability: "available", value: now() },
      oldest_dead_at: {
        availability: "available",
        value: null,
        reason: "no_matching_status_in_created_at_window",
      },
    },
  };
}
export async function readDataQuality(_t: string, q: Q): Promise<C.AnalyticsDataQualityV2> {
  const quality = (surface: "website" | "studio"): C.AnalyticsQualitySurfaceV2 => ({
    surface,
    ...win(q),
    coverage_scope: "observed_events",
    latest_ingested_event_at: { availability: "available", value: now() },
    latest_occurred_event_at: { availability: "available", value: now() },
    source_freshness_seconds: m(8),
    average_ingestion_lag_seconds: m(2.4),
    heartbeat_producer_available: m(1),
    region_coverage_percent: m(96),
    consented_event_coverage: m(98),
    duplicate_events: m(12),
    rejected_events: m(4),
  });
  return {
    website: quality("website"),
    studio: quality("studio"),
    contract_version: "1.0",
    observed_at: now(),
    window: win(q),
    time_zone: "UTC",
    availability: "partial",
    reason: "catalog_contains_missing_or_partial_producers",
    metric_catalog: FOUNDATION_CATALOG.map(
      ([
        id,
        category,
        unit,
        measurement_kind,
        source,
        source_route,
        coverage_scope,
        availability,
        producer_gap,
        target,
        target_operator,
      ]): C.FoundationMetricV2 => ({
        id,
        category,
        unit,
        measurement_kind,
        source,
        source_route,
        coverage_scope,
        availability,
        producer_gap,
        value: null,
        reason: producer_gap,
        blocked_cards: [id],
        latest_source_event_at: {
          availability: "unknown",
          value: null,
          reason: "synthetic_preview_no_source_evidence",
        },
        source_freshness_seconds: {
          availability: "unsupported",
          value: null,
          reason: "synthetic_preview_no_source_evidence",
        },
        ...(target !== undefined ? { target, target_operator } : {}),
        ...(id === "configured_provider_rate_per_minute"
          ? {
              inputs: COSTS.map((input) => ({
                ...input,
                availability: "unknown" as const,
                value: null,
                reason: "cost_input_not_configured",
              })),
            }
          : {}),
      }),
    ),
  };
}
export async function readFeedbackSummary(_t: string, q: Q): Promise<C.FeedbackSummaryV2> {
  return {
    availability: "available",
    window: win(q),
    bucket: q.bucket,
    submissions: 320,
    unique_customers: 286,
    average_rating: 4.3,
    rating_distribution: [8, 12, 30, 96, 174].map((count, i) => ({ rating: i + 1, count })),
    category_distribution: ["product", "livestream", "ai_quality", "billing", "usability"].map(
      (key, i) => ({ key, count: 32 + i * 16 }),
    ),
    source_distribution: [
      { key: "sample_website", count: 180 },
      { key: "sample_studio", count: 140 },
    ],
    follow_up_allowed: 124,
    new_unresolved: 28,
    trend: points(q).map((p, i) => ({ at: p.at, count: counts(320)[i] })),
  };
}
export async function readAuditSecurity(_t: string, q: P): Promise<C.AdminAuditSecurityV2> {
  return {
    items: q.offset
      ? []
      : ["sample/overview", "sample/revenue", "sample/analytics"].map((route, i) => ({
          route,
          outcome: i === 2 ? "forbidden" : "allowed",
          events: 120 + i * 40,
          last_recorded_at: now(),
        })),
    last_recorded_at: now(),
    total_events: 480,
    limit: q.limit,
    offset: q.offset,
  };
}
export async function readDashboard(_t: string, q: C.DashboardQuery): Promise<C.Dashboard> {
  const metric = (
    id: string,
    category: C.Category,
    value: number,
    unit: C.Metric["unit"] = "count",
  ): C.Metric => ({
    id,
    category,
    value,
    unit,
    availability: "available",
    reason: "synthetic_preview",
  });
  return {
    generated_at: now(),
    measurement_scope: "local",
    window: win(q),
    metrics: [
      metric("live_sessions_now", "operations", 24),
      metric("terminal_ended", "operations", 864),
      metric("terminal_failed", "operations", 12),
      metric("control_lost", "operations", 3),
      metric("runtime_lost", "operations", 2),
      metric("supervisor_interventions", "operations", 7),
      metric("orphan_egress_count", "operations", 1),
      metric("ingest_health", "live_quality", 99.2, "percent"),
      metric("egress_health", "live_quality", 98.6, "percent"),
      metric("prepare_to_on_air_ms", "live_quality", 2400, "ms"),
      // Runtime only has stage logs; no durable correlated delivered-speech producer exists.
      {
        id: "comment_to_speech_ms",
        category: "ai_quality",
        value: null,
        unit: "ms",
        availability: "unsupported",
        reason: "no_durable_correlated_delivered_speech_producer",
      },
      metric("moderation_approved", "ai_quality", 8420),
      metric("moderation_blocked", "ai_quality", 48),
      metric("moderation_rejected", "ai_quality", 24),
      metric("lemonslice_error_rate", "ai_quality", 0.2, "percent"),
      metric("fallbacks", "ai_quality", 18),
      metric("llm_error_rate", "ai_quality", 0.8, "percent"),
      metric("tts_error_rate", "ai_quality", 0.4, "percent"),
      metric("live_credit_minutes_sold", "money", 24800, "minutes"),
      metric("live_credit_minutes_used", "money", 18420, "minutes"),
      metric("live_credit_minutes_refunded", "money", 120, "minutes"),
      metric("provider_cost_per_live_minute", "money", 0.04, "USD/minute"),
      metric("estimated_cost_per_live_minute", "money", 0.045, "USD/minute"),
      metric("estimated_margin", "money", 1240, "USD"),
      metric("activation_workspaces", "business", 218),
      metric("activation_first_live", "business", 164),
      metric("activation_repeat_live_7d", "business", 112),
      metric("live_success_rate", "business", 98.6, "percent"),
      metric("live_duration_median_ms", "business", 1800000, "ms"),
    ],
    cost_inputs: COSTS,
    merchants: { items: [], limit: q.limit, offset: q.offset, has_more: false },
  };
}
const COSTS: C.CostInput[] = ["lemonslice_over_cap", "llm", "gpu", "livekit"].map(
  (provider, i) => ({
    provider: provider as C.CostInput["provider"],
    availability: "available",
    value: 0.012 + i * 0.004,
    unit: "USD/minute",
    provenance: "configured_estimate",
    reason: "operator_configured_estimate_not_observed_spend",
  }),
);
// Approved catalog metadata snapshot; preview data never verifies a producer.
const FOUNDATION_CATALOG: readonly (readonly [
  C.FoundationMetricID,
  category: C.FoundationMetricV2["category"],
  unit: C.FoundationMetricV2["unit"],
  kind: C.FoundationMetricV2["measurement_kind"],
  source: string,
  route: string,
  scope: string,
  availability: C.FoundationAvailability,
  gap: string,
  target: number | undefined,
  operator: C.FoundationMetricV2["target_operator"],
])[] = [
  [
    "website_users",
    "website",
    "count",
    "observed",
    "consented_web_traffic_events",
    "/api/v1/platform-admin/analytics/web",
    "consented_visitors_not_accounts",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    undefined,
    undefined,
  ],
  [
    "website_sessions",
    "website",
    "count",
    "observed",
    "consented_web_traffic_events",
    "/api/v1/platform-admin/analytics/web",
    "consented_session_ids",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    undefined,
    undefined,
  ],
  [
    "website_session_frequency",
    "website",
    "sessions/user",
    "derived",
    "consented_web_traffic_events",
    "/api/v1/platform-admin/analytics/web",
    "sessions_per_consented_visitor_in_window",
    "unknown",
    "read_source_route_with_nonempty_user_denominator",
    undefined,
    undefined,
  ],
  [
    "website_returning_visitors",
    "website",
    "count",
    "unsupported",
    "consented_web_traffic_events",
    "/api/v1/platform-admin/analytics/web",
    "returning_consented_visitors_not_accounts",
    "unsupported",
    "no_reviewed_admin_returning_visitor_history_aggregate",
    undefined,
    undefined,
  ],
  [
    "website_engagement",
    "website",
    "seconds/session",
    "derived",
    "consented_visible_heartbeats",
    "/api/v1/platform-admin/analytics/web",
    "visible_event_intervals_capped_at_45_seconds_not_continuous_attention",
    "unknown",
    "read_source_route_with_heartbeat_and_history_coverage",
    undefined,
    undefined,
  ],
  [
    "website_realtime",
    "website",
    "count",
    "observed",
    "consented_website_heartbeat",
    "/api/v1/platform-admin/analytics/realtime",
    "active_visitors_in_5m_not_livestreams",
    "unknown",
    "read_source_route_with_heartbeat_coverage",
    undefined,
    undefined,
  ],
  [
    "website_acquisition",
    "website",
    "count",
    "unsupported",
    "consented_web_traffic_events",
    "/api/v1/platform-admin/analytics/web",
    "acquisition_channels",
    "unsupported",
    "referrer_host_exists_but_no_reviewed_admin_acquisition_channel_aggregate",
    undefined,
    undefined,
  ],
  [
    "website_to_signup_conversion",
    "website",
    "percent",
    "unsupported",
    "none",
    "/api/v1/platform-admin/overview",
    "visitor_to_customer_identity_join",
    "unsupported",
    "no_reviewed_consented_website_visitor_to_customer_identity_attribution",
    undefined,
    undefined,
  ],
  [
    "studio_users",
    "studio",
    "count",
    "observed",
    "consented_authenticated_product_usage_events",
    "/api/v1/platform-admin/analytics/studio",
    "consented_workspace_user_pairs_not_accounts",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    undefined,
    undefined,
  ],
  [
    "studio_sessions",
    "studio",
    "count",
    "observed",
    "consented_authenticated_product_usage_events",
    "/api/v1/platform-admin/analytics/studio",
    "authenticated_session_ids",
    "unknown",
    "read_source_route_with_trusted_history_coverage",
    undefined,
    undefined,
  ],
  [
    "studio_engagement",
    "studio",
    "seconds/session",
    "derived",
    "consented_studio_visible_heartbeats",
    "/api/v1/platform-admin/analytics/studio",
    "visible_event_intervals_capped_at_45_seconds_not_continuous_attention",
    "unknown",
    "read_source_route_with_heartbeat_and_history_coverage",
    undefined,
    undefined,
  ],
  [
    "studio_session_frequency",
    "studio",
    "sessions/user",
    "derived",
    "consented_authenticated_product_usage_events",
    "/api/v1/platform-admin/analytics/studio",
    "sessions_per_authenticated_user_in_window",
    "unknown",
    "read_source_route_with_nonempty_user_denominator",
    undefined,
    undefined,
  ],
  [
    "studio_retention_d7",
    "studio",
    "ratio",
    "derived",
    "consented_authenticated_product_usage_events",
    "/api/v1/platform-admin/analytics/studio",
    "repeat_activity_not_signup_or_live_retention",
    "unknown",
    "read_source_route_with_complete_eight_day_followup",
    undefined,
    undefined,
  ],
  [
    "studio_realtime",
    "studio",
    "count",
    "observed",
    "consented_studio_heartbeat",
    "/api/v1/platform-admin/analytics/realtime",
    "online_authenticated_users_in_2m_not_livestreams",
    "unknown",
    "read_source_route_with_heartbeat_coverage",
    undefined,
    undefined,
  ],
  [
    "studio_active_shops",
    "studio",
    "count",
    "unsupported",
    "consented_authenticated_product_usage_events",
    "/api/v1/platform-admin/analytics/studio",
    "distinct_active_tenants",
    "unsupported",
    "tenant_scope_exists_but_no_reviewed_admin_distinct_active_shop_aggregate",
    undefined,
    undefined,
  ],
  [
    "website_geo_coverage",
    "geography",
    "percent",
    "derived",
    "consented_coarse_regions",
    "/api/v1/platform-admin/data-quality",
    "observed_website_events_unknown_regions_retained",
    "unknown",
    "analytics_quality_unavailable",
    undefined,
    undefined,
  ],
  [
    "studio_geo_coverage",
    "geography",
    "percent",
    "derived",
    "consented_coarse_regions",
    "/api/v1/platform-admin/data-quality",
    "observed_studio_events_unknown_regions_retained",
    "unknown",
    "analytics_quality_unavailable",
    undefined,
    undefined,
  ],
  [
    "livestream_concurrency",
    "livestream",
    "count",
    "unsupported",
    "stream_sessions_business_status",
    "/api/v1/platform-admin/dashboard",
    "current_provider_confirmed_on_air_sessions",
    "partial",
    "business_live_status_has_no_freshness_or_current_provider_confirmation",
    undefined,
    undefined,
  ],
  [
    "successful_sessions_count",
    "presentation",
    "count",
    "observed",
    "platform_admin_business_executions_v1",
    "/api/v1/platform-admin/dashboard",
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
    "/api/v1/platform-admin/dashboard",
    "distinct_final_business_sessions_last_execution_failed",
    "unknown",
    "window_measurement_served_by_dashboard_route",
    undefined,
    undefined,
  ],
  [
    "ai_live_hours_per_shop_week",
    "presentation",
    "hours/shop/week",
    "derived",
    "platform_admin_business_executions_v1",
    "/api/v1/platform-admin/dashboard",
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
    "/api/v1/platform-admin/dashboard",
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
    "/api/v1/platform-admin/dashboard",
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
    "/api/v1/platform-admin/dashboard",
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
    "/api/v1/platform-admin/dashboard",
    "mature_workspace_cohort_week_four_live_retention_not_studio_activity",
    "unsupported",
    "no_complete_week_four_live_cohort_followup_not_product_user_retention",
    undefined,
    undefined,
  ],
  [
    "trial_paid_status",
    "presentation",
    "count",
    "observed",
    "canonical_current_subscriptions_and_valid_payment_orders",
    "/api/v1/platform-admin/users",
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
    "/api/v1/platform-admin/dashboard",
    "historical_trial_enrollment_to_paid_transition",
    "unsupported",
    "no_canonical_trial_enrollment_or_trial_to_payment_attribution",
    undefined,
    undefined,
  ],
  [
    "provider_cost_per_live_minute",
    "presentation",
    "USD/minute",
    "unsupported",
    "none",
    "/api/v1/platform-admin/dashboard",
    "actual_vendor_billable_cost_over_actual_on_air_minutes",
    "unsupported",
    "actual_vendor_bill_coverage_and_complete_on_air_minute_denominator_missing",
    undefined,
    undefined,
  ],
  [
    "configured_provider_rate_per_minute",
    "presentation",
    "USD/minute",
    "configured_estimate",
    "operator_configured_provider_rates",
    "/api/v1/platform-admin/data-quality",
    "sum_of_configured_rates_assumes_all_four_providers_per_minute_not_actual_live_cost",
    "unknown",
    "all_four_finite_nonnegative_cost_inputs_required",
    undefined,
    undefined,
  ],
  [
    "sean_ellis_score",
    "manual",
    "percent",
    "manual",
    "none",
    "/api/v1/platform-admin/feedback/summary",
    "dedicated_manual_survey_rubric",
    "unsupported",
    "no_dedicated_sean_ellis_question_response_and_eligible_denominator",
    undefined,
    undefined,
  ],
  [
    "voice_score",
    "manual",
    "score/10",
    "manual",
    "none",
    "/api/v1/platform-admin/feedback/summary",
    "dedicated_manual_voice_review_rubric",
    "unsupported",
    "no_dedicated_voice_review_form_and_rubric_not_generic_feedback_rating",
    undefined,
    undefined,
  ],
  [
    "request_volume",
    "operability",
    "count",
    "unsupported",
    "request_logs_and_sampled_traces",
    "/api/v1/platform-admin/data-quality",
    "complete_bounded_service_requests",
    "unsupported",
    "no_privacy_safe_complete_request_aggregate_admin_read_model",
    undefined,
    undefined,
  ],
  [
    "request_error_rate",
    "operability",
    "percent",
    "unsupported",
    "request_logs_and_sampled_traces",
    "/api/v1/platform-admin/data-quality",
    "service_errors_over_all_requests",
    "unsupported",
    "no_complete_service_request_denominator_and_error_classification",
    undefined,
    undefined,
  ],
  [
    "request_latency_p95_ms",
    "operability",
    "ms",
    "unsupported",
    "request_logs_and_sampled_traces",
    "/api/v1/platform-admin/data-quality",
    "complete_bounded_service_request_duration_distribution",
    "unsupported",
    "no_complete_request_duration_histogram_admin_read_model",
    undefined,
    undefined,
  ],
  [
    "dependency_health",
    "operability",
    "state",
    "unsupported",
    "process_local_realtime_consumer_state",
    "/api/v1/platform-admin/data-quality",
    "whole_service_dependency_or_provider_health",
    "partial",
    "local_consumer_state_not_complete_dependency_health_no_admin_bridge",
    undefined,
    undefined,
  ],
  [
    "queue_delivery_drop_rate",
    "operability",
    "percent",
    "unsupported",
    "process_local_realtime_prometheus",
    "/api/v1/platform-admin/data-quality",
    "subscriber_delivery_attempts_not_published_events",
    "unsupported",
    "no_durable_windowed_delivered_plus_dropped_denominator_admin_read_model",
    undefined,
    undefined,
  ],
  [
    "service_saturation",
    "operability",
    "percent",
    "unsupported",
    "process_local_realtime_subscriber_gauges",
    "/api/v1/platform-admin/data-quality",
    "resource_utilization_over_configured_capacity",
    "unsupported",
    "no_capacity_denominator_or_bounded_admin_saturation_read_model",
    undefined,
    undefined,
  ],
  [
    "service_freshness",
    "operability",
    "seconds",
    "unsupported",
    "analytics_ingestion_freshness_only",
    "/api/v1/platform-admin/data-quality",
    "whole_service_heartbeat_coverage",
    "partial",
    "analytics_event_freshness_not_whole_service_heartbeat_coverage",
    undefined,
    undefined,
  ],
  [
    "website_source_freshness",
    "operability",
    "seconds",
    "derived",
    "consented_web_traffic_events",
    "/api/v1/platform-admin/data-quality",
    "latest_ingestion_in_selected_window_not_service_health",
    "unknown",
    "analytics_quality_unavailable",
    undefined,
    undefined,
  ],
  [
    "studio_source_freshness",
    "operability",
    "seconds",
    "derived",
    "consented_authenticated_product_usage_events",
    "/api/v1/platform-admin/data-quality",
    "latest_ingestion_in_selected_window_not_service_health",
    "unknown",
    "analytics_quality_unavailable",
    undefined,
    undefined,
  ],
  [
    "llm_error_rate",
    "operability",
    "percent",
    "unsupported",
    "none",
    "/api/v1/platform-admin/dashboard",
    "all_provider_attempts",
    "unsupported",
    "no_complete_provider_attempt_denominator",
    undefined,
    undefined,
  ],
  [
    "tts_error_rate",
    "operability",
    "percent",
    "unsupported",
    "none",
    "/api/v1/platform-admin/dashboard",
    "all_provider_attempts",
    "unsupported",
    "no_complete_provider_attempt_denominator",
    undefined,
    undefined,
  ],
  [
    "lemonslice_error_rate",
    "operability",
    "percent",
    "unsupported",
    "none",
    "/api/v1/platform-admin/dashboard",
    "all_provider_attempts",
    "unsupported",
    "no_complete_provider_attempt_denominator",
    undefined,
    undefined,
  ],
  [
    "slo_error_budget",
    "operability",
    "percent",
    "unsupported",
    "none",
    "/api/v1/platform-admin/data-quality",
    "configured_slo_over_complete_measurement",
    "unsupported",
    "no_configured_slo_target_and_complete_measurement",
    undefined,
    undefined,
  ],
];

// Customer detail preview: synthetic ids and an inert example address; never fetches.
const previewTenant = "71000000-0000-4000-8000-000000000001";
export async function readAdminCustomerDetail(
  _token: string,
  id: string,
): Promise<C.AdminCustomerDetailV2> {
  const at = now();
  return {
    customer: {
      id,
      name: "Khách hàng mẫu",
      email_masked: "k***@e***.invalid",
      active: true,
      signup_at: at,
      phone_masked: "+84***34",
      phone_verified_at: null,
      email_consent: "unknown",
      phone_consent: "unknown",
      consent_updated_at: null,
      last_paid_at: null,
      workspaces: [
        {
          id: previewTenant,
          name: "Cửa hàng mẫu",
          role: "owner",
          joined_at: at,
          subscriptions: [],
        },
      ],
      workspaces_has_more: false,
      subscriptions_has_more: false,
      last_activity: { availability: "unknown", value: null, reason: "synthetic_preview" },
      auth_provider: { availability: "unknown", reason: "synthetic_preview" },
    },
    population: "registered_person",
    account_state_updated_at: at,
    payments: {
      availability: "available",
      population: "synthetic_preview",
      transactions: 2,
      paid_orders: 1,
      paid_revenue_vnd: business(499000),
    },
    livestreams: [
      {
        tenant_id: previewTenant,
        availability: "available",
        started_sessions: 3,
        last_started_at: at,
      },
    ],
    usage: {
      availability: "unknown",
      reason: "synthetic_preview",
      active_in_window: null,
      window: { from: at, to: new Date(Date.parse(at) + 1000).toISOString() },
    },
    support: {
      availability: "available",
      inquiries: 1,
      conversations: 0,
      feedback: 2,
      cases: { availability: "unknown", reason: "synthetic_preview" },
    },
  };
}
export async function revealCustomerContact(
  _token: string,
  id: string,
  input: C.ContactRevealInput,
): Promise<C.ContactRevealResult> {
  return {
    disclosure_id: previewTenant,
    customer_id: id,
    field: input.field,
    value: input.field === "email" ? "khach.mau@example.invalid" : "0900000000",
    disclosed_at: now(),
  };
}
export async function readTenantWallets(_token: string, tenant: string): Promise<TenantWallets> {
  const expires = "2026-12-01T00:00:00Z";
  const side = (unit: "ms" | "units", balance: number): TenantWallets["minutes"] => ({
    unit,
    balance,
    nearest_expires_at: balance ? expires : null,
    lots_truncated: false,
    lots: balance
      ? [
          {
            id: "7d000000-0000-4000-8000-000000000001",
            source_type: "order",
            granted: balance,
            remaining: balance,
            available_at: "2026-11-01T00:00:00Z",
            expires_at: expires,
            status: "active",
          },
        ]
      : [],
  });
  return {
    tenant_id: tenant,
    observed_at: "2026-11-09T02:00:00Z",
    minutes: side("ms", 90 * 60000),
    photo_units: side("units", 12),
    video_units: side("units", 0),
  };
}
export async function readRevenueByPlan(
  _token: string,
  query: { from: string; to: string },
): Promise<RevenuePlans> {
  const row = (plan_code: string, paid: number, total: number, photo: number, video: number) => ({
    plan_code,
    product_kind: "plan",
    paid_count: paid,
    total_vnd: total,
    refunded_count: 0,
    refunded_vnd: 0,
    net_vnd: total,
    photo_units_sold: photo,
    video_units_sold: video,
  });
  const items = [row("photo_10", 4, 1_596_000, 40, 0), row("video_2", 1, 590_000, 0, 2)];
  return {
    window: query,
    items,
    total_groups: items.length,
    totals: { ...row("*", 5, 2_186_000, 40, 2), product_kind: "*" },
    units_used: { photo_units: 18, video_units: 1 },
  };
}
export async function readTenantCreditSummary(_token: string, _tenant: string) {
  return {
    balance_ms: 90 * 60000,
    granted_ms: 120 * 60000,
    used_ms: 30 * 60000,
    outstanding_lease_ms: 0,
  };
}

const unk = (reason: string): SC.CostMeasured => ({ availability: "unknown", reason, value: null });
const usd = (value: number): SC.CostMeasured => ({
  availability: "available",
  reason: "recorded_source_value",
  value,
});
const noQty: SC.CostQuantities = {
  events: 0,
  input_tokens: null,
  output_tokens: null,
  characters: null,
  audio_ms: null,
  seconds: null,
};
const kindOf = (m: SC.CostMeasured, q: Partial<SC.CostQuantities>, src: string | null) => ({
  ...m,
  quantities: { ...noQty, ...q },
  usage_source: src,
});
export async function readAdminSessionCosts(
  _t: string,
  q: SC.SessionCostsQuery,
): Promise<SC.AdminSessionCosts> {
  const partialTotal: SC.CostMeasured = {
    availability: "partial",
    reason: "kinds_missing",
    value: null,
  };
  const all: SC.SessionCost[] = [
    {
      // Priced: LLM, TTS and avatar known; LiveKit USD is never measured, so the total is only partial.
      tenant_id: "82000000-0000-4000-8000-000000000001",
      stream_session_id: "83000000-0000-4000-8000-000000000001",
      started_at: new Date((Date.parse(q.from) + Date.parse(q.to)) / 2).toISOString(),
      live_seconds: { availability: "available", reason: "recorded_source_value", value: 1860 },
      kinds: {
        LLM: kindOf(
          usd(0.4821),
          { events: 42, input_tokens: 182000, output_tokens: 24100 },
          "provider",
        ),
        TTS: kindOf(usd(0.3), { events: 40, characters: 21000, audio_ms: 1500000 }, "measured"),
        AVATAR: kindOf(usd(1.55), { events: 1, seconds: 1860 }, "measured"),
        LIVEKIT: kindOf(unk("livekit_usd_not_measured"), { events: 1, seconds: 1860 }, "measured"),
      },
      total_usd: partialTotal,
      known_usd: 2.3321,
      per_live_minute_usd: unk("total_cost_incomplete"),
      missing_kinds: ["LIVEKIT"],
    },
    {
      // Quantities were measured but no price is configured: USD unknown, never 0.
      tenant_id: "82000000-0000-4000-8000-000000000002",
      stream_session_id: "83000000-0000-4000-8000-000000000002",
      started_at: q.from,
      live_seconds: { availability: "available", reason: "recorded_source_value", value: 600 },
      kinds: {
        LLM: kindOf(
          unk("rate_not_configured"),
          { events: 12, input_tokens: 50400, output_tokens: 6200 },
          "provider",
        ),
        TTS: kindOf(unk("rate_not_configured"), { events: 11, characters: 7300 }, "measured"),
        AVATAR: kindOf(unk("rate_not_configured"), { events: 1, seconds: 600 }, "measured"),
        LIVEKIT: kindOf(unk("livekit_usd_not_measured"), { events: 1, seconds: 600 }, "measured"),
      },
      total_usd: unk("kinds_missing"),
      known_usd: null,
      per_live_minute_usd: unk("total_cost_incomplete"),
      missing_kinds: ["LLM", "TTS", "AVATAR", "LIVEKIT"],
    },
    {
      // No evidence at all (session still running or nothing reported).
      tenant_id: "82000000-0000-4000-8000-000000000003",
      stream_session_id: "83000000-0000-4000-8000-000000000003",
      started_at: q.from,
      live_seconds: unk("session_not_ended"),
      kinds: {
        LLM: kindOf(unk("no_cost_evidence"), {}, null),
        TTS: kindOf(unk("no_cost_evidence"), {}, null),
        AVATAR: kindOf(unk("no_cost_evidence"), {}, null),
        LIVEKIT: kindOf(unk("livekit_usd_not_measured"), {}, null),
      },
      total_usd: unk("kinds_missing"),
      known_usd: null,
      per_live_minute_usd: unk("live_seconds_zero"),
      missing_kinds: ["LLM", "TTS", "AVATAR", "LIVEKIT"],
    },
  ];
  const sessions = all.slice(q.offset, q.offset + q.limit);
  const known = sessions.reduce((a, s) => a + (s.known_usd ?? 0), 0);
  const anyKnown = sessions.some((s) => s.known_usd !== null);
  const next = q.offset + q.limit < all.length ? q.offset + q.limit : null;
  return {
    window: win(q),
    rates_version: "mau-2026-10",
    currency: "USD",
    summary: {
      sessions: sessions.length,
      total_usd: unk("sessions_incomplete"),
      known_usd: anyKnown ? known : null,
      per_live_minute_usd: unk("page_incomplete"),
      by_kind: {
        LLM: unk("page_incomplete"),
        TTS: unk("page_incomplete"),
        AVATAR: unk("page_incomplete"),
        LIVEKIT: unk("livekit_usd_not_measured"),
      },
      margin: unk("plan_price_basis_not_configured"),
    },
    sessions,
    total: all.length,
    limit: q.limit,
    offset: q.offset,
    next_offset: next,
    observed_at: now(),
  };
}
export async function readAdminTenantCosts(
  _t: string,
  q: TC.TenantCostsQuery,
): Promise<TC.AdminTenantCosts> {
  const kinds = (avatar: SC.CostMeasured, seconds: number | null) => ({
    LLM: kindOf(unk("rate_not_configured"), { events: 3 }, "provider"),
    TTS: kindOf(unk("rate_not_configured"), { events: 3 }, "measured"),
    AVATAR: kindOf(avatar, seconds === null ? {} : { events: 1, seconds }, null),
    LIVEKIT: kindOf(unk("livekit_usd_not_measured"), {}, null),
  });
  const partialTotal: SC.CostMeasured = {
    availability: "partial",
    reason: "kinds_missing",
    value: null,
  };
  const av = (
    minutes: number | null,
    usdValue: SC.CostMeasured,
    vnd: SC.CostMeasured,
    revenue: number,
    margin: SC.CostMeasured,
  ): TC.AvatarCost => ({
    minutes,
    usd: usdValue,
    known_usd: usdValue.value,
    vnd,
    revenue_vnd: revenue,
    margin_pct: margin,
  });
  const row = (
    n: number,
    plan: string | null,
    sessions: number,
    avatar: TC.AvatarCost,
  ): TC.TenantCost => ({
    tenant_id: "82000000-0000-4000-8000-00000000010" + n,
    plan_code: plan,
    sessions,
    live_seconds: { availability: "available", reason: "recorded_source_value", value: 3600 },
    kinds: kinds(avatar.usd, avatar.minutes === null ? null : avatar.minutes * 60),
    total_usd: partialTotal,
    known_usd: avatar.known_usd,
    per_live_minute_usd: unk("total_cost_incomplete"),
    missing_kinds: ["LLM", "TTS", "LIVEKIT"],
    avatar,
  });
  const a1 = av(31, usd(5.89), usd(161975), 399000, usd(59.4));
  // Negative margin: the avatar cost more than the revenue of the window.
  const a2 = av(120, usd(22.8), usd(627000), 399000, usd(-57.14));
  const a3 = av(
    null,
    unk("no_cost_evidence"),
    unk("avatar_usd_unknown"),
    0,
    unk("avatar_vnd_unknown"),
  );
  const all = [row(1, "pro", 4, a1), row(2, "pro", 9, a2), row(3, null, 1, a3)];
  const tenants = all.slice(q.offset, q.offset + q.limit);
  const next = q.offset + q.limit < all.length ? q.offset + q.limit : null;
  return {
    window: win(q),
    rates_version: "mau-2026-10",
    currency: "USD",
    plan_source: "latest_paid_plan_order_before_window_end",
    fx: { usd_vnd: 27500, status: "configured" },
    summary: {
      sessions: 14,
      total_usd: partialTotal,
      known_usd: 28.69,
      per_live_minute_usd: unk("not_computed_for_tenant_aggregate"),
      by_kind: {
        LLM: unk("tenants_incomplete"),
        TTS: unk("tenants_incomplete"),
        AVATAR: partialTotal,
        LIVEKIT: unk("livekit_usd_not_measured"),
      },
      margin: unk("plan_price_basis_not_configured"),
    },
    by_plan: [
      {
        plan_code: "none",
        tenants: 1,
        sessions: 1,
        total_usd: unk("kinds_missing"),
        known_usd: null,
        avatar: av(
          null,
          unk("tenants_incomplete"),
          unk("avatar_usd_unknown"),
          0,
          unk("avatar_vnd_unknown"),
        ),
      },
      {
        plan_code: "pro",
        tenants: 2,
        sessions: 13,
        total_usd: partialTotal,
        known_usd: 28.69,
        avatar: av(151, usd(28.69), usd(788975), 798000, usd(1.13)),
      },
    ],
    tenants,
    total: all.length,
    truncated: false,
    limit: q.limit,
    offset: q.offset,
    next_offset: next,
    observed_at: now(),
  };
}
