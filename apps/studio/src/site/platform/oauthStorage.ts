import type { Platform } from "../../types";

const storageKey = "livento.platform_oauth_request";

interface PlatformOAuthRequest {
  tenantID: string;
  platform: Platform;
  createdAt: number;
}

export function rememberPlatformOAuthRequest(tenantID: string, platform: Platform) {
  const value: PlatformOAuthRequest = { tenantID, platform, createdAt: Date.now() };
  window.sessionStorage.setItem(storageKey, JSON.stringify(value));
}

export function readPlatformOAuthRequest(): PlatformOAuthRequest | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as PlatformOAuthRequest;
    if (!value.tenantID || !value.platform || Date.now() - value.createdAt > 15 * 60 * 1000) {
      clearPlatformOAuthRequest();
      return null;
    }
    return value;
  } catch {
    clearPlatformOAuthRequest();
    return null;
  }
}

export function clearPlatformOAuthRequest() {
  window.sessionStorage.removeItem(storageKey);
}
