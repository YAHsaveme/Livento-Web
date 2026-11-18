import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { CLOSERS_LIMIT, classifyError, createTrackingPoller, type ErrorKind } from "./adapter";
import type { OrderClosers } from "./types";

type State = { key: string; data: OrderClosers | null; error: ErrorKind | null; loading: boolean };
type Erase = "idle" | "busy" | "failed";

// Reads who closed for ONE session on the same cadence and visibility rules as the counts.
// A failed refresh keeps the last list (the error shows alone only without data). Nothing is logged.
export function useOrderClosers(opts: {
  tenantID: string;
  sessionID: string;
  poll: boolean;
  enabled: boolean;
}) {
  const { tenantID, sessionID, poll, enabled } = opts;
  const key = `${tenantID}|${sessionID}`;
  const [stored, setStored] = useState<State>({ key, data: null, error: null, loading: true });
  const [erase, setErase] = useState<Erase>("idle");
  const state = stored.key === key ? stored : { key, data: null, error: null, loading: true };
  const dataRef = useRef(state.data);
  dataRef.current = state.data;
  const inFlight = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
  }, []);

  const load = useCallback(
    (force = false) => {
      if (inFlight.current && !force) return;
      inFlight.current?.abort();
      const c = new AbortController();
      inFlight.current = c;
      api
        .getOrderClosers(tenantID, sessionID, CLOSERS_LIMIT, c.signal)
        .then((data) => {
          if (!c.signal.aborted) setStored({ key, data, error: null, loading: false });
        })
        .catch((e: unknown) => {
          if (c.signal.aborted) return;
          setStored((v) => ({
            key,
            data: v.key === key ? v.data : null,
            error: classifyError(e),
            loading: false,
          }));
        })
        .finally(() => {
          if (inFlight.current === c) inFlight.current = null;
        });
    },
    [tenantID, sessionID, key],
  );

  useEffect(() => {
    if (!enabled || !tenantID || !sessionID || typeof document === "undefined") return;
    const poller = createTrackingPoller({
      poll,
      isVisible: () => document.visibilityState !== "hidden",
      hasData: () => dataRef.current !== null,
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
  }, [enabled, tenantID, sessionID, poll, load, abort]);

  // authorID undefined = the whole session. Reloads the list once the server confirmed.
  const remove = useCallback(
    async (authorID?: string) => {
      setErase("busy");
      try {
        await api.deleteOrderClosers(tenantID, sessionID, authorID);
        setErase("idle");
        load(true);
      } catch {
        setErase("failed");
      }
    },
    [tenantID, sessionID, load],
  );

  return { ...state, erase, remove, reload: () => load(true) };
}
