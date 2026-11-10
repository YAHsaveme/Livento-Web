// Parser for GET /platform-admin/costs/tenants (platform-admin-reports.openapi.yaml, TenantCosts).
// `fx` and the per-row `avatar` block arrived with API PR #168: both are optional so this accepts the API
// before and after it, but when present they are parsed strictly. Unknown stays unknown, never 0.
import { adminTimestampNanos, isAdminTimestamp } from "./contracts.ts";
import {
  byKind,
  costKinds,
  exact,
  int,
  kindValue,
  measured,
  nullable,
  num,
  rec,
  reasonRE,
  summary,
  uuid,
  type CostKind,
  type CostKindValue,
  type CostMeasured,
  type SessionCostSummary,
  type SessionCostsQuery,
} from "./sessionCostContracts.ts";

export type TenantCostsQuery = SessionCostsQuery;
export interface CostFX {
  usd_vnd: number | null;
  status: "configured" | "not_configured";
}
export interface AvatarCost {
  minutes: number | null;
  usd: CostMeasured;
  known_usd: number | null;
  vnd: CostMeasured;
  revenue_vnd: number;
  margin_pct: CostMeasured;
}
export interface TenantCost {
  tenant_id: string;
  plan_code: string | null;
  sessions: number;
  live_seconds: CostMeasured;
  kinds: Record<CostKind, CostKindValue>;
  total_usd: CostMeasured;
  known_usd: number | null;
  per_live_minute_usd: CostMeasured;
  missing_kinds: CostKind[];
  avatar?: AvatarCost;
}
export interface PlanCost {
  plan_code: string;
  tenants: number;
  sessions: number;
  total_usd: CostMeasured;
  known_usd: number | null;
  avatar?: AvatarCost;
}
export interface AdminTenantCosts {
  window: { from: string; to: string };
  rates_version: string | null;
  currency: "USD";
  plan_source: string;
  fx?: CostFX;
  summary: SessionCostSummary;
  by_plan: PlanCost[];
  tenants: TenantCost[];
  total: number;
  truncated: boolean;
  limit: number;
  offset: number;
  next_offset: number | null;
  observed_at: string;
}

/** Required keys must all be present; only the listed optional keys may also appear. */
const shape = (
  v: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
) =>
  required.every((k) => k in v) &&
  Object.keys(v).every((k) => required.includes(k) || optional.includes(k));

/** margin_pct = (revenue - avatar cost) / revenue: negative when the avatar costs more than the revenue. */
function signedMeasured(v: unknown): v is CostMeasured {
  if (!rec(v) || !exact(v, ["availability", "reason", "value"])) return false;
  if (typeof v.reason !== "string" || !reasonRE.test(v.reason)) return false;
  if (v.availability === "available")
    return typeof v.value === "number" && Number.isFinite(v.value);
  return (v.availability === "partial" || v.availability === "unknown") && v.value === null;
}
function fxOK(v: unknown): v is CostFX {
  if (!rec(v) || !exact(v, ["usd_vnd", "status"])) return false;
  return v.status === "configured"
    ? num(v.usd_vnd) && v.usd_vnd > 0
    : v.status === "not_configured" && v.usd_vnd === null;
}
function avatarOK(v: unknown): v is AvatarCost {
  if (!rec(v) || !exact(v, ["minutes", "usd", "known_usd", "vnd", "revenue_vnd", "margin_pct"]))
    return false;
  const vnd = v.vnd as CostMeasured;
  const margin = v.margin_pct as CostMeasured;
  return (
    nullable(num)(v.minutes) &&
    measured(v.usd) &&
    nullable(num)(v.known_usd) &&
    measured(vnd) &&
    num(v.revenue_vnd) &&
    signedMeasured(margin) &&
    // A margin needs revenue and a VND cost; never a number out of nothing.
    (margin.availability !== "available" ||
      ((v.revenue_vnd as number) > 0 && vnd.availability === "available"))
  );
}
const planCodeOK = (v: unknown) => typeof v === "string" && v.length >= 1 && v.length <= 64;
const missingKindsOK = (v: unknown) =>
  Array.isArray(v) &&
  v.every((k) => costKinds.includes(k as CostKind)) &&
  new Set(v).size === v.length;

