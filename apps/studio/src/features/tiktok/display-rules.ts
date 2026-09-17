export function tikTokPermissionScopes(
  granted: string[],
  requested: "video.list" | "video.publish",
) {
  return [...new Set(["user.info.basic", ...granted, requested])];
}
export function safeTikTokURL(
  raw: string | undefined,
  kind: "share" | "cover",
): string | undefined {
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443")
    )
      return;
    const domains =
      kind === "share"
        ? ["tiktok.com"]
        : [
            "tiktokcdn.com",
            "tiktokcdn-us.com",
            "tiktokcdn-eu.com",
            "tiktok.com",
            "ibytedtos.com",
            "byteoversea.com",
            "ibyteimg.com",
            "byteimg.com",
          ];
    if (domains.some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`)))
      return url.href;
  } catch {
    return;
  }
}
export function displayVideoCount(value?: string): string {
  if (value === undefined || !/^\d+$/.test(value)) return "Chưa có dữ liệu";
  return BigInt(value).toLocaleString("vi-VN");
}
