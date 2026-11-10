import { adminBase } from "./client.ts";
import { hasPlatformClaim } from "./session.ts";

export interface SystemFlag {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
}

// Strict on purpose: a malformed answer shows nothing rather than a wrong "bật/tắt".
export function parseSystemFlags(data: unknown): SystemFlag[] | null {
  const flags = (data as { flags?: unknown } | null)?.flags;
  if (!Array.isArray(flags)) return null;
  const out: SystemFlag[] = [];
  for (const f of flags) {
    if (
      !f ||
      typeof f.key !== "string" ||
      typeof f.label !== "string" ||
      typeof f.description !== "string" ||
      typeof f.enabled !== "boolean"
    )
      return null;
    out.push({ key: f.key, label: f.label, description: f.description, enabled: f.enabled });
  }
  return out;
}

export type SystemFlagsResult =
  | { kind: "ok"; flags: SystemFlag[] }
  | { kind: "unsupported" } // older API without the route (version skew): not an error
  | { kind: "error" };

export async function readSystemFlags(
  token: string,
  signal: AbortSignal,
): Promise<SystemFlagsResult> {
  if (!hasPlatformClaim(token)) return { kind: "error" };
  try {
    const response = await fetch(`${adminBase()}/platform-admin/system-flags`, {
      signal,
      credentials: "omit",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 404) return { kind: "unsupported" };
    if (!response.ok) return { kind: "error" };
    const flags = parseSystemFlags(await response.json());
    return flags ? { kind: "ok", flags } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}
