import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import {
  applyError,
  applySuccess,
  createTrackingPoller,
  initialView,
  pollMode,
  viewFor,
  type TrackingView,
} from "./adapter";

// Reads the counts of ONE session. Visibility rules live in createTrackingPoller (unit tested):
// nothing loads while the tab is hidden, hiding aborts the request in flight, showing reloads.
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
  const viewRef = useRef(view);
  viewRef.current = view;
  const inFlight = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
  }, []);

  // force: drop the request in flight (manual retry). A poll tick never stacks requests.
  const load = useCallback(
    (force = false) => {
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

  // A final answer (disabled/expired/forbidden/not found) or a complete coverage: stop asking.
  // Ended sessions keep polling while draining (late comments count for 24 h).
  const mode = pollMode(poll, view);

  useEffect(() => {
    if (!active || mode === "off" || typeof document === "undefined") return;
    const poller = createTrackingPoller({
      poll: mode === "poll",
      isVisible: () => document.visibilityState !== "hidden",
      hasData: () => viewRef.current.data !== null,
      load: () => load(),
      abort,
      every: (fn, ms) => {
        const timer = window.setInterval(fn, ms);
        return () => window.clearInterval(timer);
      },
    });
    const onVisibility = () => poller.visibilityChanged();
    poller.start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      poller.stop();
    };
  }, [active, mode, load, abort]);

  return { view, reload: () => load(true) };
}
