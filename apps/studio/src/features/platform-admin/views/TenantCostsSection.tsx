import { useReducer, useRef } from "react";
import { readAdminTenantCosts } from "../client";
import * as mockData from "../mockData";
import {
  createSessionCostsQueryState,
  resolveSessionCostsQuery,
  sessionCostsCustomWindow,
  sessionCostsQueryReducer,
  sessionCostsWindowKey,
} from "../sessionCostsQuery";
import type { AdminTenantCosts } from "../tenantCostContracts";
import { useAdminQuery } from "../useAdminQuery";
import { ErrorBoundary } from "../../../studio/StudioFaults";
import { TenantCostsPanel } from "./TenantCostsPanel";

/** Same filter rules as the session costs (Vietnam days, at most 31, not in the future); window pinned per page. */
export function TenantCostsSection({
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
  const read = mock ? mockData.readAdminTenantCosts : readAdminTenantCosts;
  const state = useAdminQuery({
    token,
    key: `tenant-costs|${query.from}|${query.to}|${query.offset}|${revision}|${queryState.retry}`,
    load: (signal) => read(token, query, signal),
  });
  const last = useRef<AdminTenantCosts | null>(null);
  if (state.kind === "ready") last.current = state.data;
  return (
    <ErrorBoundary label="Chi phí theo gói và khách">
      <TenantCostsPanel
        state={state}
        stale={last.current}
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
