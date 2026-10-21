import { useReducer } from "react";
import { readAdminSessionCosts } from "../client";
import * as mockData from "../mockData";
import {
  createSessionCostsQueryState,
  resolveSessionCostsQuery,
  sessionCostsCustomWindow,
  sessionCostsQueryKey,
  sessionCostsQueryReducer,
  sessionCostsWindowKey,
} from "../sessionCostsQuery";
import { useAdminQuery } from "../useAdminQuery";
import { ErrorBoundary } from "../../../studio/StudioFaults";
import { SessionCostsPanel } from "./SessionCostsPanel";

/**
 * Owns its filter and request identity. A retry changes only the request identity, preserving a valid
 * custom window, page offset, and its captured reference time.
 */
export function SessionCostsSection({
  token,
  mock,
  window: globalWindow,
  revision,
}: {
  token: string;
  mock: boolean;
  window: { from: string; to: string };
  revision: number;
}) {
  const [queryState, dispatch] = useReducer(
    sessionCostsQueryReducer,
    Date.now(),
    createSessionCostsQueryState,
  );
  const query = resolveSessionCostsQuery(queryState, globalWindow);
  const custom = sessionCostsCustomWindow(queryState);
  const read = mock ? mockData.readAdminSessionCosts : readAdminSessionCosts;
  const state = useAdminQuery({
    token,
    key: sessionCostsQueryKey(query, revision, queryState.retry),
    load: (signal) => read(token, query, signal),
  });
  return (
    <ErrorBoundary label="Chi phí theo phiên">
      <SessionCostsPanel
        state={state}
        fromDay={queryState.days.from}
        toDay={queryState.days.to}
        rangeProblem={
          queryState.days.from && queryState.days.to
            ? custom
              ? ""
              : "invalid"
            : queryState.days.from || queryState.days.to
              ? "missing"
              : ""
        }
        onDaysChange={(from, to) => {
          dispatch({ type: "daysChanged", from, to, now: Date.now() });
        }}
        onPageChange={(offset) =>
          dispatch({ type: "pageChanged", offset, windowKey: sessionCostsWindowKey(globalWindow) })
        }
        onRetry={() => dispatch({ type: "retry" })}
      />
    </ErrorBoundary>
  );
}
