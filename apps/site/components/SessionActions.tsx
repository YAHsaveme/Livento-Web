"use client";

import { useEffect, useState } from "react";
import { routePaths } from "@livento/web-contract";

import { deadlineRead, readPublicSession } from "@/lib/publicReads";

let refresh: Promise<boolean | null> | undefined;
function checkSession() {
  return (refresh ??= deadlineRead(readPublicSession)
    .promise.catch(() => null)
    .finally(() => {
      refresh = undefined;
    }));
}

export function usePublicSession() {
  const [authenticated, setAuthenticated] = useState<boolean | null | undefined>(undefined);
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
  if (authenticated === undefined || authenticated === null)
    return (
      <span className="session-actions" aria-busy={authenticated === undefined}>
        {authenticated === undefined ? (
          <span role="status">Đang kiểm tra phiên…</span>
        ) : (
          <a className="button button-primary" href="/studio">
            Mở Studio
          </a>
        )}
      </span>
    );
  return authenticated ? (
    <span className="session-actions">
      <a className="button button-primary" href="/studio">
        Vào Studio
      </a>
    </span>
  ) : (
    <span className="session-actions">
      <a href={`${routePaths.login}?returnTo=%2Fstudio`}>Đăng nhập</a>
      <a className="button button-primary" href={routePaths.register}>
        Tạo tài khoản
      </a>
    </span>
  );
}
