import { adminTimestampNanos, adminQueryTimestampNanos, isAdminTimestamp } from "./contracts.ts";
import { revenueTimeBases, type RevenueTimeBasis } from "./revenueTimeBasis.ts";

// day/7d/31d/12m roll back from now; today/week/month/year are calendar periods counted in Vietnam time.
export type AdminRangePreset = "day" | "7d" | "31d" | "12m" | "today" | "week" | "month" | "year";
export type RevenueRangePreset = AdminRangePreset | "quarter";
export type AdminBucket = "day" | "week" | "month" | "year";

export interface AdminRangeQuery {
  from: string;
  to: string;
  bucket: AdminBucket;
}
export interface AdminPagedQuery extends AdminRangeQuery {
  limit: number;
  offset: number;
  search?: string;
  state?: "" | "active" | "inactive";
  plan?: string;
}
export interface FeedbackListQuery {
  from: string;
  to: string;
  limit: number;
  offset: number;
  category?:
    "" | "product" | "livestream" | "ai_quality" | "billing" | "usability" | "support" | "other";
  status?: "" | "new" | "reviewed" | "closed";
  rating?: number;
  follow_up?: boolean;
}
export interface SurveyContactsQuery {
  from: string;
  to: string;
  limit: number;
  offset: number;
  channel: "email" | "phone";
  cohort: "feedback_followup" | "low_rating" | "active_studio" | "new_customer" | "paying_customer";
}
export interface RevenuePlanFilter {
  plan_code: string;
  product_kind: "plan" | "topup";
}

export function isRevenuePlanCode(code: string): boolean {
  return (
    code !== "" &&
    code !== "*" &&
    new TextEncoder().encode(code).length <= 120 &&
    !/[\x00\x01]/.test(code)
  );
}

export function isRevenueOrderID(value: string): boolean {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export interface RevenueOrdersQuery extends AdminRangeQuery, Partial<RevenuePlanFilter> {
  limit: number;
  offset: number;
  order_status?: "" | "paid" | "pending" | "failed" | "cancelled" | "expired";
  credit_grant?: "" | "none" | "pending" | "granted" | "failed";
  order_id?: string;
  /** Omitted means the API default, the order's created time. */
  time_basis?: RevenueTimeBasis;
}

export function revenueOrderFiltersForBasis(
  filters: Pick<RevenueOrdersQuery, "order_status" | "credit_grant">,
  basis: RevenueTimeBasis,
) {
  // Paid time already implies paid orders. Keep the saved status for creation time.
  return basis === "paid_at" ? { credit_grant: filters.credit_grant } : filters;
}

const dayMs = 86_400_000;
const dayNanos = 86_400_000_000_000n;

function parsedWindow(from: string, to: string) {
  if (!isAdminTimestamp(from) || !isAdminTimestamp(to)) throw new Error("INVALID_QUERY");
  const duration = adminQueryTimestampNanos(to) - adminQueryTimestampNanos(from);
  if (duration <= 0n || adminTimestampNanos(to) > BigInt(Date.now() + 60000) * 1000000n)
    throw new Error("INVALID_QUERY");
  return { duration };
}
function page(limit: number, offset: number) {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 10_000
  )
    throw new Error("INVALID_QUERY");
}
function boundedText(value: string | undefined, max = 120) {
  if (value === undefined || value === "") return;
  if (value.includes("\0") || [...value].length > max) throw new Error("INVALID_QUERY");
}
function params(entries: Record<string, string | number | boolean | undefined>) {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined && value !== "") out.set(key, String(value));
  }
  return out.toString();
}

// Asia/Ho_Chi_Minh is UTC+7 all year (no daylight saving), the zone the API groups its buckets in.
export const vietnamOffsetMs = 7 * 60 * 60 * 1000;

export interface RevenueCalendarDates {
  start: string;
  end: string;
}

