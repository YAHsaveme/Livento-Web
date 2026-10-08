import { hasPlatformClaim } from "./session";
import { parseDashboard, queryString, type Dashboard, type DashboardQuery } from "./contracts";

export class PlatformReadError extends Error {
  constructor(public status: number) {
    super("PLATFORM_READ_FAILED");
  }
}

// This client captures the separate admin identity. It never refreshes a merchant session or
// delegates to the merchant transport, including when development demo flags are enabled.
export async function readDashboard(
  token: string,
  query: DashboardQuery,
  signal: AbortSignal,
): Promise<Dashboard> {
  if (!hasPlatformClaim(token)) throw new PlatformReadError(403);
  const params = queryString(query);
  const base = (import.meta.env.VITE_LIVENTO_API_BASE_URL || "/api/v1").replace(/\/$/, "");
  const response = await fetch(`${base}/platform-admin/dashboard?${params}`, {
    method: "GET",
    signal,
    credentials: "omit",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "X-Livento-Client": "web" },
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  const data = parseDashboard(await response.json());
  if (
    Date.parse(data.window.from) !== Date.parse(query.from) ||
    Date.parse(data.window.to) !== Date.parse(query.to) ||
    data.merchants.limit !== query.limit ||
    data.merchants.offset !== query.offset
  )
    throw new Error("MISMATCHED_RESPONSE_SCOPE");
  return data;
}

// Operator email/password exchange. Same isolation as readDashboard: no cookies, no merchant transport.
export async function loginPlatformAdmin(email: string, password: string): Promise<string> {
  const base = (import.meta.env.VITE_LIVENTO_API_BASE_URL || "/api/v1").replace(/\/$/, "");
  const response = await fetch(`${base}/platform-admin/login`, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Livento-Client": "web" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new PlatformReadError(response.status);
  const body: unknown = await response.json();
  const token =
    body && typeof body === "object" ? (body as { access_token?: unknown }).access_token : "";
  if (typeof token !== "string" || !hasPlatformClaim(token)) throw new PlatformReadError(502);
  return token;
}
