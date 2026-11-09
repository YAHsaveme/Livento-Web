import { formatCreditAmount } from "@livento/web-contract";
import type { Wallet, WalletBalance, WalletKind } from "../api/wallet.ts";
import { walletKinds } from "../api/wallet.ts";

// Everything the wallet says to the customer. Pure functions so the wording is pinned by tests.

const timeZone = "Asia/Ho_Chi_Minh";
const DAY_MS = 24 * 60 * 60 * 1000;
/** How early the "sắp hết hạn" banner appears. */
export const expiryWarningDays = 3;

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export const walletLabels: Record<WalletKind, { title: string; unit: string }> = {
  live_minutes: { title: "Phút live", unit: "phút" },
  photo_units: { title: "Lượt ảnh", unit: "lượt ảnh" },
  video_units: { title: "Lượt video", unit: "lượt video" },
};

export function walletAmount(kind: WalletKind, value: number): string {
  // Minutes follow the shared display policy (truncated to a tenth); units are whole numbers.
  const shown = kind === "live_minutes" ? formatCreditAmount(value) : number.format(value);
  return `${shown} ${walletLabels[kind].unit}`;
}

/** dd/mm in Vietnam time. */
export function expiryDay(iso: string | null | undefined): string | null {
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) return null;
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
  }).formatToParts(new Date(at));
  return `${parts.find((p) => p.type === "day")?.value}/${parts.find((p) => p.type === "month")?.value}`;
}

/** "Sắp hết hạn: 12 phút vào ngày 15/12", or null when nothing is left or no date is known. */
export function nearestExpiryText(kind: WalletKind, balance: WalletBalance): string | null {
  const day = expiryDay(balance.nearest_expires_at);
  if (!day || balance.remaining <= 0) return null;
  const nearest = balance.nearest_expires_at ? Date.parse(balance.nearest_expires_at) : NaN;
  // The amount that goes first is the sum of the lots that share the nearest expiry.
  const expiring = balance.lots
    .filter((lot) => lot.expires_at && Date.parse(lot.expires_at) === nearest)
    .reduce((sum, lot) => sum + lot.remaining, 0);
  const amount = expiring > 0 ? `${walletAmount(kind, expiring)} ` : "";
  return `Sắp hết hạn: ${amount}vào ngày ${day}`;
}

export function lotText(kind: WalletKind, lot: { remaining: number; expires_at: string | null }) {
  const day = expiryDay(lot.expires_at);
  return `${walletAmount(kind, lot.remaining)} · ${day ? `hết hạn ngày ${day}` : "chưa có hạn"}`;
}

export interface ExpiryWarning {
  kind: WalletKind;
  text: string;
}

/** The kinds that have something expiring within `days` days (and not already past). One line per kind. */
export function expiryWarnings(
  wallet: Wallet,
  now = Date.now(),
  days = expiryWarningDays,
): ExpiryWarning[] {
  const out: ExpiryWarning[] = [];
  for (const kind of walletKinds) {
    const balance = wallet[kind];
    const at = balance.nearest_expires_at ? Date.parse(balance.nearest_expires_at) : NaN;
    if (balance.remaining <= 0 || !Number.isFinite(at) || at <= now || at - now > days * DAY_MS)
      continue;
    const text = nearestExpiryText(kind, balance);
    if (text) out.push({ kind, text });
  }
  return out;
}

export interface Granted {
  live: number;
  photo: number;
  video: number;
}

function grantedParts(granted: Granted): string[] {
  const parts: string[] = [];
  if (granted.live > 0) parts.push(walletAmount("live_minutes", granted.live));
  if (granted.photo > 0) parts.push(walletAmount("photo_units", granted.photo));
  if (granted.video > 0) parts.push(walletAmount("video_units", granted.video));
  return parts;
}

/** "Đã cộng 55 phút, 20 lượt ảnh. Tổng còn: …" after a paid order. Totals only when the wallet could be read. */
export function creditedText(granted: Granted, wallet: Wallet | null): string {
  const parts = grantedParts(granted);
  const added = parts.length ? `Đã cộng ${parts.join(", ")}.` : "Gói đã được kích hoạt.";
  if (!wallet) return `${added} Xem tổng số còn lại trong Studio.`;
  const total = walletKinds
    .filter((kind) => wallet[kind].remaining > 0)
    .map((kind) => walletAmount(kind, wallet[kind].remaining));
  return total.length ? `${added} Tổng còn: ${total.join(", ")}.` : added;
}

export function walletUnavailableText(): string {
  return "Chưa xem được số dư lúc này. Số của bạn vẫn được giữ nguyên, hãy thử lại sau ít phút.";
}
