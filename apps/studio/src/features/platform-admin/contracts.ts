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

function oneOf(value: unknown, choices: readonly string[]): value is string {
  return typeof value === "string" && choices.includes(value);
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
    oneOf(value.unit, ["count", "ms", "minutes", "USD/minute", "USD", "percent"]) &&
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
      : oneOf(value.availability, ["unknown", "unsupported"]) && value.value === null) &&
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
    !oneOf(value.measurement_scope, ["local", "dev", "real"]) ||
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
// Only this business timestamp can carry a measured absence.
export type LastActivityValue =
  | { availability: "available"; value: string; reason?: string }
  | { availability: "available"; value: null; reason: "no_product_activity_in_window" }
  | { availability: "unknown" | "unsupported"; value: null; reason?: string };
export interface BusinessMeasuredValue {
  availability: Availability;
  value: number | null;
  reason: string;
}
export interface BusinessRateValue extends BusinessMeasuredValue {
  numerator: number | null;
  denominator: number | null;
}
export interface SignupPaymentFunnelV2 {
  id: "signup_to_first_paid_30d";
  availability: Availability;
  reason: string;
  window: AdminWindow;
  observed_at: string;
  bucket: "day" | "week" | "month" | "year";
  time_zone: "Asia/Ho_Chi_Minh";
  identity: "canonical_user_id_not_website_session_or_workspace";
  conversion_window_seconds: 2592000;
  followup_policy: "only_signups_with_complete_30_day_followup_before_window_end_in_denominator";
  steps: { id: "signup" | "first_paid"; count: number; conversion_rate: BusinessRateValue }[];
  overall_conversion: BusinessRateValue;
  drop_off_count: BusinessMeasuredValue;
  drop_off_rate: BusinessRateValue;
  largest_drop_off: {
    from_step: "signup";
    to_step: "first_paid";
    count: number;
    rate: BusinessRateValue;
  } | null;
  maturing_signups: BusinessMeasuredValue;
  p50_time_to_convert_seconds: BusinessMeasuredValue;
  series: {
    at: string;
    eligible_signups: number;
    converted: number;
    maturing_signups: number;
    conversion_rate: BusinessRateValue;
  }[];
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
  email_masked: string | null;
  active: boolean;
  signup_at: string;
  phone_masked: string | null;
  phone_verified_at: string | null;
  email_consent: "unknown" | "opted_in" | "opted_out";
  phone_consent: "unknown" | "opted_in" | "opted_out";
  consent_updated_at: string | null;
  last_paid_at: string | null;
  workspaces: CustomerWorkspaceV2[];
  workspaces_has_more: boolean;
  subscriptions_has_more: boolean;
  last_activity: LastActivityValue;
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
  bucket: "day" | "week" | "month" | "year";
  observed_at: string;
  time_zone: "Asia/Ho_Chi_Minh";
  account_state_semantics: "current_account_flags_not_product_activity_or_historical_account_state";
  signup_payment_funnel: SignupPaymentFunnelV2;
  /** Added by API #173; absent on older API deployments (render "Chưa có dữ liệu"). */
  live_sessions_now?: MeasuredValue;
}
/** `label` is the readable name when the id is opaque (the plan code for a plan group). */
export interface RevenueGroupV2 {
  id: string;
  label?: string | null;
  paid_count: number;
  revenue_vnd: number;
}

