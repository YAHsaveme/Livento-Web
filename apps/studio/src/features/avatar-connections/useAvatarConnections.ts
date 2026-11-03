import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { createSequencer } from "../order-tracking/adapter";
import {
  applyError,
  applySuccess,
  initialView,
  shouldLoad,
  viewFor,
  type PanelView,
} from "./adapter";

// Reads the connection list (providers + connections) and this workspace's custom avatars.
// Flag off / wrong role / no workspace: no request. Only the newest read of the newest
// workspace is adopted; a new read or an unmount aborts the one in flight.
export function useAvatarConnections(opts: {
  enabled: boolean;
  tenantID: string;
  canRead: boolean;
}) {
  const { enabled, tenantID, canRead } = opts;
  const active = shouldLoad({ enabled, tenantID, canRead });
  const key = tenantID;
  const [stored, setStored] = useState<PanelView>(() => initialView(key));
  const view = viewFor(stored, key);
  const seq = useRef(createSequencer()).current;
  const current = useRef(key);
  current.current = key;
  const inFlight = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    if (!active) return;
    inFlight.current?.abort();
    const c = new AbortController();
    inFlight.current = c;
    const ticket = seq.next(key);
    Promise.all([
      api.getAvatarConnections(tenantID, c.signal),
      api.getByokAvatars(tenantID, c.signal),
    ])
      .then(([list, avatars]) => {
        if (c.signal.aborted || !seq.isLatest(ticket, current.current)) return;
        setStored((v) => applySuccess(viewFor(v, key), { list, avatars }));
      })
      .catch((error: unknown) => {
        if (c.signal.aborted || !seq.isLatest(ticket, current.current)) return;
        setStored((v) => applyError(viewFor(v, key), error));
      });
  }, [active, tenantID, key, seq]);

  useEffect(() => {
    load();
    return () => {
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [load]);

  return { view, reload: load, active };
}
