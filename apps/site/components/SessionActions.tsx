"use client";

import { useEffect, useState } from "react";
import { routePaths } from "@livento/web-contract";

let refresh: Promise<boolean> | undefined;
function checkSession() {
  return (refresh ??= fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Livento-Client": "web" },
    body: "{}",
  })
    .then(async (response) => {
      if (!response.ok) return false;
      const payload = await response.json();
      return Boolean((payload.data ?? payload)?.access_token);
    })
    .catch(() => false)
    .finally(() => {
      refresh = undefined;
    }));
}

export function usePublicSession() {
  const [authenticated, setAuthenticated] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void checkSession().then((value) => {
      if (active) setAuthenticated(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return authenticated;
}

export function SessionActions() {
  const authenticated = usePublicSession();
  if (authenticated === undefined) return null;
  return authenticated ? (
    <a className="button button-primary" href="/studio">
      Vào Studio
    </a>
  ) : (
    <>
      <a href={`${routePaths.login}?returnTo=%2Fstudio`}>Đăng nhập</a>
      <a className="button button-primary" href={routePaths.register}>
        Tạo tài khoản
      </a>
    </>
  );
}
