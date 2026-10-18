import { isAdminTimestamp, adminTimestampNanos } from "./contracts.ts";
export interface OutboxTimestamp {
  availability: "available" | "unknown";
  value: string | null;
  reason?: string;
}
type Count = number | null;
export interface Communications {
  contract_version: string;
  observed_at: string;
  window: { from: string; to: string };
  time_zone: "Asia/Ho_Chi_Minh";
  email_outbox: {
    pending: Count;
    sending: Count;
    sent: Count;
    dead: Count;
    cancelled: Count;
    oldest_pending_at: OutboxTimestamp;
    oldest_dead_at: OutboxTimestamp;
  };
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const counts = ["pending", "sending", "sent", "dead", "cancelled"] as const;
const dates = ["oldest_pending_at", "oldest_dead_at"] as const;
function outboxTimestamp(v: unknown): OutboxTimestamp {
  if (
    !object(v) ||
    Object.keys(v).some((k) => !["availability", "reason", "value"].includes(k)) ||
    (v.reason !== undefined && (typeof v.reason !== "string" || v.reason.length > 128)) ||
    !(v.availability === "available"
      ? v.value === null || isAdminTimestamp(v.value)
      : v.availability === "unknown" && v.value === null)
  )
    throw Error("INVALID_COMMUNICATIONS");
  return {
    availability: v.availability as OutboxTimestamp["availability"],
    value: v.value as string | null,
    ...(v.reason === undefined ? {} : { reason: v.reason }),
  };
}
// Backend sends all counts as numbers with measured timestamps, or all counts null with unknown timestamps
// when the safe outbox projection is unavailable. Null is never rendered as zero.
export function parseCommunications(value: unknown): Communications {
  if (
    !object(value) ||
    Object.keys(value).some(
      (k) =>
        !["contract_version", "observed_at", "window", "time_zone", "email_outbox"].includes(k),
    ) ||
    typeof value.contract_version !== "string" ||
    !value.contract_version ||
    value.contract_version.length > 64 ||
    !isAdminTimestamp(value.observed_at) ||
    value.time_zone !== "Asia/Ho_Chi_Minh" ||
    !object(value.window) ||
    !isAdminTimestamp(value.window.from) ||
    !isAdminTimestamp(value.window.to) ||
    adminTimestampNanos(value.window.to as string) <=
      adminTimestampNanos(value.window.from as string) ||
    !object(value.email_outbox)
  )
    throw Error("INVALID_COMMUNICATIONS");
  const outbox = value.email_outbox;
  if (Object.keys(outbox).some((k) => ![...counts, ...dates].includes(k as never)))
    throw Error("INVALID_COMMUNICATIONS");
  const unavailable = counts.every((k) => outbox[k] === null);
  if (!unavailable && counts.some((k) => !Number.isSafeInteger(outbox[k]) || Number(outbox[k]) < 0))
    throw Error("INVALID_COMMUNICATIONS");
  const [pendingAt, deadAt] = dates.map((k) => outboxTimestamp(outbox[k]));
  if (
    unavailable !== (pendingAt.availability === "unknown" && deadAt.availability === "unknown") ||
    (!unavailable &&
      (pendingAt.availability !== "available" || deadAt.availability !== "available"))
  )
    throw Error("INVALID_COMMUNICATIONS");
  return {
    contract_version: value.contract_version,
    observed_at: value.observed_at as string,
    window: { from: value.window.from as string, to: value.window.to as string },
    time_zone: "Asia/Ho_Chi_Minh",
    email_outbox: {
      pending: outbox.pending as Count,
      sending: outbox.sending as Count,
      sent: outbox.sent as Count,
      dead: outbox.dead as Count,
      cancelled: outbox.cancelled as Count,
      oldest_pending_at: pendingAt,
      oldest_dead_at: deadAt,
    },
  };
}
