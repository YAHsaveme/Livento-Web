import { adminTimestampNanos, isAdminTimestamp } from "./contracts.ts";

// Which timestamp the revenue order list is windowed by. The API default is the order's created time;
// "paid_at" selects the paid cohort that the revenue figures above the list are counted from.
export type RevenueTimeBasis = "created_at" | "paid_at";
export const revenueTimeBases: readonly RevenueTimeBasis[] = ["created_at", "paid_at"];

// The paid-time list needs an API that honours `time_basis`. An older API would ignore it and answer
// with the created-date list, so the choice is offered only once the deployment is confirmed
// (VITE_ADMIN_REVENUE_PAID_TIME_BASIS=true) or in the preview, which implements it.
export function paidTimeBasisAvailable(
  env: { VITE_ADMIN_REVENUE_PAID_TIME_BASIS?: string } | undefined,
  preview: boolean,
): boolean {
  return preview || env?.VITE_ADMIN_REVENUE_PAID_TIME_BASIS === "true";
}

// Contract: a `time_basis=paid_at` request is answered with a top-level `time_basis: "paid_at"`, even
// for an empty list (an empty list alone cannot prove the API honoured the basis). A legacy created_at
// answer may omit the field; if it is present it must match the request, so a created_at request is
// never shown as the paid cohort either.
export function echoedBasisMatches(
  requested: RevenueTimeBasis | undefined,
  echoed: RevenueTimeBasis | undefined,
): boolean {
  if (requested === "paid_at") return echoed === "paid_at";
  return echoed === undefined || echoed === "created_at";
}

interface PaidRow {
  order_id: string;
  status: string;
  paid_at: string | null;
}

// The rows are also checked: every row must be a paid order whose paid time is inside [from, to),
// newest paid first, ties by descending order id. Instants are compared at the backend's full
// nanosecond precision (adminTimestampNanos), never through Date.parse, which truncates to
// milliseconds and would call `.000900Z` then `.000100Z` a tie. Equal instants in different RFC3339
// offsets are equal. Anything malformed fails closed.
export function isPaidCohortInWindow(
  items: readonly PaidRow[],
  window: { from: string; to: string },
): boolean {
  if (!isAdminTimestamp(window.from) || !isAdminTimestamp(window.to)) return false;
  const start = adminTimestampNanos(window.from);
  const end = adminTimestampNanos(window.to);
  let previous: { at: bigint; id: string } | null = null;
  for (const item of items) {
    if (item.status !== "paid" || !isAdminTimestamp(item.paid_at)) return false;
    const at = adminTimestampNanos(item.paid_at);
    if (!(at >= start && at < end)) return false;
    const id = item.order_id.toLowerCase();
    if (previous && (at > previous.at || (at === previous.at && id >= previous.id))) return false;
    previous = { at, id };
  }
  return true;
}
