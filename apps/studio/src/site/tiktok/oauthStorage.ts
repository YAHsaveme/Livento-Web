const requestKey = "livento.tiktok.oauth.request";
interface TikTokOAuthRequest {
  tenantID: string;
  state: string;
  createdAt: number;
}
export function rememberTikTokOAuthTenant(tenantID: string, state: string) {
  if (!tenantID.trim() || !state.trim()) throw new Error("Thiếu thông tin yêu cầu kết nối TikTok.");
  window.sessionStorage.setItem(
    requestKey,
    JSON.stringify({ tenantID, state, createdAt: Date.now() }),
  );
}
export function readTikTokOAuthRequest(): TikTokOAuthRequest | null {
  try {
    const raw = window.sessionStorage.getItem(requestKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as TikTokOAuthRequest;
    const age = Date.now() - value.createdAt;
    if (
      typeof value.tenantID !== "string" ||
      !value.tenantID.trim() ||
      typeof value.state !== "string" ||
      !value.state.trim() ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > 15 * 60 * 1000
    )
      return null;
    return value;
  } catch {
    return null;
  }
}
export function clearTikTokOAuthTenant() {
  try {
    window.sessionStorage.removeItem(requestKey);
    window.sessionStorage.removeItem("livento.tiktok.oauth.tenant_id");
  } catch {
    /* URL cleanup and callback feedback still work without storage. */
  }
}
