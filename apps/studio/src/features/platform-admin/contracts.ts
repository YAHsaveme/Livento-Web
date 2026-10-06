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
  if (metric.availability === "unsupported") return "Chưa được đo";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(metric.value!);
}
