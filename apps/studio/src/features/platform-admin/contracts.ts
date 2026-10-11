export type Category =
  "operations" | "live_quality" | "ai_quality" | "money" | "merchants" | "business";
export interface Metric {
  id: string;
  category: Category;
  availability: "available" | "unknown" | "unsupported";
  value: number | null;
  unit: "count" | "ms" | "minutes" | "USD/minute" | "USD" | "percent";
  reason: string | null;
  breakdown?: { reason: string; value: number }[];
}
export const costProviders = ["lemonslice_over_cap", "llm", "gpu", "livekit"] as const;
export interface CostInput {
  provider: (typeof costProviders)[number];
  availability: "available" | "unknown";
  value: number | null;
  unit: "USD/minute";
  provenance: "configured_estimate";
  reason: "operator_configured_estimate_not_observed_spend" | "cost_input_not_configured";
}
export interface Dashboard {
  generated_at: string;
  measurement_scope: "local" | "dev" | "real";
  window: { from: string; to: string };
  metrics: Metric[];
  cost_inputs: CostInput[];
  business_top_merchants?: { merchant_id: string; minutes: number }[];
  merchants: {
    items: { merchant_id: string; sessions: Metric; margin: Metric }[];
    limit: number;
    offset: number;
    has_more: boolean;
  };
}
export interface DashboardQuery {
  from: string;
  to: string;
  limit: number;
  offset: number;
}

export function queryString(query: DashboardQuery): string {
  const duration = Date.parse(query.to) - Date.parse(query.from);
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 31 * 86400000 ||
    !Number.isInteger(query.limit) ||
    query.limit < 1 ||
    query.limit > 100 ||
    !Number.isInteger(query.offset) ||
    query.offset < 0 ||
    query.offset > 10000
  )
    throw new Error("INVALID_QUERY");
  return new URLSearchParams({
    from: query.from,
    to: query.to,
    limit: String(query.limit),
    offset: String(query.offset),
  }).toString();
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function metric(value: unknown): value is Metric {
  return (
    record(value) &&
    typeof value.id === "string" &&
    ["operations", "live_quality", "ai_quality", "money", "merchants", "business"].includes(
      String(value.category),
    ) &&
    ["count", "ms", "minutes", "USD/minute", "USD", "percent"].includes(String(value.unit)) &&
    (value.reason === null || typeof value.reason === "string") &&
    (value.availability === "available"
      ? typeof value.value === "number" &&
        Number.isFinite(value.value) &&
        ([
          "live_credit_minutes_used",
          "margin",
          "credit_adjusted_minutes",
          "estimated_margin",
        ].includes(value.id) ||
          value.value >= 0) &&
        (value.unit !== "count" || Number.isInteger(value.value))
      : ["unknown", "unsupported"].includes(String(value.availability)) && value.value === null) &&
    (value.breakdown === undefined ||
      (Array.isArray(value.breakdown) &&
        value.breakdown.length <= 32 &&
        value.breakdown.every(
          (item) =>
            record(item) &&
            typeof item.reason === "string" &&
            typeof item.value === "number" &&
            Number.isInteger(item.value) &&
            item.value >= 0,
        )))
  );
}
function costInput(value: unknown): value is CostInput {
  return (
    record(value) &&
    (costProviders as readonly unknown[]).includes(value.provider) &&
    value.unit === "USD/minute" &&
    value.provenance === "configured_estimate" &&
    (value.availability === "available"
      ? typeof value.value === "number" &&
        Number.isFinite(value.value) &&
        value.value >= 0 &&
        value.reason === "operator_configured_estimate_not_observed_spend"
      : value.availability === "unknown" &&
        value.value === null &&
        value.reason === "cost_input_not_configured")
  );
}
export function parseDashboard(value: unknown): Dashboard {
  if (
    !record(value) ||
    !["local", "dev", "real"].includes(String(value.measurement_scope)) ||
    typeof value.generated_at !== "string" ||
    !Number.isFinite(Date.parse(value.generated_at)) ||
    !record(value.window) ||
    typeof value.window.from !== "string" ||
    typeof value.window.to !== "string" ||
    !Array.isArray(value.metrics) ||
    !value.metrics.every(metric) ||
    !Array.isArray(value.cost_inputs) ||
    value.cost_inputs.length !== costProviders.length ||
    !value.cost_inputs.every(costInput) ||
    new Set(value.cost_inputs.map((item) => (item as CostInput).provider)).size !==
      costProviders.length ||
    (value.business_top_merchants !== undefined &&
      (!Array.isArray(value.business_top_merchants) ||
        value.business_top_merchants.length > 5 ||
        !value.business_top_merchants.every(
          (item) =>
            record(item) &&
            typeof item.merchant_id === "string" &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              item.merchant_id,
            ) &&
            typeof item.minutes === "number" &&
            Number.isFinite(item.minutes) &&
            item.minutes > 0,
        ) ||
        new Set(
          value.business_top_merchants.map((item) => (item as { merchant_id: string }).merchant_id),
        ).size !== value.business_top_merchants.length)) ||
    !record(value.merchants) ||
    !Array.isArray(value.merchants.items) ||
    !value.merchants.items.every(
      (item) =>
        record(item) &&
        typeof item.merchant_id === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.merchant_id) &&
        metric(item.sessions) &&
        metric(item.margin),
    ) ||
    typeof value.merchants.limit !== "number" ||
    typeof value.merchants.offset !== "number" ||
    typeof value.merchants.has_more !== "boolean"
  )
    throw new Error("INVALID_RESPONSE");
  queryString({
    from: value.window.from,
    to: value.window.to,
    limit: value.merchants.limit,
    offset: value.merchants.offset,
  });
  if (value.merchants.items.length > value.merchants.limit) throw new Error("INVALID_RESPONSE");
  return value as unknown as Dashboard;
}

