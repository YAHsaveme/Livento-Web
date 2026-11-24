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

interface PaidRow {
  order_id: string;
  status: string;
  paid_at: string | null;
}

// The response shape does not echo the basis, so the rows themselves are the proof: every row must be
// a paid order whose paid time is inside [from, to), newest paid first, ties by descending order id.
// A list that fails this came from an API that did not apply `time_basis=paid_at`.
export function isPaidCohortInWindow(
  items: readonly PaidRow[],
  window: { from: string; to: string },
): boolean {
  const start = Date.parse(window.from);
  const end = Date.parse(window.to);
  let previous: { at: number; id: string } | null = null;
  for (const item of items) {
    if (item.status !== "paid" || item.paid_at === null) return false;
    const at = Date.parse(item.paid_at);
    if (!(at >= start && at < end)) return false;
    const id = item.order_id.toLowerCase();
    if (previous && (at > previous.at || (at === previous.at && id >= previous.id))) return false;
    previous = { at, id };
  }
  return true;
}
