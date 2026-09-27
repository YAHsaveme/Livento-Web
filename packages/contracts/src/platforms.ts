import { liventoBrand } from "./brand.ts";

export const marketingPlatforms = [
  "TikTok",
  "YouTube",
  "Facebook",
  "Instagram",
  "Twitch",
  "Shopee Live",
  "Lazada Live",
  `Hotline ${liventoBrand.support.hotlineLabel}`,
  "LinkedIn Live",
  "X",
  "Kick",
  "Kênh riêng",
] as const;

/** Mirrors FacebookAuthorizationEvidence in Livento-API's local OpenAPI contract. */
export interface FacebookAuthorizationEvidence {
  source: "graph_user_permissions";
  checked_at: string;
  permissions: Record<string, "granted" | "declined" | "expired">;
}

/**
 * Server-derived Facebook comment access decision returned with a platform
 * connection. Clients render this state; they do not infer it from OAuth
 * metadata or choose the mode.
 */
export interface FacebookCommentAccess {
  mode: "DEVELOPMENT_TEST" | "PRODUCTION";
  allowed: boolean;
  development_eligible: boolean;
  production_approval_present: boolean;
  required_permissions: string[];
  missing_permissions?: string[];
  blocked_reason?: string;
}

export function readFacebookAuthorizationEvidence(
  value: unknown,
): FacebookAuthorizationEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const evidence = value as Record<string, unknown>;
  if (
    evidence.source !== "graph_user_permissions" ||
    typeof evidence.checked_at !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T/.test(evidence.checked_at) ||
    !Number.isFinite(Date.parse(evidence.checked_at)) ||
    !evidence.permissions ||
    typeof evidence.permissions !== "object" ||
    Array.isArray(evidence.permissions)
  ) {
    return null;
  }
  const entries = Object.entries(evidence.permissions);
  if (
    entries.some(
      ([permission, status]) =>
        !permission || (status !== "granted" && status !== "declined" && status !== "expired"),
    )
  ) {
    return null;
  }
  return {
    source: "graph_user_permissions",
    checked_at: evidence.checked_at,
    permissions: Object.fromEntries(entries) as FacebookAuthorizationEvidence["permissions"],
  };
}