export function metricValue(metric: Metric): string {
  if (metric.availability === "unknown") return "Chưa có dữ liệu";
  if (metric.availability === "unsupported") return "Chưa có dữ liệu";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(metric.value!);
}

// Admin V2 A/B/C read contracts. These parsers deliberately fail closed before UI rendering.
export type Availability = "available" | "unknown" | "unsupported";
export type AnalyticsAvailability = Availability | "unavailable";
export interface AdminWindow {
  from: string;
  to: string;
}
export interface MeasuredValue {
  availability: AnalyticsAvailability;
  value: number | null;
  reason?: string;
}
export interface TimestampValue {
  availability: AnalyticsAvailability;
  value: string | null;
  reason?: string;
}
export interface CustomerSubscriptionV2 {
  tenant_id: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
}
export interface CustomerWorkspaceV2 {
  id: string;
  name: string;
  role: string;
  joined_at: string;
  subscriptions: CustomerSubscriptionV2[];
}
export interface AdminCustomerV2 {
  id: string;
  name: string | null;
  email: string;
  active: boolean;
  signup_at: string;
  phone: string | null;
  phone_verified_at: string | null;
  email_consent: "unknown" | "opted_in" | "opted_out";
  phone_consent: "unknown" | "opted_in" | "opted_out";
  consent_updated_at: string | null;
  last_paid_at: string | null;
  workspaces: CustomerWorkspaceV2[];
  workspaces_has_more: boolean;
  subscriptions_has_more: boolean;
  last_activity: TimestampValue;
  auth_provider: { availability: string; reason: string };
}
export interface AdminUsersV2 {
  items: AdminCustomerV2[];
  total: number;
  limit: number;
  offset: number;
}
export interface AdminOverviewV2 {
  window: AdminWindow;
  registered_users: number;
  new_users: number;
  total_workspaces: number;
  new_workspaces: number;
  active_users: number;
  inactive_users: number;
  customers_with_workspace: number;
  customers_with_phone: number;
  survey_email_eligible: number;
  survey_phone_eligible: number;
  signup_series: { at: string; users: number }[];
  bucket: "day" | "week" | "month";
}
export interface AdminRevenueV2 {
  window: AdminWindow;
  // Trends are withheld until the aggregate source proves bucket and timezone.
  bucket?: "day" | "week" | "month";
  time_zone?: "Asia/Ho_Chi_Minh";
  transactions: number | null;
  pending: number | null;
  failed: number | null;
  cancelled: number | null;
  expired: number | null;
  paid_count: number | null;
  paid_revenue_vnd: MeasuredValue;
  aov_vnd: MeasuredValue;
  mrr: MeasuredValue;
  arr: MeasuredValue;
  refunds: MeasuredValue;
  series: { at: string; paid_count: number | null; revenue_vnd: number | null }[];
  by_plan: { id: string; paid_count: number; revenue_vnd: number }[];
  by_merchant: { id: string; paid_count: number; revenue_vnd: number }[];
  limit: number;
  offset: number;
}
export interface AdminMerchantsV2 {
  items: { id: string; name: string | null; created_at: string; customers: number }[];
  total: number;
  limit: number;
  offset: number;
}
export interface AdminAuditSecurityV2 {
  items: { route: string; outcome: string; events: number; last_recorded_at: string }[];
  last_recorded_at: string | null;
  total_events: number;
  limit: number;
  offset: number;
}

const uuidRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const phoneRE = /^\+[1-9][0-9]{7,14}$/;
const consentValues = new Set(["unknown", "opted_in", "opted_out"]);
function validDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function nonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
function nonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function adminWindow(value: unknown): value is AdminWindow {
  return (
    record(value) &&
    validDate(value.from) &&
    validDate(value.to) &&
    Date.parse(value.to) > Date.parse(value.from)
  );
}
function nullableDate(value: unknown): value is string | null {
  return value === null || validDate(value);
}
function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
function measuredValue(value: unknown): value is MeasuredValue {
  if (
    !record(value) ||
    !["available", "unknown", "unsupported", "unavailable"].includes(String(value.availability))
  )
    return false;
  if (value.reason !== undefined && typeof value.reason !== "string") return false;
  return value.availability === "available" ? nonNegativeNumber(value.value) : value.value === null;
}
function timestampValue(value: unknown): value is TimestampValue {
  if (
    !record(value) ||
    !["available", "unknown", "unsupported", "unavailable"].includes(String(value.availability))
  )
    return false;
  if (value.reason !== undefined && typeof value.reason !== "string") return false;
  return value.availability === "available" ? validDate(value.value) : value.value === null;
}
function subscriptionV2(value: unknown): value is CustomerSubscriptionV2 {
  return (
    record(value) &&
    uuidRE.test(String(value.tenant_id)) &&
    uuidRE.test(String(value.plan_id)) &&
    typeof value.plan_code === "string" &&
    typeof value.plan_name === "string" &&
    typeof value.status === "string" &&
    nullableDate(value.current_period_start) &&
    nullableDate(value.current_period_end)
  );
}
function workspaceV2(value: unknown): value is CustomerWorkspaceV2 {
  return (
    record(value) &&
    uuidRE.test(String(value.id)) &&
    typeof value.name === "string" &&
    typeof value.role === "string" &&
    validDate(value.joined_at) &&
    Array.isArray(value.subscriptions) &&
    value.subscriptions.length <= 100 &&
    value.subscriptions.every(subscriptionV2)
  );
}
function customerV2(value: unknown): value is AdminCustomerV2 {
  return (
    record(value) &&
    uuidRE.test(String(value.id)) &&
    nullableString(value.name) &&
    typeof value.email === "string" &&
    value.email.length > 2 &&
    value.email.length <= 320 &&
    typeof value.active === "boolean" &&
    validDate(value.signup_at) &&
    (value.phone === null || (typeof value.phone === "string" && phoneRE.test(value.phone))) &&
    nullableDate(value.phone_verified_at) &&
    consentValues.has(String(value.email_consent)) &&
    consentValues.has(String(value.phone_consent)) &&
    nullableDate(value.consent_updated_at) &&
    nullableDate(value.last_paid_at) &&
    Array.isArray(value.workspaces) &&
    value.workspaces.length <= 100 &&
    value.workspaces.every(workspaceV2) &&
    typeof value.workspaces_has_more === "boolean" &&
    typeof value.subscriptions_has_more === "boolean" &&
    timestampValue(value.last_activity) &&
    record(value.auth_provider) &&
    typeof value.auth_provider.availability === "string" &&
    typeof value.auth_provider.reason === "string"
  );
}
function paged(limit: unknown, offset: unknown) {
  return (
    nonNegativeInteger(offset) &&
    nonNegativeInteger(limit) &&
    limit >= 1 &&
    limit <= 100 &&
    offset <= 10000
  );
}

