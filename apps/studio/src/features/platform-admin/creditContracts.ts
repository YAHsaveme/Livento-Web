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
export interface CreditInput {
  tenant_id: string;
  minutes: number;
  reason: string;
}
export interface CreditCommand extends CreditInput {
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
export function parseCreditInput(value: unknown): CreditInput {
  if (
    !object(value) ||
    Object.keys(value).some((k) => !["tenant_id", "minutes", "reason"].includes(k)) ||
    !Number.isSafeInteger(value.minutes) ||
    Number(value.minutes) < 1 ||
    Number(value.minutes) > Math.floor(Number.MAX_SAFE_INTEGER / 60000) ||
    typeof value.reason !== "string"
  )
    throw Error("INVALID_CREDIT_INPUT");
  const reason = value.reason.trim();
  if ([...reason].length < 3 || [...reason].length > 64 || /[\p{C}\p{Zl}\p{Zp}]/u.test(reason))
    throw Error("INVALID_CREDIT_INPUT");
  return { tenant_id: creditUUID(value.tenant_id), minutes: Number(value.minutes), reason };
}
export function parseCreditCommand(value: unknown): CreditCommand {
  if (!object(value) || !object(value.command)) throw Error("INVALID_CREDIT_COMMAND");
  const c = value.command;
  const input = parseCreditInput({ tenant_id: c.tenant_id, minutes: c.minutes, reason: c.reason });
  if (
    !(creditStatuses as readonly unknown[]).includes(c.status) ||
    c.amount_ms !== input.minutes * 60000 ||
    !isAdminTimestamp(c.created_at) ||
    !isAdminTimestamp(c.updated_at)
  )
    throw Error("INVALID_CREDIT_COMMAND");
  // Project only the review fields. Actor, grant key and backend details never reach the view.
  return {
    ...input,
    id: creditUUID(c.id),
    amount_ms: Number(c.amount_ms),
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
