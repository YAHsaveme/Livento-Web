import { liventoBrand } from "@livento/web-contract";

type PublicSiteContext = {
  configuredOrigin?: string;
  currentOrigin?: string;
  isDev?: boolean;
};

function safeOrigin(value: string | undefined, allowHttp: boolean) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(allowHttp && loopback && url.protocol === "http:"))
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function resolvePublicSiteOrigin({
  configuredOrigin,
  currentOrigin = liventoBrand.publicOrigin,
  isDev = false,
}: PublicSiteContext = {}) {
  const configured = safeOrigin(configuredOrigin, isDev);
  if (configured) return configured;

  try {
    const current = new URL(currentOrigin);
    if (
      (current.protocol === "http:" || current.protocol === "https:") &&
      current.href === `${current.origin}/`
    ) {
      const loopback = current.hostname === "localhost" || current.hostname === "127.0.0.1";
      if (isDev && loopback) return `${current.protocol}//${current.hostname}:4180`;
      if (!isDev) return current.origin;
    }
  } catch {
    // Fall through to the canonical public Site origin.
  }

  return liventoBrand.publicOrigin;
}

export function publicSiteHref(path = "/", context?: PublicSiteContext) {
  const runtimeContext: PublicSiteContext = context ?? {
    configuredOrigin: import.meta.env?.VITE_LIVENTO_SITE_ORIGIN,
    currentOrigin:
      typeof window === "undefined" ? liventoBrand.publicOrigin : window.location.origin,
    isDev: Boolean(import.meta.env?.DEV),
  };
  return new URL(path, resolvePublicSiteOrigin(runtimeContext)).toString();
}
