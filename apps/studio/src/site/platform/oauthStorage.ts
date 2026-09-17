import type { Platform } from "../../types";

const storageKey = "livento.platform_oauth_request";

interface PlatformOAuthRequest {
  tenantID: string;
  platform: Platform;
  createdAt: number;
  state: string;
}

export function rememberPlatformOAuthRequest(tenantID: string, platform: Platform, state: string) {
  if (!tenantID.trim() || !state.trim()) throw new Error("Thiếu thông tin yêu cầu kết nối.");
  const value: PlatformOAuthRequest = { tenantID, platform, state, createdAt: Date.now() };
  window.sessionStorage.setItem(storageKey, JSON.stringify(value));
}

export function readPlatformOAuthRequest(): PlatformOAuthRequest | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as PlatformOAuthRequest;
    const age = Date.now() - value.createdAt;
    if (
      typeof value.tenantID !== "string" ||
      !value.tenantID.trim() ||
      !["youtube", "facebook", "twitch", "tiktok_shop"].includes(value.platform) ||
      typeof value.state !== "string" ||
      !value.state.trim() ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > 15 * 60 * 1000
    ) {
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
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    /* Callback feedback remains available. */
  }
}
