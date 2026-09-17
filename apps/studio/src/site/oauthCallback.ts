export function captureOAuthCallback(search: string) {
  const params = new URLSearchParams(search);
  return {
    code: (params.get("code") || params.get("auth_code") || "").trim(),
    oauthState: params.get("state")?.trim() || "",
    oauthError: params.get("error")?.trim() || "",
    errorDescription: params.get("error_description")?.trim() || "",
  };
}

// Keep both successes and failures through StrictMode remounts. A failed exchange
// may already have consumed its code upstream; the user must start a new request.
export function createOAuthExchangeOnce<T>() {
  const entries = new Map<string, { expiresAt: number; promise: Promise<T> }>();
  return (identity: string[], exchange: () => Promise<T>) => {
    const now = Date.now();
    for (const [key, entry] of entries) if (entry.expiresAt <= now) entries.delete(key);
    const key = JSON.stringify(identity);
    const existing = entries.get(key);
    if (existing) return existing.promise;
    const promise = Promise.resolve().then(exchange);
    entries.set(key, { expiresAt: now + 15 * 60 * 1000, promise });
    return promise;
  };
}

export const oauthRestartMessage =
  "Yêu cầu kết nối đã hết hạn hoặc đã được sử dụng. Hãy bắt đầu lại từ Studio.";
