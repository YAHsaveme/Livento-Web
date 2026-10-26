import type { LiveCreditState, LiveCreditSummary } from "../types";
import { merchantOutcomesFlag } from "../features/merchant-outcomes/availability";
import { ApiError } from "./errors";
import type { ApiTransport } from "./transport";

// P0-FB-018 S7. Read-only. The API speaks exact milliseconds (unit "ms"); this client never
// converts to a credit number, a price or a rounded figure (H1).

function ms(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

// Only the balance may be negative (an overdraw); every other duration must be >= 0.
function signedMs(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function validCreditDate(value: unknown): string | null {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
}

export function parseLiveCreditSummary(raw: unknown): LiveCreditSummary {
  const body = raw as Record<string, unknown> | null;
  if (typeof body !== "object" || body === null || body.unit !== "ms") {
    throw new ApiError("Dữ liệu credit không hợp lệ.", "LIVE_CREDIT_SHAPE", 502);
  }
  const sessions = Array.isArray(body.sessions) ? body.sessions : [];
  const adj = body.last_adjustment as Record<string, unknown> | null | undefined;
  return {
    balance_ms: signedMs(body.balance_ms),
    nearest_expires_at: validCreditDate(body.nearest_expires_at),
    lots: Array.isArray(body.lots)
      ? body.lots
          .filter((l): l is Record<string, unknown> => typeof l === "object" && l !== null)
          .filter(
            (l) =>
              text(l.id) !== null &&
              ms(l.remaining_ms) !== null &&
              validCreditDate(l.available_at) !== null &&
              (l.expires_at === null || validCreditDate(l.expires_at) !== null),
          )
          .map((l) => ({
            id: text(l.id) ?? "",
            granted_ms: ms(l.granted_ms),
            remaining_ms: ms(l.remaining_ms),
            available_at: validCreditDate(l.available_at),
            expires_at: validCreditDate(l.expires_at),
          }))
      : [],
    granted_ms: ms(body.granted_ms),
    used_ms: ms(body.used_ms),
    outstanding_lease_ms: ms(body.outstanding_lease_ms),
    sessions: sessions
      .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
      .map((s) => ({
        business_session_id: text(s.business_session_id) ?? "",
        generation: text(s.generation) ?? "",
        billed_ms: ms(s.billed_ms),
        settled_through: text(s.settled_through),
        stop_reason: text(s.stop_reason),
        finalized: s.finalized === true,
      })),
    last_adjustment:
      adj && typeof adj === "object"
        ? {
            reason_code: text(adj.reason_code) ?? "",
            direction: text(adj.direction) ?? "",
            amount_ms: ms(adj.amount_ms),
            created_at: text(adj.created_at),
          }
        : null,
  };
}

// Exact h:mm:ss from milliseconds. Hours are not capped (30 h shows 30:00:00). A sub-second
// remainder is shown as .mmm so 500 ms never reads as zero. Invalid input gives an em dash.
export function formatLiveCreditTime(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return "—";
  const totalSeconds = Math.floor(value / 1000);
  const frac = value % 1000;
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const base = `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return frac === 0 ? base : `${base}.${String(frac).padStart(3, "0")}`;
}

// The stop reason is read from the API session record only, never inferred from the balance.
export function entitlementExhausted(state: LiveCreditState, sessionID: string): boolean {
  return (
    state.kind === "ready" &&
    sessionID !== "" &&
    state.summary.sessions.some(
      (s) => s.business_session_id === sessionID && s.stop_reason === "entitlement_exhausted",
    )
  );
}

// Signed, exact: an overdraw must stay visible ("-0:05:00"), never hidden as a dash.
export function formatSignedLiveCreditTime(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) return "—";
  return value < 0 ? `-${formatLiveCreditTime(-value)}` : formatLiveCreditTime(value);
}

// Live Credit data belongs to the tenant it was read for. After a workspace switch the old
// tenant's entry must read as loading, never as the new tenant's data.
export interface LiveCreditEntry {
  tenantID: string;
  state: LiveCreditState;
  updatedAt?: string;
}

export function liveCreditForTenant(
  entry: LiveCreditEntry | null,
  tenantID: string,
): LiveCreditState {
  return entry && entry.tenantID === tenantID ? entry.state : { kind: "loading" };
}

interface ReadOptions {
  read: () => Promise<LiveCreditState>;
  onState: (state: LiveCreditState) => void;
  // Re-read period while open. Omit for a single read. The interval stops by itself once the
  // API says the feature is off or forbidden (nothing to refresh).
  intervalMs?: number;
  // Injected for tests; default to the global timers.
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  // Subscribe to "user came back" signals (focus/visibility); returns an unsubscribe.
  listen?: (refresh: () => void) => () => void;
}

// Reads once now, then every intervalMs and on listen() signals. Never overlaps two requests,
// ignores a response that lands after stop(). Returns stop().
export function startLiveCreditReads(options: ReadOptions): () => void {
  const setTimer = options.setTimer ?? ((fn, ms) => setInterval(fn, ms));
  const clearTimer = options.clearTimer ?? ((id) => clearInterval(id as number));
  let stopped = false;
  let inflight = false;
  let timer: unknown;
  const stopTimer = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
  };
  const tick = async () => {
    if (stopped || inflight) return;
    inflight = true;
    try {
      let state: LiveCreditState;
      try {
        state = await options.read();
      } catch {
        state = { kind: "unavailable" };
      }
      if (stopped) return;
      options.onState(state);
      if (state.kind === "off" || state.kind === "forbidden") stopTimer();
    } finally {
      inflight = false;
    }
  };
  void tick();
  if (options.intervalMs) timer = setTimer(() => void tick(), options.intervalMs);
  const unlisten = options.listen?.(() => void tick());
  return () => {
    stopped = true;
    stopTimer();
    unlisten?.();
  };
}

// 404/503 (route not mounted or billing disabled) and a non-JSON reply are "off": billing is
// disabled by default, so this is a quiet state, never an error. 403 is its own quiet state.
const offStatuses = new Set([404, 503]);

// P0-FB-021 (flag on): the API now says LIVE_CREDITS_DISABLED explicitly. Only that code is
// "off"; a bare 404/503 or a non-JSON reply is an outage/unknown, never proof of "disabled".
export const LIVE_CREDITS_DISABLED_CODE = "LIVE_CREDITS_DISABLED";

export function classifyLiveCreditError(error: unknown, outcomesFlag = false): LiveCreditState {
  if (error instanceof ApiError) {
    if (outcomesFlag) {
      if (error.code === LIVE_CREDITS_DISABLED_CODE) return { kind: "off" };
      if (error.status === 403 && error.code !== "NETWORK_ERROR") return { kind: "forbidden" };
      return { kind: "unavailable" };
    }
    if (error.code === "INVALID_CONTENT_TYPE") return { kind: "off" };
    if (error.status === 403 && error.code !== "NETWORK_ERROR") return { kind: "forbidden" };
    if (offStatuses.has(error.status) && error.code !== "NETWORK_ERROR") return { kind: "off" };
  }
  return { kind: "unavailable" };
}

export function createLiveCreditsApi(transport: ApiTransport) {
  return {
    async getLiveCreditSummary(
      tenantID: string,
      outcomesFlag = merchantOutcomesFlag(),
    ): Promise<LiveCreditState> {
      try {
        const raw = await transport.request<unknown>(
          `/workspaces/${encodeURIComponent(tenantID)}/live-credits/summary`,
          { optional: true },
        );
        return { kind: "ready", summary: parseLiveCreditSummary(raw) };
      } catch (error) {
        return classifyLiveCreditError(error, outcomesFlag);
      }
    },
  };
}
