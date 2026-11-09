import { isAdminTimestamp } from "./contracts.ts";
import { creditUUID } from "./creditContracts.ts";
import { formatCreditMinutes } from "./creditFormat.ts";

// Contract: platform-admin-plans-wallet.openapi.yaml, GET /platform-admin/tenants/{tenantId}/wallets.
export const walletKinds = ["minutes", "photo", "video"] as const;
export type WalletKind = (typeof walletKinds)[number];
export const walletLabels: Record<WalletKind, string> = {
  minutes: "Phút live",
  photo: "Lượt ảnh",
  video: "Lượt video",
};

const lotStatuses = ["active", "scheduled", "expired", "exhausted"] as const;
export interface WalletLot {
  id: string;
  source_type: string;
  granted: number;
  remaining: number;
  available_at: string;
  expires_at: string | null;
  status: (typeof lotStatuses)[number];
}
export interface WalletSide {
  unit: "ms" | "units";
  balance: number;
  nearest_expires_at: string | null;
  lots_truncated: boolean;
  lots: WalletLot[];
}
export interface TenantWallets {
  tenant_id: string;
  observed_at: string;
  minutes: WalletSide;
  photo_units: WalletSide;
  video_units: WalletSide;
}

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const int = (v: unknown): v is number => Number.isSafeInteger(v);
const optionalTime = (v: unknown): v is string | null => v === null || isAdminTimestamp(v);

function parseLot(v: unknown): WalletLot {
  if (
    !object(v) ||
    !object(v.source) ||
    typeof v.source.type !== "string" ||
    !int(v.granted) ||
    !int(v.remaining) ||
    !isAdminTimestamp(v.available_at) ||
    !optionalTime(v.expires_at ?? null) ||
    !(lotStatuses as readonly unknown[]).includes(v.status)
  )
    throw Error("INVALID_WALLET");
  return {
    id: creditUUID(v.id),
    source_type: v.source.type,
    granted: v.granted,
    remaining: v.remaining,
    available_at: v.available_at,
    expires_at: (v.expires_at as string | null | undefined) ?? null,
    status: v.status as WalletLot["status"],
  };
}
function parseSide(v: unknown, unit: WalletSide["unit"]): WalletSide {
  if (
    !object(v) ||
    v.unit !== unit ||
    !int(v.balance) ||
    !optionalTime(v.nearest_expires_at ?? null) ||
    typeof v.lots_truncated !== "boolean" ||
    !Array.isArray(v.lots)
  )
    throw Error("INVALID_WALLET");
  // The movement ledger holds actor ids and free text; this screen shows balances and lots only.
  return {
    unit,
    balance: v.balance,
    nearest_expires_at: (v.nearest_expires_at as string | null | undefined) ?? null,
    lots_truncated: v.lots_truncated,
    lots: v.lots.map(parseLot),
  };
}
export function parseTenantWallets(value: unknown): TenantWallets {
  if (!object(value) || !isAdminTimestamp(value.observed_at)) throw Error("INVALID_WALLET");
  return {
    tenant_id: creditUUID(value.tenant_id),
    observed_at: value.observed_at,
    minutes: parseSide(value.minutes, "ms"),
    photo_units: parseSide(value.photo_units, "units"),
    video_units: parseSide(value.video_units, "units"),
  };
}

export const walletSide = (w: TenantWallets, kind: WalletKind): WalletSide =>
  kind === "minutes" ? w.minutes : kind === "photo" ? w.photo_units : w.video_units;

/** "90 phút live", "12 lượt ảnh", "3 lượt video". */
export function walletAmount(kind: WalletKind, amount: number, unit: WalletSide["unit"]): string {
  const value =
    unit === "ms" ? formatCreditMinutes(amount / 60000) : amount.toLocaleString("vi-VN");
  return `${value} ${walletLabels[kind].toLowerCase()}`;
}
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
/** "sắp hết hạn: dd/mm/yyyy" or a short reason there is none. */
export const walletExpiry = (side: WalletSide) =>
  side.nearest_expires_at ? `hết hạn gần nhất ${day(side.nearest_expires_at)}` : "không có hạn";
export const lotExpiry = (lot: WalletLot) =>
  lot.expires_at ? `hạn ${day(lot.expires_at)}` : "không hạn";
export const lotStatusLabels: Record<WalletLot["status"], string> = {
  active: "Đang dùng",
  scheduled: "Chưa tới ngày dùng",
  expired: "Hết hạn",
  exhausted: "Đã dùng hết",
};
