import { useEffect, useState } from "react";
import { api } from "../../api";
import { subscribeAccessToken } from "../../api/transport";

// undefined = still checking: callers show neither Login nor Studio yet.
export function usePublicSession() {
  const [authenticated, setAuthenticated] = useState<boolean | undefined>(
    api.token ? true : undefined,
  );
  useEffect(() => {
    let active = true;
    const update = () => {
      if (active) setAuthenticated(Boolean(api.token));
    };
    const unsubscribe = subscribeAccessToken(update);
    if (!api.token)
      void api
        .refreshSession()
        .then(update)
        .catch(() => active && setAuthenticated(false));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return authenticated;
}