export function revenueCalendarRange(
  { start, end }: RevenueCalendarDates,
  bucket: AdminBucket,
  now = new Date(),
): AdminRangeQuery | string {
  const startMidnight = `${start}T00:00:00+07:00`;
  const endMidnight = `${end}T00:00:00+07:00`;
  if (
    !isAdminTimestamp(startMidnight) ||
    !isAdminTimestamp(endMidnight) ||
    start < "0001-01-01" ||
    end < "0001-01-01"
  ) {
    return "Nhập ngày bắt đầu và ngày kết thúc hợp lệ.";
  }
  const from = Date.parse(startMidnight);
  const endStart = Date.parse(endMidnight);
  const observed = now.getTime();
  if (endStart < from) return "Ngày kết thúc phải từ ngày bắt đầu trở đi.";
  if (!Number.isFinite(observed) || endStart > observed || from >= observed) {
    return "Chọn khoảng ngày đã bắt đầu theo giờ Việt Nam.";
  }
  const nextMidnight = endStart + dayMs;
  if (nextMidnight - from > 366 * dayMs) return "Chọn tối đa 366 ngày.";
  return {
    from: new Date(from).toISOString(),
    to: new Date(Math.min(nextMidnight, observed)).toISOString(),
    bucket,
  };
}

// Midnight (Vietnam) that opens the calendar period the moment `now` falls in, as a real instant.
export function vietnamPeriodStart(now: Date, unit: AdminBucket | "quarter"): Date {
  const local = new Date(now.getTime() + vietnamOffsetMs);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  let startLocal: number;
  if (unit === "year") startLocal = Date.UTC(year, 0, 1);
  else if (unit === "quarter") startLocal = Date.UTC(year, month - (month % 3), 1);
  else if (unit === "month") startLocal = Date.UTC(year, month, 1);
  else if (unit === "week") startLocal = Date.UTC(year, month, day - ((local.getUTCDay() + 6) % 7));
  else startLocal = Date.UTC(year, month, day);
  return new Date(startLocal - vietnamOffsetMs);
}

export function rangeQuery(preset: RevenueRangePreset, now = new Date()): AdminRangeQuery {
  const to = new Date(now);
  if (!Number.isFinite(to.getTime())) throw new Error("INVALID_QUERY");
  let from: Date;
  let bucket: AdminBucket = "day";
  switch (preset) {
    case "day":
      from = new Date(to.getTime() - dayMs);
      break;
    case "7d":
      from = new Date(to.getTime() - 7 * dayMs);
      break;
    case "31d":
      from = new Date(to.getTime() - 31 * dayMs);
      break;
    case "12m":
      from = new Date(to);
      from.setUTCMonth(from.getUTCMonth() - 12);
      bucket = "month";
      break;
    case "today":
    case "week":
    case "month":
    case "quarter":
    case "year":
      from = vietnamPeriodStart(to, preset === "today" ? "day" : preset);
      // The API requires a nonempty window. At the exact boundary use the smallest
      // interval representable by Date, keeping the calendar start unchanged.
      if (to.getTime() === from.getTime()) to.setTime(from.getTime() + 1);
      if (preset === "year") bucket = "month";
      break;
  }
  return { from: from.toISOString(), to: to.toISOString(), bucket };
}

export function operationalQueryString(
  query: Pick<AdminPagedQuery, "from" | "to" | "limit" | "offset">,
): string {
  const { duration } = parsedWindow(query.from, query.to);
  if (duration > 31n * dayNanos) throw new Error("INVALID_QUERY");
  page(query.limit, query.offset);
  return params({ from: query.from, to: query.to, limit: query.limit, offset: query.offset });
}

export function businessQueryString(query: AdminPagedQuery): string {
  const { duration } = parsedWindow(query.from, query.to);
  if (duration > 366n * dayNanos || !["day", "week", "month", "year"].includes(query.bucket))
    throw new Error("INVALID_QUERY");
  page(query.limit, query.offset);
  boundedText(query.search);
  boundedText(query.plan);
  if (query.state !== undefined && !["", "active", "inactive"].includes(query.state))
    throw new Error("INVALID_QUERY");
  return params({
    from: query.from,
    to: query.to,
    bucket: query.bucket,
    limit: query.limit,
    offset: query.offset,
    search: query.search,
    state: query.state,
    plan: query.plan,
  });
}

