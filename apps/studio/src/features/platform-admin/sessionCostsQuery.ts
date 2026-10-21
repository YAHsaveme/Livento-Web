import { costDayWindow, type SessionCostsQuery } from "./sessionCostContracts.ts";

const limit = 25;

export type SessionCostsQueryState = {
  days: { from: string; to: string };
  filterNow: number;
  offset: number;
  retry: number;
};

export type SessionCostsQueryAction =
  | { type: "daysChanged"; from: string; to: string; now: number }
  | { type: "pageChanged"; offset: number }
  | { type: "retry" };

export function createSessionCostsQueryState(filterNow = Date.now()): SessionCostsQueryState {
  return { days: { from: "", to: "" }, filterNow, offset: 0, retry: 0 };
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
      };
    case "pageChanged":
      return { ...state, offset: action.offset };
    case "retry":
      return { ...state, retry: state.retry + 1 };
  }
}

export function resolveSessionCostsQuery(
  state: SessionCostsQueryState,
  globalWindow: { from: string; to: string },
): SessionCostsQuery {
  const custom = sessionCostsCustomWindow(state);
  return { ...(custom ?? globalWindow), limit, offset: state.offset };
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
