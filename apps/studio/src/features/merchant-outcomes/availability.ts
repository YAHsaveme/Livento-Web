import { mergeOutcomes } from "./fence";
import type { ExecutionCapabilities } from "../../types";
import type { MerchantOutcomes } from "./types";

// Default OFF. The slice renders only with this flag AND the backend capability.
export const MERCHANT_OUTCOMES_CAPABILITY = "merchant.outcomes.v1";

export function merchantOutcomesFlag(
  value: unknown = import.meta.env.VITE_P0_MERCHANT_OUTCOMES_ENABLED,
) {
  return value === true || value === "true";
}

export function hasOutcomesCapability(caps: ExecutionCapabilities | null | undefined): boolean {
  return Boolean(caps?.available?.includes(MERCHANT_OUTCOMES_CAPABILITY));
}

export const outcomesActive = (flag: boolean, caps: ExecutionCapabilities | null | undefined) =>
  flag && hasOutcomesCapability(caps);

export type ViewStatus =
  | "loading"
  | "disabled"
  | "forbidden"
  | "unsupported"
  | "not_recorded"
  | "unavailable"
  | "stale"
  | "available";

// key = tenant|session|generation. Data of another key never shows.
export interface OutcomesView {
  key: string;
  status: ViewStatus;
  data: MerchantOutcomes | null;
}

export const contextKey = (tenantID: string, sessionID: string, generation: string) =>
  `${tenantID}|${sessionID}|${generation}`;

export const initialView = (key: string): OutcomesView => ({ key, status: "loading", data: null });

export const viewFor = (view: OutcomesView, key: string): OutcomesView =>
  view.key === key ? view : initialView(key);

type ErrLike = { status?: number; code?: string };

export type ErrorKind =
  "disabled" | "forbidden" | "unsupported" | "stale_generation" | "unavailable";

export function classifyError(error: unknown): ErrorKind {
  const e = (error ?? {}) as ErrLike;
  if (e.code === "NETWORK_ERROR") return "unavailable";
  if (e.code === "MERCHANT_OUTCOMES_DISABLED") return "disabled";
  if (e.code === "stale_generation") return "stale_generation";
  if (e.code === "UNSUPPORTED_CAPABILITY" || e.status === 501) return "unsupported";
  if (e.status === 401 || e.status === 403) return "forbidden";
  return "unavailable"; // MERCHANT_OUTCOMES_UNAVAILABLE, 404, 5xx, bad shape: an outage, not a fact
}

// Whole-section state of a successful read: nothing recorded is not an error and not "ended".
export function statusOf(data: MerchantOutcomes): ViewStatus {
  if (data.terminal_stale) return "stale";
  const t = data.terminal.availability;
  const x = data.execution.availability;
  if (t === "available" || x === "available") return "available";
  if (t === "unsupported" && x === "unsupported") return "unsupported";
  if (t === "not_recorded") return "not_recorded";
  return "unavailable";
}

export function applySuccess(view: OutcomesView, data: MerchantOutcomes): OutcomesView {
  const { value } = mergeOutcomes(view.data, data);
  return { key: view.key, status: statusOf(value), data: value };
}

// A failed refresh keeps the last known facts of THIS context, marked stale. Without prior
// data it is the distinct state of the error (never zeros, never demo data).
export function applyError(view: OutcomesView, error: unknown): OutcomesView {
  const kind = classifyError(error);
  if (kind === "stale_generation") return { ...view, status: "stale" };
  if (view.data && (kind === "unavailable" || kind === "disabled" || kind === "unsupported"))
    return { ...view, status: "stale" };
  return { key: view.key, status: kind, data: view.data };
}

// Business status and the durable terminal are separate facts. "Đang đồng bộ" while the
// terminal is recorded but the business row has not caught up (or conflicts).
const businessFor: Record<string, string> = {
  ENDED: "ended",
  CANCELED: "canceled",
  FAILED: "failed",
};

export type Reconciliation =
  { kind: "none" } | { kind: "syncing" } | { kind: "reconciled"; at: string };

export function reconciliation(data: MerchantOutcomes): Reconciliation {
  if (data.terminal.availability !== "available") return { kind: "none" };
  const t = data.terminal.data;
  if (t.reconciled_at === null) return { kind: "syncing" };
  const b = data.business_status;
  if (
    b.availability === "available" &&
    b.data.status.toLowerCase() !== businessFor[t.business_outcome]
  )
    return { kind: "syncing" };
  return { kind: "reconciled", at: t.reconciled_at };
}

// Hold comes from the NEWEST current-identity fact: the one with the higher execution
// sequence wins (an older read must not override a newer one). Unknown (no boolean) stays
// unknown, never false, and is not filled from an older fact.
export interface HoldFact {
  sequence: number;
  held: boolean | undefined;
}
export function newestHold(
  legacy: HoldFact | null | undefined,
  outcomes: HoldFact | null | undefined,
): boolean | undefined {
  const l = legacy && Number.isFinite(legacy.sequence) ? legacy : null;
  const o = outcomes && Number.isFinite(outcomes.sequence) ? outcomes : null;
  // Pick the NEWEST fact first. If it does not know Hold, Hold is unknown: an older fact that
  // does know must not fill the gap.
  if (l && o) {
    if (o.sequence > l.sequence) return o.held;
    if (l.sequence > o.sequence) return l.held;
    return l.held ?? o.held; // same snapshot
  }
  return (l ?? o)?.held;
}

// The display decision App uses: with the slice live (flag AND confirmed capability, which
// survives outages) a missing/empty measurement is unknown; otherwise the pre-021 value.
export function viewerCountForDisplay(
  live: boolean,
  report: Parameters<typeof viewerCountOrUnknown>[0],
  sessionID: string,
): number | null {
  return live
    ? viewerCountOrUnknown(report, sessionID)
    : (report?.summary?.latest_viewers ?? 0) || 0;
}

// Viewers are known only for a supported measurement of THIS session. Anything else
// (missing report, other session, demo seed) is unknown, never 0.
export function viewerCountOrUnknown(
  report:
    | {
        session_id?: string;
        summary?: { latest_viewers?: number; sample_count?: number; latest_at?: string } | null;
      }
    | null
    | undefined,
  sessionID: string,
): number | null {
  const sum = report?.summary;
  const n = sum?.latest_viewers;
  // Measurement evidence is required: the API answers an empty aggregate (latest_viewers 0,
  // sample_count 0, no latest_at) when nothing was measured; that is unknown, not zero.
  const measured =
    typeof sum?.sample_count === "number" &&
    sum.sample_count > 0 &&
    typeof sum.latest_at === "string" &&
    sum.latest_at !== "";
  return report?.session_id === sessionID && measured && typeof n === "number" && Number.isFinite(n)
    ? n
    : null;
}
