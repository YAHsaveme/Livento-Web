import { useEffect, useState } from "react";
import { api } from "../../api";
import { readConfigWithRetry } from "./configRetry";
import { OFF_CONFIG, type MediaOrderConfig } from "./model";

// Runtime flag from the API (GET .../media-orders/config), never a hardcoded switch. Any failure = off,
// so the entry point stays hidden and nothing errors while the API feature is switched off.
export function useMediaOrdersConfig(tenantID: string, ready: boolean): MediaOrderConfig {
  const [state, setState] = useState<{ key: string; config: MediaOrderConfig }>({
    key: "",
    config: OFF_CONFIG,
  });
  useEffect(() => {
    if (!ready || !tenantID) return;
    const c = new AbortController();
    readConfigWithRetry(
      () => api.getMediaOrderConfig(tenantID, c.signal),
      () => c.signal.aborted,
    )
      .then((config) => {
        if (config) setState({ key: tenantID, config });
      })
      .catch(() => {
        // getMediaOrderConfig already maps failures to off; this only guards a rejected promise (for example a test double).
      });
    return () => c.abort();
  }, [tenantID, ready]);
  return state.key === tenantID ? state.config : OFF_CONFIG;
}
