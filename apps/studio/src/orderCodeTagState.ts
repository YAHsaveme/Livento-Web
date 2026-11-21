// Pure rules for the live order-code tag: when it shows, how long a stale code is held,
// and how polling backs off. No timers or DOM here so the rules are unit-testable.
export const OVERLAY_HOLD_MS = 10_000;
const POLL_DELAYS_MS = [2_000, 3_000, 5_000];
const CODE_PATTERN = /^[A-Z][A-Z0-9]{1,7}$/;

export type OverlayState = { code: string | null; lastOkAt: number | null; failures: number };
export type PollResult = { ok: true; code: string | null } | { ok: false };

export const initialOverlayState: OverlayState = { code: null, lastOkAt: null, failures: 0 };

// A well-formed answer is {"v":1,"code":"A01"|null,...}; anything else counts as a failed poll.
export function parseOverlayPayload(payload: unknown): PollResult {
  if (typeof payload !== "object" || payload === null) return { ok: false };
  const { v, code } = payload as { v?: unknown; code?: unknown };
  if (v !== 1) return { ok: false };
  if (code === null || code === undefined) return { ok: true, code: null };
  if (typeof code === "string" && CODE_PATTERN.test(code)) return { ok: true, code };
  return { ok: false };
}

export function applyPoll(state: OverlayState, result: PollResult, now: number): OverlayState {
  if (result.ok) return { code: result.code, lastOkAt: now, failures: 0 };
  return { ...state, failures: state.failures + 1 };
}

// The code to draw: the latest answer while polling works, the last good one for at most
// OVERLAY_HOLD_MS after the last success while polling fails, then nothing.
export function visibleCode(state: OverlayState, now: number): string | null {
  if (state.code === null || state.lastOkAt === null) return null;
  if (state.failures === 0) return state.code;
  return now - state.lastOkAt <= OVERLAY_HOLD_MS ? state.code : null;
}

// Next poll delay: 2s while healthy, then 3s, then 5s after consecutive failures.
export function pollDelay(failures: number): number {
  return POLL_DELAYS_MS[Math.min(Math.max(failures, 0), POLL_DELAYS_MS.length - 1)];
}

// Ms until a held code must be hidden (0 when nothing is held).
export function holdRemaining(state: OverlayState, now: number): number {
  if (state.failures === 0 || state.lastOkAt === null || state.code === null) return 0;
  return Math.max(0, state.lastOkAt + OVERLAY_HOLD_MS - now);
}
