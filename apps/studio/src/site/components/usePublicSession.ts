import { useEffect, useState } from "react";
import { api } from "../../api";
import { subscribeAccessToken } from "../../api/transport";

export function usePublicSession() {
  const [authenticated, setAuthenticated] = useState(Boolean(api.token));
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
        .catch(() => undefined);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return authenticated;
}
