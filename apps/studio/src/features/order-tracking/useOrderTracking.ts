import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { applyError, applySuccess, initialView, viewFor, type TrackingView } from "./adapter";

const POLL_MS = 8_000;
const FINAL = new Set(["disabled", "not_found", "expired", "forbidden"]);

// Reads the counts of ONE session. Polls every 8 s while `poll` and the tab is visible; stops
// when hidden, unmounted, or after an answer that asking again cannot change.
export function useOrderTracking(opts: {
  enabled: boolean;
  tenantID: string;
  sessionID: string;
  poll: boolean;
}) {
  const { enabled, tenantID, sessionID, poll } = opts;
  const active = enabled && Boolean(tenantID && sessionID);
  const key = `${tenantID}|${sessionID}`;
  const [stored, setStored] = useState<TrackingView>(() => initialView(key));
  const view = viewFor(stored, key);
  const inFlight = useRef<AbortController | null>(null);

  // force: drop the request in flight (new session, manual retry). A poll tick never stacks.
  const load = useCallback(
    (force = true) => {
      if (!active) return;
      if (inFlight.current && !force) return;
      inFlight.current?.abort();
      const c = new AbortController();
      inFlight.current = c;
      api
        .getOrderTracking(tenantID, sessionID, c.signal)
        .then((data) => {
          if (c.signal.aborted) return;
          setStored((v) => applySuccess(viewFor(v, key), data));
        })
        .catch((error: unknown) => {
          if (c.signal.aborted) return;
          setStored((v) => applyError(viewFor(v, key), error));
        })
        .finally(() => {
          if (inFlight.current === c) inFlight.current = null;
        });
    },
    [active, tenantID, sessionID, key],
  );

  useEffect(() => {
    if (!active) return;
    load();
    return () => {
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [active, load]);

  const stop = FINAL.has(view.status) || view.data?.coverage.state === "complete";
  useEffect(() => {
    if (!active || !poll || stop || typeof document === "undefined") return;
    let timer: number | undefined;
    const start = () => {
      if (timer === undefined) timer = window.setInterval(() => load(false), POLL_MS);
    };
    const halt = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") return halt();
      load(false);
      start();
    };
    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      halt();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, poll, stop, load]);

  return { view, reload: () => load(true) };
}