export function parseAdminOverview(value: unknown): AdminOverviewV2 {
  if (
    !record(value) ||
    !adminWindow(value.window) ||
    !["day", "week", "month"].includes(String(value.bucket))
  )
    throw new Error("INVALID_RESPONSE");
  for (const key of [
    "registered_users",
    "new_users",
    "total_workspaces",
    "new_workspaces",
    "active_users",
    "inactive_users",
    "customers_with_workspace",
    "customers_with_phone",
    "survey_email_eligible",
    "survey_phone_eligible",
  ])
    if (!nonNegativeInteger(value[key])) throw new Error("INVALID_RESPONSE");
  if (
    !Array.isArray(value.signup_series) ||
    value.signup_series.length > 367 ||
    !value.signup_series.every(
      (item) => record(item) && validDate(item.at) && nonNegativeInteger(item.users),
    )
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AdminOverviewV2;
}
export function parseAdminUsers(value: unknown): AdminUsersV2 {
  if (
    !record(value) ||
    !Array.isArray(value.items) ||
    value.items.length > 100 ||
    !value.items.every(customerV2) ||
    !nonNegativeInteger(value.total) ||
    !paged(value.limit, value.offset) ||
    value.items.length > Number(value.limit)
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AdminUsersV2;
}
export function parseAdminRevenue(value: unknown): AdminRevenueV2 {
  if (!record(value) || !adminWindow(value.window) || !paged(value.limit, value.offset))
    throw new Error("INVALID_RESPONSE");
  for (const key of ["transactions", "pending", "failed", "cancelled", "expired", "paid_count"])
    if (value[key] !== null && !nonNegativeInteger(value[key])) throw new Error("INVALID_RESPONSE");
  for (const key of ["paid_revenue_vnd", "aov_vnd", "mrr", "arr", "refunds"])
    if (!measuredValue(value[key])) throw new Error("INVALID_RESPONSE");
  const seriesOK =
    Array.isArray(value.series) &&
    value.series.length <= 367 &&
    value.series.every(
      (item) =>
        record(item) &&
        validDate(item.at) &&
        (item.paid_count === null || nonNegativeInteger(item.paid_count)) &&
        (item.revenue_vnd === null || nonNegativeNumber(item.revenue_vnd)),
    );
  const groupsOK = (items: unknown) =>
    Array.isArray(items) &&
    items.length <= 100 &&
    items.every(
      (item) =>
        record(item) &&
        typeof item.id === "string" &&
        item.id.length > 0 &&
        nonNegativeInteger(item.paid_count) &&
        nonNegativeNumber(item.revenue_vnd),
    );
  if (!seriesOK || !groupsOK(value.by_plan) || !groupsOK(value.by_merchant))
    throw new Error("INVALID_RESPONSE");
  if (value.bucket !== undefined && !["day", "week", "month"].includes(String(value.bucket)))
    throw new Error("INVALID_RESPONSE");
  if (value.time_zone !== undefined && value.time_zone !== "Asia/Ho_Chi_Minh")
    throw new Error("INVALID_RESPONSE");
  return {
    ...value,
    series: value.bucket && value.time_zone ? value.series : [],
  } as unknown as AdminRevenueV2;
}
export function parseAdminMerchants(value: unknown): AdminMerchantsV2 {
  if (
    !record(value) ||
    !paged(value.limit, value.offset) ||
    !nonNegativeInteger(value.total) ||
    !Array.isArray(value.items) ||
    value.items.length > Number(value.limit) ||
    !value.items.every(
      (item) =>
        record(item) &&
        uuidRE.test(String(item.id)) &&
        nullableString(item.name) &&
        validDate(item.created_at) &&
        nonNegativeInteger(item.customers),
    )
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AdminMerchantsV2;
}
export function parseAuditSecurity(value: unknown): AdminAuditSecurityV2 {
  if (
    !record(value) ||
    !paged(value.limit, value.offset) ||
    !nonNegativeInteger(value.total_events) ||
    !nullableDate(value.last_recorded_at) ||
    !Array.isArray(value.items) ||
    value.items.length > Number(value.limit) ||
    !value.items.every(
      (item) =>
        record(item) &&
        typeof item.route === "string" &&
        typeof item.outcome === "string" &&
        nonNegativeInteger(item.events) &&
        validDate(item.last_recorded_at),
    )
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AdminAuditSecurityV2;
}

export interface AnalyticsBreakdownV2 {
  key: string;
  events: number;
}
export interface AnalyticsRankingV2 {
  availability: AnalyticsAvailability;
  items: AnalyticsBreakdownV2[];
  reason?: string;
}
export interface AnalyticsRetentionV2 {
  availability: AnalyticsAvailability;
  cohort_users: number | null;
  returning_users: number | null;
  rate: number | null;
  reason?: string;
}
export interface AnalyticsSurfaceReportV2 {
  bucket: "day" | "week" | "month" | "year";
  summary: {
    surface: "website" | "studio";
    from: string;
    to: string;
    now: string;
    users: MeasuredValue;
    sessions: MeasuredValue;
    sessions_per_user: MeasuredValue;
    average_engaged_seconds: MeasuredValue;
    active_now: MeasuredValue;
    active_30m: MeasuredValue;
    dau: MeasuredValue;
    wau: MeasuredValue;
    mau: MeasuredValue;
    top_routes: AnalyticsRankingV2;
    top_features: AnalyticsRankingV2;
    retention_d7: AnalyticsRetentionV2;
  };
  series: {
    availability: AnalyticsAvailability;
    bucket: "day" | "week" | "month" | "year";
    points: { timestamp: string; users: number; sessions: number; events: number }[];
    reason?: string;
  };
}
export interface AnalyticsRealtimeV2 {
  now: string;
  website_active_5m: MeasuredValue;
  website_active_30m: MeasuredValue;
  studio_online_2m: MeasuredValue;
}
export interface AnalyticsGeographyV2 {
  website: AnalyticsGeographySurfaceV2;
  studio: AnalyticsGeographySurfaceV2;
}
export interface AnalyticsGeographySurfaceV2 {
  surface: "website" | "studio";
  from: string;
  to: string;
  availability: AnalyticsAvailability;
  coverage_scope: string;
  history_availability: string;
  total_events: number | null;
  covered_events: number | null;
  unknown_events: number | null;
  region_coverage_percent: MeasuredValue;
  regions: {
    country_code: string;
    region_code: string;
    region_name?: string;
    accuracy_class: string;
    events: number;
  }[];
}
export interface AnalyticsQualitySurfaceV2 {
  surface: "website" | "studio";
  from: string;
  to: string;
  coverage_scope: string;
  latest_ingested_event_at: TimestampValue;
  latest_occurred_event_at: TimestampValue;
  source_freshness_seconds: MeasuredValue;
  average_ingestion_lag_seconds: MeasuredValue;
  heartbeat_producer_available: MeasuredValue;
  region_coverage_percent: MeasuredValue;
  consented_event_coverage: MeasuredValue;
  duplicate_events: MeasuredValue;
  rejected_events: MeasuredValue;
}
export interface AnalyticsDataQualityV2 {
  website: AnalyticsQualitySurfaceV2;
  studio: AnalyticsQualitySurfaceV2;
}

function parseAnalyticsRanking(value: unknown): AnalyticsRankingV2 | null {
  if (
    !record(value) ||
    !["available", "unknown", "unsupported", "unavailable"].includes(String(value.availability)) ||
    (value.reason !== undefined && typeof value.reason !== "string")
  )
    return null;
  const rawItems = value.items === null ? [] : value.items;
  if (
    !Array.isArray(rawItems) ||
    rawItems.length > 100 ||
    !rawItems.every(
      (item) =>
        record(item) &&
        typeof item.key === "string" &&
        item.key.length > 0 &&
        item.key.length <= 256 &&
        nonNegativeInteger(item.events),
    ) ||
    (value.availability !== "available" && rawItems.length > 0)
  )
    return null;
  return {
    availability: value.availability as AnalyticsAvailability,
    items: rawItems as AnalyticsBreakdownV2[],
    ...(typeof value.reason === "string" ? { reason: value.reason } : {}),
  };
}
function parseAnalyticsRetention(value: unknown): AnalyticsRetentionV2 | null {
  if (
    !record(value) ||
    !["available", "unknown", "unsupported", "unavailable"].includes(String(value.availability)) ||
    (value.reason !== undefined && typeof value.reason !== "string")
  )
    return null;
  if (value.availability !== "available") {
    if (value.cohort_users !== null || value.returning_users !== null || value.rate !== null)
      return null;
  } else {
    if (
      !nonNegativeInteger(value.cohort_users) ||
      !nonNegativeInteger(value.returning_users) ||
      Number(value.returning_users) > Number(value.cohort_users)
    )
      return null;
    if (Number(value.cohort_users) === 0) {
      if (Number(value.returning_users) !== 0 || value.rate !== null) return null;
    } else if (!nonNegativeNumber(value.rate) || Number(value.rate) > 1) return null;
  }
  return value as unknown as AnalyticsRetentionV2;
}
function parseAnalyticsSurface(
  value: unknown,
  expected: "website" | "studio",
): AnalyticsSurfaceReportV2 | null {
  if (
    !record(value) ||
    !["day", "week", "month", "year"].includes(String(value.bucket)) ||
    !record(value.summary) ||
    !record(value.series)
  )
    return null;
  const summary = value.summary;
  if (
    summary.surface !== expected ||
    !validDate(summary.from) ||
    !validDate(summary.to) ||
    !validDate(summary.now) ||
    Date.parse(String(summary.to)) <= Date.parse(String(summary.from))
  )
    return null;
  for (const key of [
    "users",
    "sessions",
    "sessions_per_user",
    "average_engaged_seconds",
    "active_now",
    "active_30m",
    "dau",
    "wau",
    "mau",
  ])
    if (!measuredValue(summary[key])) return null;
  const topRoutes = parseAnalyticsRanking(summary.top_routes);
  const topFeatures = parseAnalyticsRanking(summary.top_features);
  const retention = parseAnalyticsRetention(summary.retention_d7);
  if (!topRoutes || !topFeatures || !retention) return null;
  const rawPoints = value.series.points === null ? [] : value.series.points;
  if (
    !["available", "unknown", "unsupported", "unavailable"].includes(
      String(value.series.availability),
    ) ||
    value.series.bucket !== value.bucket ||
    (value.series.reason !== undefined && typeof value.series.reason !== "string") ||
    !Array.isArray(rawPoints) ||
    rawPoints.length > 367 ||
    !rawPoints.every(
      (point) =>
        record(point) &&
        validDate(point.timestamp) &&
        nonNegativeInteger(point.users) &&
        nonNegativeInteger(point.sessions) &&
        nonNegativeInteger(point.events),
    ) ||
    (value.series.availability !== "available" && rawPoints.length !== 0)
  )
    return null;
  return {
    ...value,
    summary: {
      ...summary,
      top_routes: topRoutes,
      top_features: topFeatures,
      retention_d7: retention,
    },
    series: { ...value.series, points: rawPoints },
  } as unknown as AnalyticsSurfaceReportV2;
}
export function parseWebAnalytics(value: unknown): AnalyticsSurfaceReportV2 {
  const parsed = parseAnalyticsSurface(value, "website");
  if (!parsed) throw new Error("INVALID_RESPONSE");
  return parsed;
}
export function parseStudioAnalytics(value: unknown): AnalyticsSurfaceReportV2 {
  const parsed = parseAnalyticsSurface(value, "studio");
  if (!parsed) throw new Error("INVALID_RESPONSE");
  return parsed;
}
export function parseRealtime(value: unknown): AnalyticsRealtimeV2 {
  if (
    !record(value) ||
    !validDate(value.now) ||
    !measuredValue(value.website_active_5m) ||
    !measuredValue(value.website_active_30m) ||
    !measuredValue(value.studio_online_2m)
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AnalyticsRealtimeV2;
}
function parseGeoSurface(
  value: unknown,
  expected: "website" | "studio",
): AnalyticsGeographySurfaceV2 | null {
  const nullableCount = (v: unknown) => v === null || nonNegativeInteger(v);
  if (!record(value)) return null;
  const regions = value.regions === null ? [] : value.regions;
  if (
    value.surface !== expected ||
    !validDate(value.from) ||
    !validDate(value.to) ||
    Date.parse(String(value.to)) <= Date.parse(String(value.from)) ||
    !["available", "unknown", "unsupported", "unavailable"].includes(String(value.availability)) ||
    !["available", "unknown", "unsupported", "unavailable"].includes(
      String(value.history_availability),
    ) ||
    typeof value.coverage_scope !== "string" ||
    !nullableCount(value.total_events) ||
    !nullableCount(value.covered_events) ||
    !nullableCount(value.unknown_events) ||
    !measuredValue(value.region_coverage_percent) ||
    !Array.isArray(regions) ||
    regions.length > 20 ||
    !regions.every(
      (region) =>
        record(region) &&
        typeof region.country_code === "string" &&
        region.country_code.length <= 7 &&
        typeof region.region_code === "string" &&
        region.region_code.length <= 16 &&
        (region.region_name === undefined ||
          (typeof region.region_name === "string" && region.region_name.length <= 120)) &&
        typeof region.accuracy_class === "string" &&
        region.accuracy_class.length <= 16 &&
        nonNegativeInteger(region.events),
    )
  )
    return null;
  if (
    value.total_events !== null &&
    value.covered_events !== null &&
    Number(value.covered_events) > Number(value.total_events)
  )
    return null;
  return { ...value, regions } as unknown as AnalyticsGeographySurfaceV2;
}
export function parseGeography(value: unknown): AnalyticsGeographyV2 {
  if (!record(value)) throw new Error("INVALID_RESPONSE");
  const website = parseGeoSurface(value.website, "website");
  const studio = parseGeoSurface(value.studio, "studio");
  if (!website || !studio) throw new Error("INVALID_RESPONSE");
  return { website, studio };
}
function qualitySurface(
  value: unknown,
  expected: "website" | "studio",
): value is AnalyticsQualitySurfaceV2 {
  if (
    !record(value) ||
    value.surface !== expected ||
    !validDate(value.from) ||
    !validDate(value.to) ||
    Date.parse(String(value.to)) <= Date.parse(String(value.from)) ||
    typeof value.coverage_scope !== "string" ||
    !timestampValue(value.latest_ingested_event_at) ||
    !timestampValue(value.latest_occurred_event_at)
  )
    return false;
  return [
    "source_freshness_seconds",
    "average_ingestion_lag_seconds",
    "heartbeat_producer_available",
    "region_coverage_percent",
    "consented_event_coverage",
    "duplicate_events",
    "rejected_events",
  ].every((key) => measuredValue(value[key]));
}
export function parseDataQuality(value: unknown): AnalyticsDataQualityV2 {
  if (
    !record(value) ||
    !qualitySurface(value.website, "website") ||
    !qualitySurface(value.studio, "studio")
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AnalyticsDataQualityV2;
}

export interface FeedbackSummaryV2 {
  availability: "available" | "unknown";
  reason?: string;
  window: AdminWindow;
  bucket: "day" | "week" | "month" | "year";
  submissions: number | null;
  unique_customers: number | null;
  average_rating: number | null;
  rating_distribution: { rating: number; count: number }[];
  category_distribution: { key: string; count: number }[];
  source_distribution: { key: string; count: number }[];
  follow_up_allowed: number | null;
  new_unresolved: number | null;
  trend: { at: string; count: number }[];
}
export interface FeedbackItemV2 {
  id: string;
  submitted_at: string;
  category: string;
  rating: number | null;
  message: string;
  allow_follow_up: boolean;
  status: string;
  source: string;
  customer_id: string;
  customer_name: string | null;
  email: string;
  phone: string | null;
  workspace_id: string;
  workspace_name: string | null;
  plan_summary: CustomerSubscriptionV2[];
}
export interface FeedbackPageV2 {
  availability: "available" | "unknown";
  reason?: string;
  items: FeedbackItemV2[];
  total: number | null;
  limit: number;
  offset: number;
  has_more: boolean;
}
export interface SurveyContactV2 {
  user_id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  signup_at: string;
  consent_updated_at: string | null;
  current_subscriptions: CustomerSubscriptionV2[];
  last_paid_at: string | null;
}
export interface SurveyContactsV2 {
  availability: "available" | "unknown";
  reason?: string;
  window: AdminWindow;
  channel: "email" | "phone";
  cohort: "feedback_followup" | "low_rating" | "active_studio" | "new_customer" | "paying_customer";
  items: SurveyContactV2[];
  limit: number;
  offset: number;
  evaluated_candidates: number;
  has_more_candidates: boolean;
}
const feedbackCategoriesV2 = new Set([
  "product",
  "livestream",
  "ai_quality",
  "billing",
  "usability",
  "support",
  "other",
]);
function distribution(value: unknown): value is { key: string; count: number }[] {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (item) =>
        record(item) &&
        typeof item.key === "string" &&
        item.key.length <= 120 &&
        nonNegativeInteger(item.count),
    )
  );
}
export function parseFeedbackSummary(value: unknown): FeedbackSummaryV2 {
  if (
    !record(value) ||
    !["available", "unknown"].includes(String(value.availability)) ||
    (value.reason !== undefined && typeof value.reason !== "string") ||
    !adminWindow(value.window) ||
    !["day", "week", "month", "year"].includes(String(value.bucket)) ||
    !Array.isArray(value.rating_distribution) ||
    value.rating_distribution.length > 5 ||
    !value.rating_distribution.every(
      (item) =>
        record(item) &&
        nonNegativeInteger(item.count) &&
        nonNegativeInteger(item.rating) &&
        item.rating >= 1 &&
        item.rating <= 5,
    ) ||
    !distribution(value.category_distribution) ||
    !distribution(value.source_distribution) ||
    !Array.isArray(value.trend) ||
    value.trend.length > 400 ||
    !value.trend.every(
      (item) => record(item) && validDate(item.at) && nonNegativeInteger(item.count),
    )
  )
    throw new Error("INVALID_RESPONSE");
  if (value.availability === "available") {
    if (
      !nonNegativeInteger(value.submissions) ||
      !nonNegativeInteger(value.unique_customers) ||
      !nonNegativeInteger(value.follow_up_allowed) ||
      !nonNegativeInteger(value.new_unresolved) ||
      !(
        value.average_rating === null ||
        (nonNegativeNumber(value.average_rating) &&
          Number(value.average_rating) >= 1 &&
          Number(value.average_rating) <= 5)
      )
    )
      throw new Error("INVALID_RESPONSE");
  } else if (
    value.submissions !== null ||
    value.unique_customers !== null ||
    value.average_rating !== null ||
    value.follow_up_allowed !== null ||
    value.new_unresolved !== null
  ) {
    throw new Error("INVALID_RESPONSE");
  }
  return value as unknown as FeedbackSummaryV2;
}
function feedbackItem(value: unknown): value is FeedbackItemV2 {
  return (
    record(value) &&
    uuidRE.test(String(value.id)) &&
    validDate(value.submitted_at) &&
    feedbackCategoriesV2.has(String(value.category)) &&
    (value.rating === null ||
      (nonNegativeInteger(value.rating) && value.rating >= 1 && value.rating <= 5)) &&
    typeof value.message === "string" &&
    [...value.message].length >= 2 &&
    [...value.message].length <= 4000 &&
    typeof value.allow_follow_up === "boolean" &&
    typeof value.status === "string" &&
    typeof value.source === "string" &&
    uuidRE.test(String(value.customer_id)) &&
    nullableString(value.customer_name) &&
    typeof value.email === "string" &&
    value.email.length > 2 &&
    value.email.length <= 320 &&
    (value.phone === null || (typeof value.phone === "string" && phoneRE.test(value.phone))) &&
    uuidRE.test(String(value.workspace_id)) &&
    nullableString(value.workspace_name) &&
    Array.isArray(value.plan_summary) &&
    value.plan_summary.length <= 100 &&
    value.plan_summary.every(subscriptionV2)
  );
}
export function parseFeedbackPage(value: unknown): FeedbackPageV2 {
  if (
    !record(value) ||
    !["available", "unknown"].includes(String(value.availability)) ||
    (value.reason !== undefined && typeof value.reason !== "string") ||
    !paged(value.limit, value.offset) ||
    typeof value.has_more !== "boolean" ||
    !Array.isArray(value.items) ||
    value.items.length > Number(value.limit) ||
    !value.items.every(feedbackItem) ||
    !(value.total === null || nonNegativeInteger(value.total))
  )
    throw new Error("INVALID_RESPONSE");
  if (value.availability !== "available" && (value.items.length !== 0 || value.total !== null))
    throw new Error("INVALID_RESPONSE");
  return value as unknown as FeedbackPageV2;
}
function surveyContact(value: unknown, channel: "email" | "phone"): value is SurveyContactV2 {
  if (
    !record(value) ||
    !uuidRE.test(String(value.user_id)) ||
    !nullableString(value.name) ||
    !nullableString(value.email) ||
    !nullableString(value.phone) ||
    !validDate(value.signup_at) ||
    !nullableDate(value.consent_updated_at) ||
    !nullableDate(value.last_paid_at) ||
    !Array.isArray(value.current_subscriptions) ||
    value.current_subscriptions.length > 100 ||
    !value.current_subscriptions.every(subscriptionV2)
  )
    return false;
  if (channel === "email")
    return (
      typeof value.email === "string" &&
      value.email.length > 2 &&
      value.email.length <= 320 &&
      value.phone === null
    );
  return value.email === null && typeof value.phone === "string" && phoneRE.test(value.phone);
}
export function parseSurveyContacts(value: unknown): SurveyContactsV2 {
  if (
    !record(value) ||
    !["available", "unknown"].includes(String(value.availability)) ||
    (value.reason !== undefined && typeof value.reason !== "string") ||
    !adminWindow(value.window) ||
    !["email", "phone"].includes(String(value.channel)) ||
    ![
      "feedback_followup",
      "low_rating",
      "active_studio",
      "new_customer",
      "paying_customer",
    ].includes(String(value.cohort)) ||
    !paged(value.limit, value.offset) ||
    !nonNegativeInteger(value.evaluated_candidates) ||
    typeof value.has_more_candidates !== "boolean" ||
    !Array.isArray(value.items) ||
    value.items.length > Number(value.limit)
  )
    throw new Error("INVALID_RESPONSE");
  const channel = value.channel as "email" | "phone";
  if (!value.items.every((item) => surveyContact(item, channel)))
    throw new Error("INVALID_RESPONSE");
  if (value.availability !== "available" && value.items.length !== 0)
    throw new Error("INVALID_RESPONSE");
  return value as unknown as SurveyContactsV2;
}
