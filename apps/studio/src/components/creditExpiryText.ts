import type { LiveCreditSummary } from "../types";

const timeZone = "Asia/Ho_Chi_Minh";

export function lotExpiryText(iso: string | null | undefined): string {
  const at = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(at)
    ? `Hết hạn ${new Date(at).toLocaleString("vi-VN", { timeZone })}`
    : "Chưa xác định hạn sử dụng";
}

export function creditExpiryText(summary: LiveCreditSummary, now = Date.now()) {
  const iso = summary.nearest_expires_at;
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) return null;
  const date = new Date(at);
  const time = date.toLocaleTimeString("vi-VN", { timeZone, hour: "2-digit", minute: "2-digit" });
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
  }).formatToParts(date);
  const day = `${parts.find((part) => part.type === "day")?.value}/${parts.find((part) => part.type === "month")?.value}`;
  return {
    text:
      at <= now ? "Có phút vừa hết hạn. Hãy cập nhật số dư." : `Hạn gần nhất: ${time} ngày ${day}.`,
    soon: at > now && at - now <= 24 * 60 * 60 * 1000,
  };
}
