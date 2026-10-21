import { useState } from "react";
import { readAdminSessionCosts } from "../client";
import * as mockData from "../mockData";
import { costDayWindow } from "../sessionCostContracts";
import { useAdminQuery } from "../useAdminQuery";
import { ErrorBoundary } from "../../../studio/StudioFaults";
import { SessionCostsPanel } from "./SessionCostsPanel";

const limit = 25;
/**
 * Owns its own query so the dashboard only mounts it. Remount (key) on a new global window resets the page.
 * An optional day filter overrides the global window; an unusable filter falls back to it.
 */
export function SessionCostsSection({
  token,
  mock,
  window: globalWindow,
  revision,
  onRetry,
}: {
  token: string;
  mock: boolean;
  window: { from: string; to: string };
  revision: number;
  onRetry: () => void;
}) {
  const [days, setDays] = useState({ from: "", to: "" });
  const [filterNow, setFilterNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const custom = days.from && days.to ? costDayWindow(days.from, days.to, filterNow) : null;
  const range = custom ?? globalWindow;
  const query = { ...range, limit, offset };
  const read = mock ? mockData.readAdminSessionCosts : readAdminSessionCosts;
  const state = useAdminQuery({
    token,
    key: `session-costs|${query.from}|${query.to}|${offset}|${revision}`,
    load: (signal) => read(token, query, signal),
  });
  return (
    <ErrorBoundary label="Chi phí theo phiên">
      <SessionCostsPanel
        state={state}
        fromDay={days.from}
        toDay={days.to}
        rangeProblem={
          days.from && days.to ? (custom ? "" : "invalid") : days.from || days.to ? "missing" : ""
        }
        onDaysChange={(from, to) => {
          setDays({ from, to });
          setFilterNow(Date.now());
          setOffset(0);
        }}
        onPageChange={setOffset}
        onRetry={onRetry}
      />
    </ErrorBoundary>
  );
}
