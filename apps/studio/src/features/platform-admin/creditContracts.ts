import { isAdminTimestamp } from "./contracts.ts";

export const creditStatuses = [
  "draft",
  "dispatching",
  "granted",
  "replayed",
  "rejected",
  "failed",
  "pending_reconciliation",
] as const;
export type CreditStatus = (typeof creditStatuses)[number];
export type CreditWallet = "minutes" | "photo" | "video";
export type CreditAction = "grant" | "deduct" | "refund";
// Group 3A: one command is one operation on one wallet. Minutes use `minutes`; photo and video use
// `units` (lượt). Fields left out mean the original minute grant. A trial or a unit wallet sends no minutes.
export interface CreditInput {
  tenant_id: string;
  minutes?: number;
  reason: string;
  wallet?: CreditWallet;
  action?: CreditAction;
  units?: number;
  expires_at?: string;
  trial?: boolean;
  confirm_duplicate_trial?: boolean;
}
export interface CreditCommand {
  tenant_id: string;
  /** 0 for a photo or video command. */
  minutes: number;
  reason: string;
  wallet: CreditWallet;
  action: CreditAction;
  units?: number;
  trial?: boolean;
  /** Explicit expiry of the lot this command makes, when one was set. */
  expires_at?: string;
  /** Lot lifetime counted from the moment of dispatch (a trial). */
  validity_seconds?: number;
  /** Photo or video refund: the request key of the consumption being returned. */
  consume_key?: string;
  ref?: string;
  duplicate_trial_confirmed?: boolean;
  id: string;
  amount_ms: number;
  status: CreditStatus;
  created_at: string;
  updated_at: string;
}
export interface CreditSummary {
  balance_ms: number;
  granted_ms: number;
  used_ms: number;
  outstanding_lease_ms: number;
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function creditUUID(v: unknown): string {
  if (
    typeof v !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ||
    /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(v)
  )
    throw Error("INVALID_CREDIT_ID");
  return v.toLowerCase();
}
const maxUnits = 5000; // the server default cap (LIVENTO_PLATFORM_ADMIN_MAX_GRANT_UNITS); it enforces its own
const wallets: readonly unknown[] = ["minutes", "photo", "video"];
const actions: readonly unknown[] = ["grant", "deduct", "refund"];
const posInt = (v: unknown, max: number) =>
  Number.isSafeInteger(v) && Number(v) >= 1 && Number(v) <= max;
function cleanReason(v: unknown): string {
  if (typeof v !== "string") throw Error("INVALID_CREDIT_INPUT");
  const reason = v.trim();
  if ([...reason].length < 3 || [...reason].length > 64 || /[\p{C}\p{Zl}\p{Zp}]/u.test(reason))
    throw Error("INVALID_CREDIT_INPUT");
  return reason;
}
const inputKeys = [
  "tenant_id",
  "minutes",
  "reason",
  "wallet",
  "action",
  "units",
  "expires_at",
  "trial",
  "confirm_duplicate_trial",
];
export function parseCreditInput(value: unknown): CreditInput {
  if (!object(value) || Object.keys(value).some((k) => !inputKeys.includes(k)))
    throw Error("INVALID_CREDIT_INPUT");
  const wallet = value.wallet ?? "minutes",
    action = value.action ?? "grant",
    trial = value.trial === true,
    minutesWallet = wallet === "minutes";
  if (
    !wallets.includes(wallet) ||
    !actions.includes(action) ||
    (minutesWallet && (action === "refund" || value.units !== undefined)) ||
    (!minutesWallet && (trial || value.minutes !== undefined)) ||
    (trial && (action !== "grant" || value.expires_at !== undefined)) ||
    (value.confirm_duplicate_trial !== undefined && !trial) ||
    (value.expires_at !== undefined &&
      (action === "deduct" ||
        typeof value.expires_at !== "string" ||
        !Number.isFinite(Date.parse(value.expires_at)))) ||
    // A trial has a fixed size on the server, so no minutes are sent with it.
    (minutesWallet
      ? trial
        ? value.minutes !== undefined
        : !posInt(value.minutes, Math.floor(Number.MAX_SAFE_INTEGER / 60000))
      : !posInt(value.units, maxUnits))
  )
    throw Error("INVALID_CREDIT_INPUT");
  return {
    tenant_id: creditUUID(value.tenant_id),
    ...(minutesWallet && !trial ? { minutes: Number(value.minutes) } : {}),
    reason: cleanReason(value.reason),
    ...(minutesWallet ? {} : { wallet: wallet as CreditWallet, units: Number(value.units) }),
    ...(action === "grant" ? {} : { action: action as CreditAction }),
    ...(trial ? { trial: true } : {}),
    ...(value.confirm_duplicate_trial === true ? { confirm_duplicate_trial: true } : {}),
    ...(value.expires_at !== undefined ? { expires_at: value.expires_at as string } : {}),
  };
}
export function parseCreditCommand(value: unknown): CreditCommand {
  if (!object(value) || !object(value.command)) throw Error("INVALID_CREDIT_COMMAND");
  const c = value.command;
  const wallet = c.wallet || "minutes",
    action = c.action || "grant",
    minutesWallet = wallet === "minutes";
  const amountOk = minutesWallet
    ? Number.isSafeInteger(c.minutes) &&
      Number(c.minutes) >= 1 &&
      c.amount_ms === Number(c.minutes) * 60000
    : posInt(c.amount_units, maxUnits * 1000);
  if (
    !wallets.includes(wallet) ||
    !actions.includes(action) ||
    !amountOk ||
    !(creditStatuses as readonly unknown[]).includes(c.status) ||
    !isAdminTimestamp(c.created_at) ||
    !isAdminTimestamp(c.updated_at)
  )
    throw Error("INVALID_CREDIT_COMMAND");
  // Project only the review fields. Actor, grant key and backend details never reach the view.
  return {
    tenant_id: creditUUID(c.tenant_id),
    minutes: minutesWallet ? Number(c.minutes) : 0,
    reason: cleanReason(c.reason),
    wallet: wallet as CreditWallet,
    action: action as CreditAction,
    ...(minutesWallet ? {} : { units: Number(c.amount_units) }),
    ...(c.trial === true ? { trial: true } : {}),
    ...(isAdminTimestamp(c.expires_at) ? { expires_at: c.expires_at } : {}),
    ...(posInt(c.validity_seconds, 36 * 31 * 86400)
      ? { validity_seconds: Number(c.validity_seconds) }
      : {}),
    ...(typeof c.consume_key === "string" && c.consume_key
      ? { consume_key: c.consume_key.slice(0, 200) }
      : {}),
    ...(typeof c.ref === "string" && c.ref ? { ref: c.ref.slice(0, 64) } : {}),
    ...(c.duplicate_trial_confirmed === true ? { duplicate_trial_confirmed: true } : {}),
    id: creditUUID(c.id),
    amount_ms: minutesWallet ? Number(c.amount_ms) : 0,
    status: c.status as CreditStatus,
    created_at: c.created_at as string,
    updated_at: c.updated_at as string,
  };
}
export function parseCreditSummary(value: unknown): CreditSummary {
  const keys = ["balance_ms", "granted_ms", "used_ms", "outstanding_lease_ms"] as const;
  if (
    !object(value) ||
    keys.some(
      (k) => !Number.isSafeInteger(value[k]) || (k !== "balance_ms" && Number(value[k]) < 0),
    )
  )
    throw Error("INVALID_CREDIT_SUMMARY");
  return Object.fromEntries(keys.map((k) => [k, value[k]])) as unknown as CreditSummary;
}
export const creditGranted = (c: CreditCommand) =>
  c.status === "granted" || c.status === "replayed";
// These source statuses release the backend's one-unresolved-command constraint.
export const creditCommandFinished = (c: CreditCommand) =>
  creditGranted(c) || c.status === "rejected" || c.status === "failed";
