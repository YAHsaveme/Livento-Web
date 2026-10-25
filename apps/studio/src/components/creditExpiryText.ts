import type { LiveCreditSummary } from "../types";

export function creditExpiryText(summary: LiveCreditSummary, now = Date.now()) {
  const iso = summary.nearest_expires_at;
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) return null;
  const date = new Date(at);
  const time = date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const day = `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
  return {
    text:
      at <= now ? "Có phút vừa hết hạn. Hãy cập nhật số dư." : `Hạn gần nhất: ${time} ngày ${day}.`,
    soon: at > now && at - now <= 24 * 60 * 60 * 1000,
  };
}
