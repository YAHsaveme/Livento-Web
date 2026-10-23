import { useEffect, useState } from "react";
import { api } from "../../api";
import { subscribeAccessToken } from "../../api/transport";

// undefined = still checking: callers show neither Login nor Studio yet.
// `probe: false` only follows the token that already exists (no refresh request): for UI that
// must stay silent on screens where the app itself decides about the session (e.g. Studio).
export function usePublicSession({ probe = true }: { probe?: boolean } = {}) {
  const [authenticated, setAuthenticated] = useState<boolean | undefined>(
    api.token ? true : probe ? undefined : false,
  );
  useEffect(() => {
    let active = true;
    const update = () => {
      if (active) setAuthenticated(Boolean(api.token));
    };
    const unsubscribe = subscribeAccessToken(update);
    if (probe && !api.token)
      void api
        .refreshSession()
        .then(update)
        .catch(() => active && setAuthenticated(false));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [probe]);
  return authenticated;
}