const tenantKeys = [
  "tenant_id",
  "plan_code",
  "sessions",
  "live_seconds",
  "kinds",
  "total_usd",
  "known_usd",
  "per_live_minute_usd",
  "missing_kinds",
] as const;
function tenant(v: unknown): v is TenantCost {
  return (
    rec(v) &&
    shape(v, tenantKeys, ["avatar"]) &&
    typeof v.tenant_id === "string" &&
    uuid.test(v.tenant_id) &&
    (v.plan_code === null || planCodeOK(v.plan_code)) &&
    int(v.sessions) &&
    measured(v.live_seconds) &&
    byKind(v.kinds, kindValue) &&
    measured(v.total_usd) &&
    nullable(num)(v.known_usd) &&
    measured(v.per_live_minute_usd) &&
    missingKindsOK(v.missing_kinds) &&
    (!("avatar" in v) || avatarOK(v.avatar))
  );
}
function plan(v: unknown): v is PlanCost {
  return (
    rec(v) &&
    shape(v, ["plan_code", "tenants", "sessions", "total_usd", "known_usd"], ["avatar"]) &&
    planCodeOK(v.plan_code) &&
    int(v.tenants) &&
    int(v.sessions) &&
    measured(v.total_usd) &&
    nullable(num)(v.known_usd) &&
    (!("avatar" in v) || avatarOK(v.avatar))
  );
}

const topKeys = [
  "window",
  "rates_version",
  "currency",
  "plan_source",
  "summary",
  "by_plan",
  "tenants",
  "total",
  "truncated",
  "limit",
  "offset",
  "next_offset",
  "observed_at",
] as const;

export function parseAdminTenantCosts(value: unknown): AdminTenantCosts {
  const v = value;
  if (
    !rec(v) ||
    !shape(v, topKeys, ["fx"]) ||
    !rec(v.window) ||
    !exact(v.window, ["from", "to"]) ||
    !isAdminTimestamp(v.window.from) ||
    !isAdminTimestamp(v.window.to) ||
    adminTimestampNanos(v.window.to) <= adminTimestampNanos(v.window.from) ||
    !(
      v.rates_version === null ||
      (typeof v.rates_version === "string" && v.rates_version.length <= 64)
    ) ||
    v.currency !== "USD" ||
    typeof v.plan_source !== "string" ||
    v.plan_source.length > 64 ||
    ("fx" in v && !fxOK(v.fx)) ||
    !summary(v.summary) ||
    !Array.isArray(v.by_plan) ||
    !v.by_plan.every(plan) ||
    new Set(v.by_plan.map((p) => p.plan_code)).size !== v.by_plan.length ||
    !Array.isArray(v.tenants) ||
    v.tenants.length > 100 ||
    !v.tenants.every(tenant) ||
    new Set(v.tenants.map((t) => t.tenant_id)).size !== v.tenants.length ||
    !int(v.total) ||
    typeof v.truncated !== "boolean" ||
    !int(v.limit) ||
    v.limit < 1 ||
    v.limit > 100 ||
    !int(v.offset) ||
    v.offset > 10000 ||
    v.tenants.length > v.limit ||
    v.tenants.length > v.total ||
    !nullable(int)(v.next_offset) ||
    !isAdminTimestamp(v.observed_at)
  )
    throw new Error("INVALID_RESPONSE");
  // fx and avatar travel together: one without the other is a half-upgraded or broken response.
  const rows: (PlanCost | TenantCost)[] = [
    ...(v.by_plan as PlanCost[]),
    ...(v.tenants as TenantCost[]),
  ];
  const hasFx = "fx" in v;
  if (rows.some((r) => "avatar" in r !== hasFx)) throw new Error("INVALID_RESPONSE");
  // Without an FX rate no VND value may exist.
  if (
    hasFx &&
    (v.fx as CostFX).status === "not_configured" &&
    rows.some((r) => r.avatar!.vnd.availability === "available")
  )
    throw new Error("INVALID_RESPONSE");
  return v as unknown as AdminTenantCosts;
}
