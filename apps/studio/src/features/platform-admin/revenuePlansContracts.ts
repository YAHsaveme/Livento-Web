import { isAdminTimestamp } from "./contracts.ts";

// Contract: platform-admin-reports.openapi.yaml, GET /platform-admin/revenue/plans.
export interface RevenuePlanRow {
  plan_code: string;
  product_kind: string;
  paid_count: number;
  total_vnd: number;
  refunded_count: number;
  refunded_vnd: number;
  net_vnd: number;
  photo_units_sold: number;
  video_units_sold: number;
}
export interface RevenuePlans {
  window: { from: string; to: string };
  items: RevenuePlanRow[];
  totals: RevenuePlanRow;
  total_groups?: number;
  units_used: { photo_units: number; video_units: number };
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const rowNumbers = [
  "paid_count",
  "total_vnd",
  "refunded_count",
  "refunded_vnd",
  "net_vnd",
  "photo_units_sold",
  "video_units_sold",
] as const;
function parseRow(v: unknown): RevenuePlanRow {
  if (
    !object(v) ||
    typeof v.plan_code !== "string" ||
    typeof v.product_kind !== "string" ||
    rowNumbers.some((k) => !Number.isSafeInteger(v[k]))
  )
    throw Error("INVALID_REVENUE_PLANS");
  return Object.fromEntries([
    ["plan_code", v.plan_code],
    ["product_kind", v.product_kind],
    ...rowNumbers.map((k) => [k, v[k]]),
  ]) as unknown as RevenuePlanRow;
}
export function parseRevenuePlans(value: unknown): RevenuePlans {
  if (
    !object(value) ||
    !object(value.window) ||
    !isAdminTimestamp(value.window.from) ||
    !isAdminTimestamp(value.window.to) ||
    !Array.isArray(value.items) ||
    value.items.length > 500 ||
    (value.total_groups !== undefined &&
      (typeof value.total_groups !== "number" ||
        !Number.isSafeInteger(value.total_groups) ||
        value.total_groups < 0 ||
        Math.min(value.total_groups, 500) !== value.items.length)) ||
    !object(value.units_used) ||
    !Number.isSafeInteger(value.units_used.photo_units) ||
    !Number.isSafeInteger(value.units_used.video_units)
  )
    throw Error("INVALID_REVENUE_PLANS");
  return {
    window: { from: value.window.from, to: value.window.to },
    items: value.items.map(parseRow),
    totals: parseRow(value.totals),
    ...(typeof value.total_groups === "number" ? { total_groups: value.total_groups } : {}),
    units_used: {
      photo_units: value.units_used.photo_units as number,
      video_units: value.units_used.video_units as number,
    },
  };
}
