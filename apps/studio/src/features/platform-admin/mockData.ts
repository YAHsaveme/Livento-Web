// Synthetic UI samples only; no transport, credentials, PII or contract parsing.
import type * as C from "./contracts.ts";
import type { AdminRangeQuery as Q, AdminPagedQuery as P } from "./query.ts";
const m = (value: number): C.MeasuredValue => ({ availability: "available", value });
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
export const mockConcurrentViewers = 2840;
export async function readAdminOverview(_t: string, q: P): Promise<C.AdminOverviewV2> {
  return {
    window: win(q),
    bucket: q.bucket === "year" ? "month" : q.bucket,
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
    signup_series: points(q).map((p, i) => ({ at: p.at, users: counts(684)[i] })),
  };
}
export async function readAdminRevenue(_t: string, q: P): Promise<C.AdminRevenueV2> {
  return {
    window: win(q),
    bucket: q.bucket === "year" ? "month" : q.bucket,
    time_zone: "Asia/Ho_Chi_Minh",
    transactions: 1280,
    pending: 80,
    failed: 35,
    cancelled: 20,
    expired: 25,
    paid_count: 1120,
    paid_revenue_vnd: m(448000000),
    aov_vnd: m(400000),
    mrr: m(168000000),
    arr: m(2016000000),
    refunds: m(6400000),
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
    by_merchant: [{ id: "SAMPLE-WORKSPACE-01", paid_count: 40, revenue_vnd: 16000000 }],
    limit: q.limit,
    offset: q.offset,
  };
}
export async function readAdminMerchants(_t: string, q: P): Promise<C.AdminMerchantsV2> {
  return {
    items: Array.from({ length: Math.max(0, Math.min(q.limit, 48 - q.offset)) }, (_, i) => ({
      id: "SAMPLE-WORKSPACE-" + (q.offset + i + 1),
      name: "SAMPLE Company " + (q.offset + i + 1),
      created_at: q.from,
      customers: 24 + i * 3,
    })),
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
export async function readDataQuality(_t: string, q: Q): Promise<C.AnalyticsDataQualityV2> {
  const quality = (surface: "website" | "studio"): C.AnalyticsQualitySurfaceV2 => ({
    surface,
    ...win(q),
    coverage_scope: "synthetic_aggregate",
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
  return { website: quality("website"), studio: quality("studio") };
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
      metric("comment_to_speech_ms", "ai_quality", 1240, "ms"),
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
