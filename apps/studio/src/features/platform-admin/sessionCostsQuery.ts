import { costDayWindow, type SessionCostsQuery } from "./sessionCostContracts.ts";

const limit = 25;

export type SessionCostsQueryState = {
  days: { from: string; to: string };
  filterNow: number;
  offset: number;
  /** Shared-window key the page offset belongs to; the offset is dropped when that window moves on. */
  offsetWindowKey: string;
  retry: number;
};

export type SessionCostsQueryAction =
  | { type: "daysChanged"; from: string; to: string; now: number }
  | { type: "pageChanged"; offset: number; windowKey: string }
  | { type: "retry" };

export function createSessionCostsQueryState(filterNow = Date.now()): SessionCostsQueryState {
  return { days: { from: "", to: "" }, filterNow, offset: 0, offsetWindowKey: "", retry: 0 };
}

export function sessionCostsQueryReducer(
  state: SessionCostsQueryState,
  action: SessionCostsQueryAction,
): SessionCostsQueryState {
  switch (action.type) {
    case "daysChanged":
      return {
        ...state,
        days: { from: action.from, to: action.to },
        filterNow: action.now,
        offset: 0,
        offsetWindowKey: "",
      };
    case "pageChanged":
      return { ...state, offset: action.offset, offsetWindowKey: action.windowKey };
    case "retry":
      return { ...state, retry: state.retry + 1 };
  }
}

export function resolveSessionCostsQuery(
  state: SessionCostsQueryState,
  globalWindow: { from: string; to: string },
): SessionCostsQuery {
  const custom = sessionCostsCustomWindow(state);
  // A custom window is stable, so its page offset stays. The shared default window moves on every global
  // refresh: an offset chosen under an older window would point past the new data, so start at page 1.
  const offset =
    custom || state.offsetWindowKey === sessionCostsWindowKey(globalWindow) ? state.offset : 0;
  return { ...(custom ?? globalWindow), limit, offset };
}

export function sessionCostsWindowKey(window: { from: string; to: string }): string {
  return `${window.from}|${window.to}`;
}

export function sessionCostsCustomWindow(
  state: SessionCostsQueryState,
): { from: string; to: string } | null {
  return state.days.from && state.days.to
    ? costDayWindow(state.days.from, state.days.to, state.filterNow)
    : null;
}

export function sessionCostsQueryKey(
  query: SessionCostsQuery,
  revision: number,
  retry: number,
): string {
  return `session-costs|${query.from}|${query.to}|${query.offset}|${revision}|${retry}`;
}
