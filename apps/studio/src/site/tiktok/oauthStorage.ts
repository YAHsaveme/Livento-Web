const tenantKey = "livento.tiktok.oauth.tenant_id";

export function rememberTikTokOAuthTenant(tenantID: string) {
  window.sessionStorage.setItem(tenantKey, tenantID);
}

export function readTikTokOAuthTenant() {
  return window.sessionStorage.getItem(tenantKey)?.trim() || "";
}

export function clearTikTokOAuthTenant() {
  window.sessionStorage.removeItem(tenantKey);
}
