// Strict parser for GET /platform-admin/costs/sessions (platform-admin-costs.openapi.yaml 1.0.0).
// Anything the API did not measure is "unknown" with value null; it is never turned into 0 here.
import { adminTimestampNanos, isAdminTimestamp } from "./contracts.ts";

export const costKinds = ["LLM", "TTS", "AVATAR", "LIVEKIT"] as const;
export type CostKind = (typeof costKinds)[number];
export type CostAvailability = "available" | "partial" | "unknown";
export interface CostMeasured {
  availability: CostAvailability;
  reason: string;
  value: number | null;
}
export interface CostQuantities {
  events: number;
  input_tokens: number | null;
  output_tokens: number | null;
  characters: number | null;
  audio_ms: number | null;
  seconds: number | null;
}
export interface CostKindValue extends CostMeasured {
  quantities: CostQuantities;
  usage_source: string | null;
}
export interface SessionCost {
  tenant_id: string;
  stream_session_id: string;
  started_at: string;
  live_seconds: CostMeasured;
  kinds: Record<CostKind, CostKindValue>;
  total_usd: CostMeasured;
  known_usd: number | null;
  per_live_minute_usd: CostMeasured;
  missing_kinds: CostKind[];
}
export interface SessionCostSummary {
  sessions: number;
  total_usd: CostMeasured;
  known_usd: number | null;
  per_live_minute_usd: CostMeasured;
  by_kind: Record<CostKind, CostMeasured>;
  margin: CostMeasured;
}
export interface AdminSessionCosts {
  window: { from: string; to: string };
  rates_version: string | null;
  currency: "USD";
  summary: SessionCostSummary;
  sessions: SessionCost[];
  total: number;
  limit: number;
  offset: number;
  next_offset: number | null;
  observed_at: string;
}
export interface SessionCostsQuery {
  from: string;
  to: string;
  limit: number;
  offset: number;
}

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const reasonRE = /^[a-z_]{1,64}$/;
export const rec = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const exact = (v: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(v).length === keys.length && keys.every((k) => k in v);
export const num = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
export const int = (v: unknown): v is number => num(v) && Number.isInteger(v);
export const nullable = (check: (v: unknown) => boolean) => (v: unknown) => v === null || check(v);

export function measured(v: unknown): v is CostMeasured {
  if (!rec(v) || !exact(v, ["availability", "reason", "value"])) return false;
  if (typeof v.reason !== "string" || !reasonRE.test(v.reason)) return false;
  if (v.availability === "available") return num(v.value);
  // partial and unknown never carry a number: a missing price must not look like 0.
  return (v.availability === "partial" || v.availability === "unknown") && v.value === null;
}
function quantities(v: unknown): v is CostQuantities {
  return (
    rec(v) &&
    exact(v, ["events", "input_tokens", "output_tokens", "characters", "audio_ms", "seconds"]) &&
    int(v.events) &&
    nullable(int)(v.input_tokens) &&
    nullable(int)(v.output_tokens) &&
    nullable(int)(v.characters) &&
    nullable(int)(v.audio_ms) &&
    nullable(num)(v.seconds)
  );
}
export function kindValue(v: unknown): v is CostKindValue {
  if (!rec(v) || !exact(v, ["availability", "reason", "value", "quantities", "usage_source"]))
    return false;
  return (
    measured({ availability: v.availability, reason: v.reason, value: v.value }) &&
    quantities(v.quantities) &&
    (v.usage_source === null ||
      (typeof v.usage_source === "string" && /^[a-z,]{1,64}$/.test(v.usage_source)))
  );
}
export function byKind(v: unknown, check: (x: unknown) => boolean): boolean {
  return rec(v) && exact(v, costKinds) && costKinds.every((k) => check(v[k]));
}
function session(v: unknown): v is SessionCost {
  return (
    rec(v) &&
    exact(v, [
      "tenant_id",
      "stream_session_id",
      "started_at",
      "live_seconds",
      "kinds",
      "total_usd",
      "known_usd",
      "per_live_minute_usd",
      "missing_kinds",
    ]) &&
    typeof v.tenant_id === "string" &&
    uuid.test(v.tenant_id) &&
    typeof v.stream_session_id === "string" &&
    uuid.test(v.stream_session_id) &&
    isAdminTimestamp(v.started_at) &&
    measured(v.live_seconds) &&
    byKind(v.kinds, kindValue) &&
    measured(v.total_usd) &&
    nullable(num)(v.known_usd) &&
    measured(v.per_live_minute_usd) &&
    Array.isArray(v.missing_kinds) &&
    v.missing_kinds.every((k) => costKinds.includes(k as CostKind)) &&
    new Set(v.missing_kinds).size === v.missing_kinds.length
  );
}
export function summary(v: unknown): v is SessionCostSummary {
  return (
    rec(v) &&
    exact(v, ["sessions", "total_usd", "known_usd", "per_live_minute_usd", "by_kind", "margin"]) &&
    int(v.sessions) &&
    measured(v.total_usd) &&
    nullable(num)(v.known_usd) &&
    measured(v.per_live_minute_usd) &&
    byKind(v.by_kind, measured) &&
    measured(v.margin)
  );
}

// Contract: one row per session started in [from, to).
function inWindow(startedAt: string, w: { from: string; to: string }): boolean {
  const t = adminTimestampNanos(startedAt);
  return t >= adminTimestampNanos(w.from) && t < adminTimestampNanos(w.to);
}

export function parseAdminSessionCosts(value: unknown): AdminSessionCosts {
  const v = value;
  if (
    !rec(v) ||
    !exact(v, [
      "window",
      "rates_version",
      "currency",
      "summary",
      "sessions",
      "total",
      "limit",
      "offset",
      "next_offset",
      "observed_at",
    ]) ||
    !rec(v.window) ||
    !exact(v.window, ["from", "to"]) ||
    !isAdminTimestamp(v.window.from) ||
    !isAdminTimestamp(v.window.to) ||
    !(
      v.rates_version === null ||
      (typeof v.rates_version === "string" && v.rates_version.length <= 64)
    ) ||
    v.currency !== "USD" ||
    !summary(v.summary) ||
    !Array.isArray(v.sessions) ||
    v.sessions.length > 100 ||
    !v.sessions.every(session) ||
    !int(v.total) ||
    !int(v.limit) ||
    v.limit < 1 ||
    v.limit > 100 ||
    !int(v.offset) ||
    v.offset > 10000 ||
    v.sessions.length > v.limit ||
    !v.sessions.every((row) =>
      inWindow(row.started_at, v.window as { from: string; to: string }),
    ) ||
    v.summary.sessions !== v.sessions.length ||
    !nullable(int)(v.next_offset) ||
    !isAdminTimestamp(v.observed_at)
  )
    throw new Error("INVALID_RESPONSE");
  return v as unknown as AdminSessionCosts;
}

const day = 86_400_000;
/** Real Gregorian calendar day: Date.parse would silently roll 2026-02-30 into March. */
function realDay(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
}
/** Date filter (Vietnam calendar days, both inclusive) -> API window; null when the pair is unusable. */
export function costDayWindow(
  fromDay: string,
  toDay: string,
  now = Date.now(),
): { from: string; to: string } | null {
  if (!realDay(fromDay) || !realDay(toDay)) return null;
  const start = Date.parse(`${fromDay}T00:00:00+07:00`);
  const end = Date.parse(`${toDay}T00:00:00+07:00`) + day;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const to = Math.min(end, now);
  if (to <= start || to - start > 31 * day) return null;
  return { from: new Date(start).toISOString(), to: new Date(to).toISOString() };
}
