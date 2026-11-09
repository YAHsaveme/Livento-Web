import { ApiError } from "./errors.ts";
import type { ApiTransport } from "./transport";

// GET /workspaces/{tenantID}/wallet: three separate balances (live minutes, photo units, video units).
// Nothing converts between them. Each kind carries its remaining amount, the nearest expiry and up to 5 lots.

export type WalletKind = "live_minutes" | "photo_units" | "video_units";
export const walletKinds: WalletKind[] = ["live_minutes", "photo_units", "video_units"];

export interface WalletLot {
  id: string;
  remaining: number;
  expires_at: string | null;
}

export interface WalletBalance {
  remaining: number;
  nearest_expires_at: string | null;
  lots: WalletLot[];
}

export type Wallet = Record<WalletKind, WalletBalance>;

export type WalletState =
  | { kind: "loading" }
  | { kind: "ready"; wallet: Wallet }
  // 503 WALLET_UNAVAILABLE, a network failure or an unreadable answer: the numbers are unknown, not zero.
  | { kind: "unavailable" }
  | { kind: "forbidden" };

const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const date = (value: unknown): string | null =>
  typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;

function parseBalance(raw: unknown): WalletBalance {
  const body = raw as Record<string, unknown> | null;
  const remaining = body && typeof body === "object" ? amount(body.remaining) : null;
  if (remaining === null) throw new ApiError("Dữ liệu ví không hợp lệ.", "WALLET_SHAPE", 502);
  const lots = Array.isArray(body?.lots) ? body.lots : [];
  return {
    remaining,
    nearest_expires_at: date(body?.nearest_expires_at),
    lots: lots
      .filter((lot): lot is Record<string, unknown> => !!lot && typeof lot === "object")
      .map((lot, index) => ({
        id: typeof lot.id === "string" && lot.id ? lot.id : `lot-${index}`,
        remaining: amount(lot.remaining) ?? 0,
        expires_at: date(lot.expires_at),
      }))
      .filter((lot) => lot.remaining > 0),
  };
}

/** A wallet needs all three kinds; a missing one is a bad answer, never a silent zero. */
export function parseWallet(raw: unknown): Wallet {
  const body = raw as Record<string, unknown> | null;
  if (!body || typeof body !== "object")
    throw new ApiError("Dữ liệu ví không hợp lệ.", "WALLET_SHAPE", 502);
  return {
    live_minutes: parseBalance(body.live_minutes),
    photo_units: parseBalance(body.photo_units),
    video_units: parseBalance(body.video_units),
  };
}

export function classifyWalletError(error: unknown): WalletState {
  if (error instanceof ApiError && error.status === 403 && error.code !== "NETWORK_ERROR")
    return { kind: "forbidden" };
  return { kind: "unavailable" };
}

export function createWalletApi(transport: ApiTransport) {
  return {
    async getWallet(tenantID: string): Promise<WalletState> {
      try {
        const raw = await transport.request<unknown>(
          `/workspaces/${encodeURIComponent(tenantID)}/wallet`,
          {},
        );
        return { kind: "ready", wallet: parseWallet(raw) };
      } catch (error) {
        return classifyWalletError(error);
      }
    },
  };
}
