import { safeReturnPath } from "./auth.ts";

export type OriginConfiguration = { appOrigin: string; publicOrigin: string };
export type AppUrlOptions = { returnTo?: string; query?: Record<string, string> };

function checkedOrigin(value: string): string {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new TypeError("Expected an HTTP origin without a path or credentials");
  return url.origin;
}
function checkedPath(value: string): string {
  // Reuse the existing validator without changing its normalization/fallback semantics.
  // Two distinct fallbacks distinguish invalid input from a legitimate fallback path.
  const first = safeReturnPath(value, "/__origin_invalid_a");
  if (first !== safeReturnPath(value, "/__origin_invalid_b"))
    throw new TypeError("Expected a local app path");
  return first;
}

/** Configuration is injected by consumers. This module selects no production host (H1 OPEN). */
export function createOriginResolvers(config: OriginConfiguration) {
  const appOrigin = checkedOrigin(config.appOrigin);
  const publicOrigin = checkedOrigin(config.publicOrigin);
  const resolve = (pathname: string, origin: string): string =>
    appOrigin === publicOrigin ? pathname : origin + pathname;
  return {
    resolveAppUrl(pathname: string, opts: AppUrlOptions = {}): string {
      const url = new URL(checkedPath(pathname), appOrigin);
      for (const [key, value] of Object.entries(opts.query ?? {})) {
        if (key === "returnTo") throw new TypeError("Pass returnTo through its validated option");
        url.searchParams.set(key, value);
      }
      if (opts.returnTo !== undefined) url.searchParams.set("returnTo", checkedPath(opts.returnTo));
      return resolve(url.pathname + url.search + url.hash, appOrigin);
    },
    resolvePublicUrl(pathname: string): string {
      return resolve(checkedPath(pathname), publicOrigin);
    },
  };
}

// Host-agnostic same-origin defaults. Consumers with topology configuration use the factory.
export const { resolveAppUrl, resolvePublicUrl } = createOriginResolvers({
  appOrigin: "https://livento.invalid",
  publicOrigin: "https://livento.invalid",
});
