import { normalizeRoutePath, routeManifest, shadowRouteStatus } from "@livento/web-contract";

const defaultLegacyOrigin = "http://127.0.0.1:4174";

export function legacyOrigin() {
  const raw = process.env.NEXT_PUBLIC_LIVENTO_VITE_ORIGIN?.trim() || defaultLegacyOrigin;
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
      return defaultLegacyOrigin;
    return url.origin;
  } catch {
    return defaultLegacyOrigin;
  }
}

export function legacyStudioHref(params?: Record<string, string>) {
  const url = new URL("/studio", legacyOrigin());
  Object.entries(params ?? {}).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

export function migrationHref(href: string) {
  const [pathWithQuery, hash = ""] = href.split("#", 2);
  const pathname = normalizeRoutePath(pathWithQuery.split("?", 1)[0] || "/");
  const route = routeManifest.find((item) => item.path === pathname);
  if (!route || shadowRouteStatus[route.id].status !== "planned") return href;
  const url = new URL(pathWithQuery || "/", legacyOrigin());
  url.hash = hash;
  return url.toString();
}