export interface AdminRevenueV2 {
  window: AdminWindow;
  transactions: number;
  pending: number;
  failed: number;
  cancelled: number;
  expired: number;
  paid_count: number;
  paid_revenue_vnd: BusinessMeasuredValue;
  aov_vnd: BusinessMeasuredValue;
  mrr: BusinessMeasuredValue;
  arr: BusinessMeasuredValue;
  refunds: BusinessMeasuredValue;
  series: { at: string; paid_count: number; revenue_vnd: number }[];
  by_plan: RevenueGroupV2[];
  by_merchant: RevenueGroupV2[];
  by_provider?: RevenueGroupV2[];
  /** Plans vs credit top-ups, from the product kind frozen on each order. */
  by_kind?: RevenueGroupV2[];
  payment_operations?: {
    unsettled_orders: number;
    credit_grant_pending: number;
    credit_grant_failed: number;
    paid_after_expiry: number;
    reconciled_orders: number;
  };
  limit: number;
  offset: number;
  bucket: "day" | "week" | "month" | "year";
  observed_at: string;
  time_zone: "Asia/Ho_Chi_Minh";
  transaction_status_semantics: "current_recorded_status_of_orders_created_in_window_not_historical_status_or_provider_attempts";
  payment_success_rate: BusinessRateValue;
  first_time_payers: BusinessMeasuredValue;
  previous_period: {
    window: AdminWindow;
    paid_revenue_vnd: BusinessMeasuredValue;
    delta_vnd: BusinessMeasuredValue;
    delta_percent: BusinessMeasuredValue;
  };
}
export type RevenueOrderStatus = "" | "paid" | "pending" | "failed" | "cancelled" | "expired";
export type RevenueCreditGrantStatus = "" | "none" | "pending" | "granted" | "failed";
export interface AdminRevenueOrder {
  order_id: string;
  created_at: string;
  paid_at: string | null;
  status: Exclude<RevenueOrderStatus, "">;
  amount_vnd: number;
  currency: "VND";
  provider: "momo" | "payos";
  plan_code: string;
  product_kind: "plan" | "topup";
  credit_grant_status: Exclude<RevenueCreditGrantStatus, "">;
  /** Manual refund record: null/absent when none. A refunded order keeps status "paid". */
  refund_state?: "pending" | "refunded" | null;
  refund_amount_vnd?: number | null;
  paid_after_expiry: boolean;
  merchant_id: string;
  workspace_name: string | null;
  customer_email_masked: string | null;
}
export interface AdminRevenueOrdersV2 {
  window: AdminWindow;
  items: AdminRevenueOrder[];
  total: number;
  limit: number;
  offset: number;
  order_status: RevenueOrderStatus;
  credit_grant: RevenueCreditGrantStatus;
  plan_code?: string;
  product_kind?: "" | "plan" | "topup";
  time_zone: "Asia/Ho_Chi_Minh";
  observed_at: string;
  // Echo of the request basis. Required of a paid_at answer; a legacy created_at answer may omit it.
  time_basis?: "created_at" | "paid_at";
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
// a***@e***.test, ***@e***.test, a***@***.test or ***; +84***67 or ***
const maskedEmailForm =
  /^(?:[*]{3}|[^@\s*][*]{3})@(?:[*]{3}|[^@\s*][*]{3})(?:[.][^@\s*]+)?$|^[*]{3}$/;
const maskedPhoneForm = /^(?:[*]{3}|[+][0-9]{2}[*]{3}[0-9]{2})$/;
// Default Admin readers accept only masked contacts. Raw reveal is a separate contract.
function maskedContacts(value: Record<string, unknown>): boolean {
  const nullableMaskedText = (text: unknown, form: RegExp) =>
    text === null || (typeof text === "string" && form.test(text));
  return (
    !("email" in value) &&
    !("phone" in value) &&
    nullableMaskedText(value.email_masked, maskedEmailForm) &&
    nullableMaskedText(value.phone_masked, maskedPhoneForm)
  );
}
const consentValues = new Set(["unknown", "opted_in", "opted_out"]);
export function isAdminTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    );
  if (!parts || !Number.isFinite(Date.parse(value))) return false;
  const [, y, m, d, h, min, sec, zh = "0", zm = "0"] = parts;
  const year = Number(y),
    month = Number(m),
    day = Number(d);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= days[month - 1] &&
    Number(h) < 24 &&
    Number(min) < 60 &&
    Number(sec) < 60 &&
    Number(zh) < 24 &&
    Number(zm) < 60
  );
}
const validDate = isAdminTimestamp;
// Date.parse loses submillisecond precision from the backend's RFC3339Nano clock.
export function adminTimestampNanos(value: string): bigint {
  const fraction = /\.(\d+)(?:Z|[+-]\d{2}:\d{2})$/.exec(value)?.[1] ?? "";
  const nanos = fraction.padEnd(9, "0");
  return BigInt(Date.parse(value) - Number(nanos.slice(0, 3))) * 1000000n + BigInt(nanos);
}
export function adminQueryTimestampNanos(value: string): bigint {
  const nanos = adminTimestampNanos(value);
  return nanos - (((nanos % 1000n) + 1000n) % 1000n);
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
    adminTimestampNanos(value.to) > adminTimestampNanos(value.from)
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
    !oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable"])
  )
    return false;
  if (value.reason !== undefined && typeof value.reason !== "string") return false;
  return value.availability === "available" ? nonNegativeNumber(value.value) : value.value === null;
}
function timestampValue(value: unknown): value is TimestampValue {
  if (
    !record(value) ||
    !oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable"])
  )
    return false;
  if (value.reason !== undefined && typeof value.reason !== "string") return false;
  return value.availability === "available" ? validDate(value.value) : value.value === null;
}
function lastActivityValue(value: unknown): value is LastActivityValue {
  return (
    record(value) &&
    oneOf(value.availability, ["available", "unknown", "unsupported"]) &&
    (timestampValue(value) ||
      (value.availability === "available" &&
        value.value === null &&
        value.reason === "no_product_activity_in_window"))
  );
}
function businessMeasured(
  value: unknown,
  signed = false,
  count = false,
): value is BusinessMeasuredValue {
  if (
    !record(value) ||
    !oneOf(value.availability, ["available", "unknown", "unsupported"]) ||
    typeof value.reason !== "string"
  )
    return false;
  return value.availability === "available"
    ? typeof value.value === "number" &&
        Number.isFinite(value.value) &&
        (signed || value.value >= 0) &&
        (!count || Number.isSafeInteger(value.value))
    : value.value === null;
}
function businessRate(value: unknown): value is BusinessRateValue {
  if (!businessMeasured(value) || !record(value)) return false;
  if (value.numerator === null || value.denominator === null)
    return (
      value.numerator === null && value.denominator === null && value.availability !== "available"
    );
  if (
    !nonNegativeInteger(value.numerator) ||
    !nonNegativeInteger(value.denominator) ||
    value.numerator > value.denominator ||
    value.availability === "unsupported"
  )
    return false;
  if (value.denominator === 0) return value.availability === "unknown" && value.value === null;
  return (
    value.availability === "available" &&
    value.value !== null &&
    value.value <= 100 &&
    Math.abs(value.value - (100 * value.numerator) / value.denominator) <= 1e-9
  );
}
function sameAdminWindow(actual: AdminWindow, expected: AdminWindow) {
  return (
    adminTimestampNanos(actual.from) === adminTimestampNanos(expected.from) &&
    adminTimestampNanos(actual.to) === adminTimestampNanos(expected.to)
  );
}
function signupPaymentFunnel(
  value: unknown,
  overview: Record<string, unknown>,
): value is SignupPaymentFunnelV2 {
  if (
    !record(value) ||
    value.id !== "signup_to_first_paid_30d" ||
    !oneOf(value.availability, ["available", "unknown", "unsupported"]) ||
    typeof value.reason !== "string" ||
    !adminWindow(value.window) ||
    !sameAdminWindow(value.window, overview.window as AdminWindow) ||
    !validDate(value.observed_at) ||
    adminTimestampNanos(value.observed_at) !== adminTimestampNanos(String(overview.observed_at)) ||
    value.bucket !== overview.bucket ||
    value.time_zone !== "Asia/Ho_Chi_Minh" ||
    value.identity !== "canonical_user_id_not_website_session_or_workspace" ||
    value.conversion_window_seconds !== 2592000 ||
    value.followup_policy !==
      "only_signups_with_complete_30_day_followup_before_window_end_in_denominator" ||
    !businessRate(value.overall_conversion) ||
    !businessRate(value.drop_off_rate) ||
    !businessMeasured(value.drop_off_count, false, true) ||
    !businessMeasured(value.maturing_signups, false, true) ||
    !businessMeasured(value.p50_time_to_convert_seconds) ||
    !Array.isArray(value.steps) ||
    value.steps.length > 2 ||
    !Array.isArray(value.series) ||
    value.series.length > 367
  )
    return false;
  if (
    !value.steps.every(
      (step) =>
        record(step) &&
        oneOf(step.id, ["signup", "first_paid"]) &&
        nonNegativeInteger(step.count) &&
        businessRate(step.conversion_rate),
    ) ||
    !value.series.every(
      (point) =>
        record(point) &&
        validDate(point.at) &&
        nonNegativeInteger(point.eligible_signups) &&
        nonNegativeInteger(point.converted) &&
        point.converted <= point.eligible_signups &&
        nonNegativeInteger(point.maturing_signups) &&
        businessRate(point.conversion_rate) &&
        point.conversion_rate.numerator === point.converted &&
        point.conversion_rate.denominator === point.eligible_signups,
    )
  )
    return false;
  if (
    value.largest_drop_off !== null &&
    (!record(value.largest_drop_off) ||
      value.largest_drop_off.from_step !== "signup" ||
      value.largest_drop_off.to_step !== "first_paid" ||
      !nonNegativeInteger(value.largest_drop_off.count) ||
      !businessRate(value.largest_drop_off.rate))
  )
    return false;
  if (value.availability !== "available") {
    return (
      value.steps.length === 0 &&
      value.series.length === 0 &&
      value.largest_drop_off === null &&
      [
        value.overall_conversion,
        value.drop_off_rate,
        value.drop_off_count,
        value.maturing_signups,
        value.p50_time_to_convert_seconds,
      ].every((metric) => metric.availability === value.availability && metric.value === null)
    );
  }
  if (
    value.steps.length !== 2 ||
    value.steps[0].id !== "signup" ||
    value.steps[1].id !== "first_paid"
  )
    return false;
  const steps = value.steps as SignupPaymentFunnelV2["steps"];
  const eligible = steps[0].count,
    converted = steps[1].count,
    dropOff = eligible - converted;
  const rateMatches = (rate: BusinessRateValue, numerator: number) =>
    rate.numerator === numerator && rate.denominator === eligible;
  if (
    converted > eligible ||
    !rateMatches(steps[0].conversion_rate, eligible) ||
    !rateMatches(steps[1].conversion_rate, converted) ||
    !rateMatches(value.overall_conversion, converted) ||
    !rateMatches(value.drop_off_rate, dropOff) ||
    value.drop_off_count.availability !== "available" ||
    value.drop_off_count.value !== dropOff ||
    value.maturing_signups.availability !== "available"
  )
    return false;
  if (
    value.p50_time_to_convert_seconds.availability === "available" &&
    (converted === 0 || value.p50_time_to_convert_seconds.value! >= 2592000)
  )
    return false;
  if (dropOff === 0) return value.largest_drop_off === null;
  const largest = value.largest_drop_off as SignupPaymentFunnelV2["largest_drop_off"];
  return largest !== null && largest.count === dropOff && rateMatches(largest.rate, dropOff);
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
    maskedContacts(value) &&
    typeof value.active === "boolean" &&
    validDate(value.signup_at) &&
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
    lastActivityValue(value.last_activity) &&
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
    !oneOf(value.bucket, ["day", "week", "month", "year"]) ||
    !validDate(value.observed_at) ||
    value.time_zone !== "Asia/Ho_Chi_Minh" ||
    value.account_state_semantics !==
      "current_account_flags_not_product_activity_or_historical_account_state" ||
    !signupPaymentFunnel(value.signup_payment_funnel, value) ||
    (value.live_sessions_now !== undefined && !measuredValue(value.live_sessions_now))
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
export interface AdminCustomerDetailV2 {
  customer: AdminCustomerV2;
  population: string;
  account_state_updated_at: string;
  payments: {
    availability: string;
    population: string;
    transactions: number;
    paid_orders: number;
    paid_revenue_vnd: BusinessMeasuredValue;
  };
  livestreams: {
    tenant_id: string;
    availability: string;
    started_sessions: number;
    last_started_at: string | null;
  }[];
  usage: {
    availability: string;
    reason: string;
    active_in_window: boolean | null;
    window: AdminWindow;
  };
  support: {
    availability: string;
    inquiries: number;
    conversations: number;
    feedback: number;
    cases: { availability: string; reason: string };
  };
}
const detailAvailability = ["available", "unknown", "unsupported", "unavailable"];
export function parseAdminCustomerDetail(value: unknown): AdminCustomerDetailV2 {
  if (
    !record(value) ||
    !customerV2(value.customer) ||
    typeof value.population !== "string" ||
    !validDate(value.account_state_updated_at) ||
    !record(value.payments) ||
    !oneOf(value.payments.availability, detailAvailability) ||
    typeof value.payments.population !== "string" ||
    !nonNegativeInteger(value.payments.transactions) ||
    !nonNegativeInteger(value.payments.paid_orders) ||
    value.payments.paid_orders > value.payments.transactions ||
    !businessMeasured(value.payments.paid_revenue_vnd) ||
    !Array.isArray(value.livestreams) ||
    value.livestreams.length > 100 ||
    !value.livestreams.every(
      (item) =>
        record(item) &&
        uuidRE.test(String(item.tenant_id)) &&
        oneOf(item.availability, detailAvailability) &&
        nonNegativeInteger(item.started_sessions) &&
        nullableDate(item.last_started_at),
    ) ||
    !record(value.usage) ||
    !oneOf(value.usage.availability, detailAvailability) ||
    typeof value.usage.reason !== "string" ||
    !(value.usage.active_in_window === null || typeof value.usage.active_in_window === "boolean") ||
    !adminWindow(value.usage.window) ||
    !record(value.support) ||
    !oneOf(value.support.availability, detailAvailability) ||
    !nonNegativeInteger(value.support.inquiries) ||
    !nonNegativeInteger(value.support.conversations) ||
    !nonNegativeInteger(value.support.feedback) ||
    !record(value.support.cases) ||
    typeof value.support.cases.availability !== "string" ||
    typeof value.support.cases.reason !== "string"
  )
    throw new Error("INVALID_RESPONSE");
  const detailCustomer = value.customer as AdminCustomerV2;
  if (
    (detailCustomer.email_masked !== null && !maskedEmailForm.test(detailCustomer.email_masked)) ||
    (detailCustomer.phone_masked !== null && !maskedPhoneForm.test(detailCustomer.phone_masked))
  )
    throw new Error("INVALID_RESPONSE");
  // Rebuild the customer from the known fields: nothing the API adds later reaches the panel unreviewed.
  const known = value.customer as AdminCustomerV2 & Record<string, unknown>;
  const customer: AdminCustomerV2 = {
    id: known.id,
    name: known.name,
    email_masked: known.email_masked,
    active: known.active,
    signup_at: known.signup_at,
    phone_masked: known.phone_masked,
    phone_verified_at: known.phone_verified_at,
    email_consent: known.email_consent,
    phone_consent: known.phone_consent,
    consent_updated_at: known.consent_updated_at,
    last_paid_at: known.last_paid_at,
    workspaces: known.workspaces,
    workspaces_has_more: known.workspaces_has_more,
    subscriptions_has_more: known.subscriptions_has_more,
    last_activity: known.last_activity,
    auth_provider: known.auth_provider,
  };
  return { ...(value as unknown as AdminCustomerDetailV2), customer };
}
export const contactRevealFields = ["email", "phone"] as const;
export const contactRevealPurposes = [
  "customer_support",
  "account_security",
  "billing_support",
  "compliance",
] as const;
export interface ContactRevealInput {
  field: (typeof contactRevealFields)[number];
  purpose: (typeof contactRevealPurposes)[number];
  case_id?: string;
}
export interface ContactRevealResult {
  disclosure_id: string;
  customer_id: string;
  field: ContactRevealInput["field"];
  value: string;
  disclosed_at: string;
}
// Returns only the request keys; anything unexpected fails before a request is sent.
export function parseContactRevealInput(value: unknown): ContactRevealInput {
  if (
    !record(value) ||
    Object.keys(value).some((k) => !["field", "purpose", "case_id"].includes(k)) ||
    !oneOf(value.field, contactRevealFields) ||
    !oneOf(value.purpose, contactRevealPurposes) ||
    (value.case_id !== undefined && !uuidRE.test(String(value.case_id)))
  )
    throw new Error("INVALID_REVEAL_REQUEST");
  return {
    field: value.field as ContactRevealInput["field"],
    purpose: value.purpose as ContactRevealInput["purpose"],
    ...(value.case_id !== undefined ? { case_id: String(value.case_id).toLowerCase() } : {}),
  };
}
export function parseContactRevealResult(value: unknown): ContactRevealResult {
  if (
    !record(value) ||
    !uuidRE.test(String(value.disclosure_id)) ||
    !uuidRE.test(String(value.customer_id)) ||
    !oneOf(value.field, contactRevealFields) ||
    typeof value.value !== "string" ||
    value.value.length < 1 ||
    value.value.length > 320 ||
    !validDate(value.disclosed_at)
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as ContactRevealResult;
}
export function parseAdminRevenue(value: unknown): AdminRevenueV2 {
  if (
    !record(value) ||
    !adminWindow(value.window) ||
    !paged(value.limit, value.offset) ||
    !oneOf(value.bucket, ["day", "week", "month", "year"]) ||
    !validDate(value.observed_at) ||
    value.time_zone !== "Asia/Ho_Chi_Minh" ||
    value.transaction_status_semantics !==
      "current_recorded_status_of_orders_created_in_window_not_historical_status_or_provider_attempts" ||
    !businessRate(value.payment_success_rate) ||
    !businessMeasured(value.first_time_payers, false, true) ||
    !record(value.previous_period) ||
    !adminWindow(value.previous_period.window) ||
    adminTimestampNanos(value.previous_period.window.to) !==
      adminTimestampNanos(value.window.from) ||
    adminTimestampNanos(value.previous_period.window.to) -
      adminTimestampNanos(value.previous_period.window.from) !==
      adminTimestampNanos(value.window.to) - adminTimestampNanos(value.window.from) ||
    !businessMeasured(value.previous_period.paid_revenue_vnd) ||
    !businessMeasured(value.previous_period.delta_vnd, true) ||
    !businessMeasured(value.previous_period.delta_percent, true)
  )
    throw new Error("INVALID_RESPONSE");
  for (const key of ["transactions", "pending", "failed", "cancelled", "expired", "paid_count"])
    if (!nonNegativeInteger(value[key])) throw new Error("INVALID_RESPONSE");
  // Created-order status rate and paid-time revenue/count use different clocks.
  if (value.payment_success_rate.denominator !== value.transactions)
    throw new Error("INVALID_RESPONSE");
  for (const key of ["paid_revenue_vnd", "aov_vnd", "mrr", "arr", "refunds"])
    if (
      !businessMeasured(value[key]) ||
      (["mrr", "arr"].includes(key) &&
        (value[key] as BusinessMeasuredValue).availability === "available")
    )
      throw new Error("INVALID_RESPONSE");
  // Refunds are a measured whole-VND total of the paid-order cohort (completed refund records);
  // unknown/unsupported covers legacy producers. Never a fractional or negative amount.
  const refunds = value.refunds as BusinessMeasuredValue;
  if (
    refunds.availability === "available" &&
    (!nonNegativeInteger(refunds.value) || !Number.isSafeInteger(refunds.value))
  )
    throw new Error("INVALID_RESPONSE");
  const seriesOK =
    Array.isArray(value.series) &&
    value.series.length <= 367 &&
    value.series.every(
      (item) =>
        record(item) &&
        validDate(item.at) &&
        nonNegativeInteger(item.paid_count) &&
        nonNegativeNumber(item.revenue_vnd),
    );
  const groupsOK = (items: unknown) =>
    Array.isArray(items) &&
    items.length <= 100 &&
    items.every(
      (item) =>
        record(item) &&
        typeof item.id === "string" &&
        item.id.length > 0 &&
        (item.label === undefined || item.label === null || typeof item.label === "string") &&
        nonNegativeInteger(item.paid_count) &&
        nonNegativeNumber(item.revenue_vnd),
    );
  if (!seriesOK || !groupsOK(value.by_plan) || !groupsOK(value.by_merchant))
    throw new Error("INVALID_RESPONSE");
  // Additive paired-release fields: absent means unavailable, never a measured zero.
  if (value.by_provider !== undefined && !groupsOK(value.by_provider))
    throw new Error("INVALID_RESPONSE");
  if (value.by_kind !== undefined && !groupsOK(value.by_kind)) throw new Error("INVALID_RESPONSE");
  if (
    value.payment_operations !== undefined &&
    (!record(value.payment_operations) ||
      [
        "unsettled_orders",
        "credit_grant_pending",
        "credit_grant_failed",
        "paid_after_expiry",
        "reconciled_orders",
      ].some(
        (k) =>
          !Number.isSafeInteger((value.payment_operations as Record<string, unknown>)[k]) ||
          Number((value.payment_operations as Record<string, unknown>)[k]) < 0,
      ))
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AdminRevenueV2;
}
export function parseAdminRevenueOrders(value: unknown): AdminRevenueOrdersV2 {
  const allowedRoot = new Set([
    "window",
    "items",
    "total",
    "limit",
    "offset",
    "order_status",
    "credit_grant",
    "time_zone",
    "observed_at",
    "plan_code",
    "product_kind",
    "time_basis",
  ]);
  // time_basis is echoed by APIs that support the paid-time list; a legacy created_at response omits it.
  const optionalRoot = new Set(["plan_code", "product_kind", "time_basis"]);
  const allowedOrder = new Set([
    "order_id",
    "created_at",
    "paid_at",
    "status",
    "amount_vnd",
    "currency",
    "provider",
    "plan_code",
    "product_kind",
    "credit_grant_status",
    "paid_after_expiry",
    "merchant_id",
    "workspace_name",
    "customer_email_masked",
    "refund_state",
    "refund_amount_vnd",
  ]);
  const optionalOrder = new Set(["refund_state", "refund_amount_vnd"]);
  const hasAll = (item: Record<string, unknown>, allowed: Set<string>, optional: Set<string>) =>
    [...allowed].every((key) => optional.has(key) || key in item);
  const validOrder = (item: unknown) =>
    record(item) &&
    Object.keys(item).every((key) => allowedOrder.has(key)) &&
    hasAll(item, allowedOrder, optionalOrder) &&
    (item.refund_state === undefined ||
      item.refund_state === null ||
      item.refund_state === "pending" ||
      item.refund_state === "refunded") &&
    (item.refund_amount_vnd === undefined ||
      item.refund_amount_vnd === null ||
      nonNegativeNumber(item.refund_amount_vnd)) &&
    uuidRE.test(String(item.order_id)) &&
    validDate(item.created_at) &&
    nullableDate(item.paid_at) &&
    oneOf(item.status, ["paid", "pending", "failed", "cancelled", "expired"]) &&
    nonNegativeNumber(item.amount_vnd) &&
    item.currency === "VND" &&
    oneOf(item.provider, ["momo", "payos"]) &&
    typeof item.plan_code === "string" &&
    item.plan_code.length > 0 &&
    item.plan_code.length <= 120 &&
    oneOf(item.product_kind, ["plan", "topup"]) &&
    oneOf(item.credit_grant_status, ["none", "pending", "granted", "failed"]) &&
    typeof item.paid_after_expiry === "boolean" &&
    uuidRE.test(String(item.merchant_id)) &&
    nullableString(item.workspace_name) &&
    (item.customer_email_masked === null ||
      (typeof item.customer_email_masked === "string" &&
        item.customer_email_masked.length <= 320 &&
        maskedEmailForm.test(item.customer_email_masked))) &&
    !("customer_id" in item) &&
    !("email" in item);
  if (
    !record(value) ||
    Object.keys(value).some((key) => !allowedRoot.has(key)) ||
    !hasAll(value, allowedRoot, optionalRoot) ||
    !adminWindow(value.window) ||
    !Array.isArray(value.items) ||
    value.items.length > 100 ||
    !value.items.every(validOrder) ||
    !nonNegativeInteger(value.total) ||
    !paged(value.limit, value.offset) ||
    value.items.length > Number(value.limit) ||
    !oneOf(value.order_status, ["", "paid", "pending", "failed", "cancelled", "expired"]) ||
    !oneOf(value.credit_grant, ["", "none", "pending", "granted", "failed"]) ||
    value.time_zone !== "Asia/Ho_Chi_Minh" ||
    !validDate(value.observed_at) ||
    ("plan_code" in value &&
      (typeof value.plan_code !== "string" || value.plan_code.length > 120)) ||
    ("product_kind" in value && !oneOf(value.product_kind, ["", "plan", "topup"])) ||
    ("time_basis" in value && !oneOf(value.time_basis, ["created_at", "paid_at"]))
  )
    throw new Error("INVALID_RESPONSE");
  return value as unknown as AdminRevenueOrdersV2;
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
// Foundation partial evidence is distinct from the numeric analytics envelope.
export type FoundationAvailability = AnalyticsAvailability | "partial";
export const foundationMetricIDs = [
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
export type FoundationMetricID = (typeof foundationMetricIDs)[number];
export interface FoundationMetricV2 {
  id: FoundationMetricID;
  category:
    "website" | "studio" | "geography" | "livestream" | "presentation" | "manual" | "operability";
  unit:
    | "count"
    | "sessions/user"
    | "seconds/session"
    | "percent"
    | "ratio"
    | "hours/shop/week"
    | "ms"
    | "USD/minute"
    | "score/10"
    | "state"
    | "seconds";
  availability: FoundationAvailability;
  value: number | null;
  reason: string;
  measurement_kind: "observed" | "derived" | "configured_estimate" | "unsupported" | "manual";
  source: string;
  source_route: string;
  coverage_scope: string;
  producer_gap: string;
  blocked_cards: FoundationMetricID[];
  latest_source_event_at: TimestampValue;
  source_freshness_seconds: MeasuredValue;
  target?: number;
  target_operator?: "gte" | "lte";
  inputs?: CostInput[];
}
export interface AnalyticsDataQualityV2 {
  website: AnalyticsQualitySurfaceV2;
  studio: AnalyticsQualitySurfaceV2;
  contract_version: "1.0";
  observed_at: string;
  window: AdminWindow;
  time_zone: "UTC";
  availability: "partial";
  reason:
    "catalog_contains_missing_or_partial_producers" | "analytics_unavailable_catalog_preserved";
  metric_catalog: FoundationMetricV2[];
}
// Version 1 metadata and absent producers mirror the approved foundations.go catalog.
// Targets describe reference thresholds; they never establish an observed value.
type FoundationContractV1 = readonly [
  category: FoundationMetricV2["category"],
  unit: FoundationMetricV2["unit"],
  kind: FoundationMetricV2["measurement_kind"],
  source: string,
  route: string,
  scope: string,
  availability: FoundationAvailability,
  gap: string,
  target: number | undefined,
  operator: FoundationMetricV2["target_operator"],
];
const foundationContractsV1 = {
  website_users: [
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
  website_sessions: [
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
  website_session_frequency: [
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
  website_returning_visitors: [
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
  website_engagement: [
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
  website_realtime: [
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
  website_acquisition: [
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
  website_to_signup_conversion: [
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
  studio_users: [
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
  studio_sessions: [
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
  studio_engagement: [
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
  studio_session_frequency: [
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
  studio_retention_d7: [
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
  studio_realtime: [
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
  studio_active_shops: [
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
  website_geo_coverage: [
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
  studio_geo_coverage: [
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
  livestream_concurrency: [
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
  successful_sessions_count: [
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
  failed_sessions_count: [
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
  ai_live_hours_per_shop_week: [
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
  time_to_first_live_ms: [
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
  comment_answer_correctness_rate: [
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
  shops_live_week4: [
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
  live_retention_week4: [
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
  trial_paid_status: [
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
  trial_to_paid_conversion: [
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
  provider_cost_per_live_minute: [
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
  configured_provider_rate_per_minute: [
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
  sean_ellis_score: [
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
  voice_score: [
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
  request_volume: [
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
  request_error_rate: [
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
  request_latency_p95_ms: [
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
  dependency_health: [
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
  queue_delivery_drop_rate: [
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
  service_saturation: [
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
  service_freshness: [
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
  website_source_freshness: [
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
  studio_source_freshness: [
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
  llm_error_rate: [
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
  tts_error_rate: [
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
  lemonslice_error_rate: [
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
  slo_error_budget: [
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
} satisfies Record<FoundationMetricID, FoundationContractV1>;
const measuredFoundationIDs = new Set<FoundationMetricID>([
  "website_geo_coverage",
  "studio_geo_coverage",
  "website_source_freshness",
  "studio_source_freshness",
]);

function foundationMetric(value: unknown): value is FoundationMetricV2 {
  if (
    !record(value) ||
    !(foundationMetricIDs as readonly unknown[]).includes(value.id) ||
    !oneOf(value.category, [
      "website",
      "studio",
      "geography",
      "livestream",
      "presentation",
      "manual",
      "operability",
    ]) ||
    !oneOf(value.unit, [
      "count",
      "sessions/user",
      "seconds/session",
      "percent",
      "ratio",
      "hours/shop/week",
      "ms",
      "USD/minute",
      "score/10",
      "state",
      "seconds",
    ]) ||
    !oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable", "partial"]) ||
    !oneOf(value.measurement_kind, [
      "observed",
      "derived",
      "configured_estimate",
      "unsupported",
      "manual",
    ]) ||
    typeof value.reason !== "string" ||
    typeof value.source !== "string" ||
    typeof value.source_route !== "string" ||
    !/^\/api\/v1\/platform-admin\/(?:analytics\/(?:web|studio|realtime)|overview|users|dashboard|feedback\/summary|data-quality)$/.test(
      value.source_route,
    ) ||
    typeof value.coverage_scope !== "string" ||
    typeof value.producer_gap !== "string" ||
    !Array.isArray(value.blocked_cards) ||
    value.blocked_cards.length > 44 ||
    !value.blocked_cards.every((id) => (foundationMetricIDs as readonly unknown[]).includes(id)) ||
    new Set(value.blocked_cards).size !== value.blocked_cards.length ||
    !timestampValue(value.latest_source_event_at) ||
    !measuredValue(value.source_freshness_seconds)
  )
    return false;
  const id = value.id as FoundationMetricID;
  const [category, unit, kind, source, route, scope, availability, gap, target, operator] =
    foundationContractsV1[id];
  if (
    value.category !== category ||
    value.unit !== unit ||
    value.measurement_kind !== kind ||
    value.source !== source ||
    value.source_route !== route ||
    value.coverage_scope !== scope ||
    value.target !== target ||
    value.target_operator !== operator
  )
    return false;
  const blockedBySelf = value.blocked_cards.length === 1 && value.blocked_cards[0] === id;
  if (measuredFoundationIDs.has(id)) {
    if (!oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable"]))
      return false;
    if (value.availability === "available") {
      if (value.reason !== "recorded_consented_event_aggregate_in_selected_window") return false;
    } else if (
      !blockedBySelf ||
      ![gap, "valid_numeric_source_evidence_required"].includes(value.producer_gap)
    )
      return false;
  } else if (
    id !== "configured_provider_rate_per_minute" &&
    (value.availability !== availability ||
      value.producer_gap !== gap ||
      !blockedBySelf ||
      value.reason !== gap)
  )
    return false;
  if (value.availability === "available") {
    if (
      !nonNegativeNumber(value.value) ||
      (value.unit === "count" && !Number.isSafeInteger(value.value)) ||
      (value.unit === "percent" && value.value > 100) ||
      (value.unit === "ratio" && value.value > 1) ||
      value.measurement_kind === "unsupported" ||
      value.producer_gap !== "" ||
      value.blocked_cards.length !== 0
    )
      return false;
  } else if (value.value !== null) return false;
  if (value.target !== undefined || value.target_operator !== undefined) {
    if (!nonNegativeNumber(value.target) || !oneOf(value.target_operator, ["gte", "lte"]))
      return false;
  }
  if (
    value.inputs !== undefined &&
    (!Array.isArray(value.inputs) ||
      value.inputs.length !== 4 ||
      !value.inputs.every(costInput) ||
      new Set(value.inputs.map((input) => input.provider)).size !== 4)
  )
    return false;
  if (value.id === "configured_provider_rate_per_minute") {
    if (
      value.measurement_kind !== "configured_estimate" ||
      value.unit !== "USD/minute" ||
      !Array.isArray(value.inputs)
    )
      return false;
    if (
      value.availability !== "available" &&
      (value.availability !== availability ||
        value.producer_gap !== gap ||
        !blockedBySelf ||
        value.reason !== gap)
    )
      return false;
    if (value.availability === "available") {
      if (
        value.reason !==
        "configured_estimate_assumes_all_four_provider_rates_per_minute_not_actual_spend"
      )
        return false;
      const inputs = value.inputs as CostInput[];
      if (inputs.some((input) => input.availability !== "available" || input.value === null))
        return false;
      const sum = inputs.reduce((total, input) => total + input.value!, 0);
      if (!Number.isFinite(sum) || Math.abs(Number(value.value) - sum) > Math.max(1, sum) * 1e-12)
        return false;
    }
  } else if (value.inputs !== undefined) return false;
  return true;
}

function parseAnalyticsRanking(value: unknown): AnalyticsRankingV2 | null {
  if (
    !record(value) ||
    !oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable"]) ||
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
    !oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable"]) ||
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
    !oneOf(value.bucket, ["day", "week", "month", "year"]) ||
    !record(value.summary) ||
    !record(value.series)
  )
    return null;
  const summary = value.summary;
  if (summary.surface !== expected || !adminWindow(summary) || !validDate(summary.now)) return null;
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
    !oneOf(value.series.availability, ["available", "unknown", "unsupported", "unavailable"]) ||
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
    !adminWindow(value) ||
    !oneOf(value.availability, ["available", "unknown", "unsupported", "unavailable"]) ||
    !oneOf(value.history_availability, ["available", "unknown", "unsupported", "unavailable"]) ||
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
    !adminWindow(value) ||
    value.coverage_scope !== "observed_events" ||
    !timestampValue(value.latest_ingested_event_at) ||
    !timestampValue(value.latest_occurred_event_at)
  )
    return false;
  if (
    (record(value.region_coverage_percent) &&
      value.region_coverage_percent.availability === "available" &&
      Number(value.region_coverage_percent.value) > 100) ||
    (record(value.heartbeat_producer_available) &&
      value.heartbeat_producer_available.availability === "available" &&
      ![0, 1].includes(Number(value.heartbeat_producer_available.value)))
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
    !qualitySurface(value.studio, "studio") ||
    value.contract_version !== "1.0" ||
    !validDate(value.observed_at) ||
    !adminWindow(value.window) ||
    adminTimestampNanos(value.window.to) - adminTimestampNanos(value.window.from) >
      366n * 86400000000000n ||
    !sameAdminWindow(value.website, value.window) ||
    !sameAdminWindow(value.studio, value.window) ||
    value.time_zone !== "UTC" ||
    value.availability !== "partial" ||
    !oneOf(value.reason, [
      "catalog_contains_missing_or_partial_producers",
      "analytics_unavailable_catalog_preserved",
    ]) ||
    !Array.isArray(value.metric_catalog) ||
    value.metric_catalog.length !== 44 ||
    !value.metric_catalog.every(foundationMetric) ||
    new Set(value.metric_catalog.map((metric) => metric.id)).size !== 44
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
  email_masked: string | null;
  phone_masked: string | null;
  workspace_id: string;
  workspace_name: string | null;
  plan_summary: CustomerSubscriptionV2[];
}
export interface FeedbackPageV2 {
  applied_status?: "new" | "reviewed" | "closed";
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
  email_masked: string | null;
  phone_masked: string | null;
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
    !oneOf(value.availability, ["available", "unknown"]) ||
    (value.reason !== undefined && typeof value.reason !== "string") ||
    !adminWindow(value.window) ||
    !oneOf(value.bucket, ["day", "week", "month", "year"]) ||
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
    maskedContacts(value) &&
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
    (value.applied_status !== undefined &&
      !oneOf(value.applied_status, ["new", "reviewed", "closed"])) ||
    !oneOf(value.availability, ["available", "unknown"]) ||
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
    !maskedContacts(value) ||
    !validDate(value.signup_at) ||
    !nullableDate(value.consent_updated_at) ||
    !nullableDate(value.last_paid_at) ||
    !Array.isArray(value.current_subscriptions) ||
    value.current_subscriptions.length > 100 ||
    !value.current_subscriptions.every(subscriptionV2)
  )
    return false;
  if (channel === "email")
    return typeof value.email_masked === "string" && value.phone_masked === null;
  return value.email_masked === null && typeof value.phone_masked === "string";
}
export function parseSurveyContacts(value: unknown): SurveyContactsV2 {
  if (
    !record(value) ||
    !oneOf(value.availability, ["available", "unknown"]) ||
    (value.reason !== undefined && typeof value.reason !== "string") ||
    !adminWindow(value.window) ||
    !oneOf(value.channel, ["email", "phone"]) ||
    !oneOf(value.cohort, [
      "feedback_followup",
      "low_rating",
      "active_studio",
      "new_customer",
      "paying_customer",
    ]) ||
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
