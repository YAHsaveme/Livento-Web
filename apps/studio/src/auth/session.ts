const defaultRefreshWindowSeconds = 30;

export function accessTokenNeedsRefresh(
  token: string,
  refreshWindowSeconds = defaultRefreshWindowSeconds,
): boolean {
  if (!token) return false;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(
      window.atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")),
    ) as { exp?: number };
    if (!decoded.exp) return true;
    return decoded.exp * 1000 <= Date.now() + refreshWindowSeconds * 1000;
  } catch {
    return true;
  }
}

export function redirectToLogin(): void {
  const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  window.location.assign(`/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`);
}
