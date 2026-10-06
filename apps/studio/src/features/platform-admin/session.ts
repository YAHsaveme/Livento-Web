const storageKey = "livento.platform_admin.access_token";
const listeners = new Set<() => void>();
let currentToken: string | undefined;

function claimsFor(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) throw new Error("INVALID_TOKEN");
  const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const bytes = Uint8Array.from(
    atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")),
    (char) => char.charCodeAt(0),
  );
  const claims: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!claims || typeof claims !== "object" || Array.isArray(claims))
    throw new Error("INVALID_TOKEN");
  return claims as Record<string, unknown>;
}

export function isPlatformToken(token: string): boolean {
  try {
    const claims = claimsFor(token);
    return claims.token_type === "platform_admin" || claims.role === "platform_admin";
  } catch {
    return false;
  }
}

// A presentation gate only. The dedicated API verifies signature, issuer, audience and allowlist.
export function hasPlatformClaim(token: string, now = Date.now()): boolean {
  try {
    const claims = claimsFor(token);
    return (
      claims.token_type === "platform_admin" &&
      claims.role === "platform_admin" &&
      claims.iss === "livento-platform-admin" &&
      (claims.aud === "livento-platform-admin-api" ||
        (Array.isArray(claims.aud) &&
          claims.aud.every((audience) => typeof audience === "string") &&
          claims.aud.includes("livento-platform-admin-api"))) &&
      typeof claims.sub === "string" &&
      claims.sub.length > 0 &&
      typeof claims.exp === "number" &&
      Number.isFinite(claims.exp) &&
      claims.exp * 1000 > now
    );
  } catch {
    return false;
  }
}

export function platformTokenExpiresAt(token: string): number {
  try {
    return Number(claimsFor(token).exp) * 1000;
  } catch {
    return 0;
  }
}

export const platformSession = {
  read(): string {
    if (currentToken === undefined) {
      try {
        currentToken = window.sessionStorage.getItem(storageKey) || "";
      } catch {
        currentToken = "";
      }
    }
    return currentToken;
  },
  set(token: string): void {
    currentToken = token.trim();
    try {
      if (currentToken) window.sessionStorage.setItem(storageKey, currentToken);
      else window.sessionStorage.removeItem(storageKey);
    } catch {
      // A browser denying storage can still use the current in-memory session.
    }
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function platformAdminFlag(): boolean {
  return import.meta.env.VITE_P0_PLATFORM_ADMIN_ENABLED === "true";
}