export function revenueOrdersQueryString(query: RevenueOrdersQuery): string {
  const { duration } = parsedWindow(query.from, query.to);
  if (duration > 366n * dayNanos || !["day", "week", "month", "year"].includes(query.bucket))
    throw new Error("INVALID_QUERY");
  page(query.limit, query.offset);
  if (
    query.order_status !== undefined &&
    !["", "paid", "pending", "failed", "cancelled", "expired"].includes(query.order_status)
  )
    throw new Error("INVALID_QUERY");
  if (
    query.credit_grant !== undefined &&
    !["", "none", "pending", "granted", "failed"].includes(query.credit_grant)
  )
    throw new Error("INVALID_QUERY");
  if (query.plan_code !== undefined && !isRevenuePlanCode(query.plan_code))
    throw new Error("INVALID_QUERY");
  if (query.product_kind !== undefined && !["plan", "topup"].includes(query.product_kind))
    throw new Error("INVALID_QUERY");
  if (query.order_id !== undefined && !isRevenueOrderID(query.order_id))
    throw new Error("INVALID_QUERY");
  if (query.time_basis !== undefined && !revenueTimeBases.includes(query.time_basis))
    throw new Error("INVALID_QUERY");
  return params({
    from: query.from,
    to: query.to,
    bucket: query.bucket,
    limit: query.limit,
    offset: query.offset,
    order_status: query.order_status,
    credit_grant: query.credit_grant,
    plan_code: query.plan_code,
    product_kind: query.product_kind,
    order_id: query.order_id?.toLowerCase(),
    // The default is never sent, so an API without the parameter keeps working for created-date lists.
    time_basis: query.time_basis === "paid_at" ? "paid_at" : undefined,
  });
}

export function analyticsQueryString(query: AdminRangeQuery): string {
  const { duration } = parsedWindow(query.from, query.to);
  if (duration > 366n * dayNanos || !["day", "week", "month", "year"].includes(query.bucket))
    throw new Error("INVALID_QUERY");
  return params({ from: query.from, to: query.to, bucket: query.bucket });
}

export function feedbackSummaryQueryString(query: AdminRangeQuery): string {
  return analyticsQueryString(query);
}

export function feedbackListQueryString(query: FeedbackListQuery): string {
  const { duration } = parsedWindow(query.from, query.to);
  if (duration > 366n * dayNanos) throw new Error("INVALID_QUERY");
  page(query.limit, query.offset);
  if (
    query.category !== undefined &&
    ![
      "",
      "product",
      "livestream",
      "ai_quality",
      "billing",
      "usability",
      "support",
      "other",
    ].includes(query.category)
  )
    throw new Error("INVALID_QUERY");
  if (query.status !== undefined && !["", "new", "reviewed", "closed"].includes(query.status))
    throw new Error("INVALID_QUERY");
  if (query.follow_up !== undefined && typeof query.follow_up !== "boolean")
    throw new Error("INVALID_QUERY");
  if (
    query.rating !== undefined &&
    (!Number.isInteger(query.rating) || query.rating < 1 || query.rating > 5)
  )
    throw new Error("INVALID_QUERY");
  return params({
    from: query.from,
    to: query.to,
    limit: query.limit,
    offset: query.offset,
    category: query.category,
    rating: query.rating,
    follow_up: query.follow_up,
    status: query.status,
  });
}

export function surveyContactsQueryString(query: SurveyContactsQuery): string {
  const { duration } = parsedWindow(query.from, query.to);
  if (duration > 366n * dayNanos) throw new Error("INVALID_QUERY");
  page(query.limit, query.offset);
  if (
    !["email", "phone"].includes(query.channel) ||
    ![
      "feedback_followup",
      "low_rating",
      "active_studio",
      "new_customer",
      "paying_customer",
    ].includes(query.cohort)
  )
    throw new Error("INVALID_QUERY");
  return params({
    from: query.from,
    to: query.to,
    limit: query.limit,
    offset: query.offset,
    channel: query.channel,
    cohort: query.cohort,
  });
}
