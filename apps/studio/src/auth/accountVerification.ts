export const currentLegalVersion = "2026-10-21";

export function needsAccountVerification(token: string): boolean {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")));
    // Legacy tokens are rejected by the API and redirected on the explicit error;
    // this hint must not replace the server's authorization decision.
    return (
      "email_verified" in claims &&
      (claims.email_verified !== true || claims.legal_version !== currentLegalVersion)
    );
  } catch {
    return false;
  }
}

export function verificationReturnPath(returnTo: string): string {
  return `/studio?verify=1&returnTo=${encodeURIComponent(returnTo)}`;
}
