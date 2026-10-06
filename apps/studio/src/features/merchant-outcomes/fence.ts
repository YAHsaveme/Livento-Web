import type { MerchantOutcomes, OutcomeIdentity, TerminalData } from "./types";

// Context fencing (W1). A response may paint only if it belongs to the CURRENT request
// (older ones are aborted and discarded) AND its identity equals the requested context.
export interface FenceContext {
  tenantID: string;
  sessionID: string; // the Studio stream id == API business_session_id
  generation: string;
}

export interface FenceToken {
  id: number;
  ctx: FenceContext;
  signal: AbortSignal;
}

export function createFence() {
  let counter = 0;
  let controller: AbortController | null = null;
  return {
    // Starting a request aborts the previous one: it can never paint afterwards.
    begin(ctx: FenceContext): FenceToken {
      controller?.abort();
      controller = new AbortController();
      return { id: ++counter, ctx, signal: controller.signal };
    },
    isCurrent: (token: FenceToken) => token.id === counter && !token.signal.aborted,
    cancel() {
      controller?.abort();
      counter++;
    },
  };
}

export function identityMatches(identity: OutcomeIdentity, ctx: FenceContext): boolean {
  return (
    identity.tenant_id === ctx.tenantID &&
    identity.business_session_id === ctx.sessionID &&
    identity.generation === ctx.generation
  );
}

export const sameIdentity = (a: OutcomeIdentity, b: OutcomeIdentity) =>
  a.tenant_id === b.tenant_id &&
  a.business_session_id === b.business_session_id &&
  a.runtime_session_id === b.runtime_session_id &&
  a.generation === b.generation;

// pending -> retrying -> succeeded | failed; succeeded -> failed; failed is final.
const cleanupRank = { pending: 0, retrying: 1, succeeded: 2, failed: 3 } as const;

function mergeTerminal(prev: TerminalData, next: TerminalData): TerminalData {
  // The core is immutable: only a different record could differ, and it is ignored.
  if (prev.terminal_record_id !== next.terminal_record_id) return prev;
  const pc = prev.cleanup;
  const nc = next.cleanup;
  const advance = nc.attempts >= pc.attempts && cleanupRank[nc.status] >= cleanupRank[pc.status];
  const cleanup = advance
    ? {
        status: nc.status,
        attempts: nc.attempts,
        // once set, never erased
        last_error_class: nc.last_error_class ?? pc.last_error_class,
      }
    : pc;
  return {
    ...prev,
    // reconciliation, once confirmed, is never un-confirmed
    reconciled_at: prev.reconciled_at ?? next.reconciled_at,
    cleanup,
  };
}

// Within one identity: a lower execution sequence is an older read and is rejected whole;
// a durable terminal never disappears or changes its core; cleanup only moves forward.
// Timestamps are never used for ordering.
export function mergeOutcomes(
  prev: MerchantOutcomes | null,
  next: MerchantOutcomes,
): { value: MerchantOutcomes; accepted: boolean } {
  const merged = mergeInner(prev, next);
  if (!merged.accepted) return merged;
  const a = prev && sameIdentity(prev.identity, next.identity) ? (prev.max_sequence ?? null) : null;
  const b = next.max_sequence;
  const max = a === null ? b : b === null ? a : Math.max(a, b);
  return { value: { ...merged.value, max_sequence: max }, accepted: true };
}

function mergeInner(
  prev: MerchantOutcomes | null,
  next: MerchantOutcomes,
): { value: MerchantOutcomes; accepted: boolean } {
  if (!prev || !sameIdentity(prev.identity, next.identity)) return { value: next, accepted: true };
  // The watermark is the highest sequence ever accepted, even across unavailable reads.
  if (
    next.execution.availability === "available" &&
    prev.max_sequence !== null &&
    next.execution.data.sequence < prev.max_sequence
  )
    return { value: prev, accepted: false };
  if (prev.terminal.availability === "available") {
    if (next.terminal.availability === "available") {
      return {
        value: {
          ...next,
          terminal: {
            availability: "available",
            data: mergeTerminal(prev.terminal.data, next.terminal.data),
          },
          terminal_observed_at: next.read_at,
          terminal_stale: false,
        },
        accepted: true,
      };
    }
    // A confirmed terminal never disappears, but this read could not confirm it: keep the
    // facts, keep the ORIGINAL observation time and mark them stale.
    return {
      value: {
        ...next,
        terminal: prev.terminal,
        terminal_observed_at: prev.terminal_observed_at ?? prev.read_at,
        terminal_stale: true,
      },
      accepted: true,
    };
  }
  return { value: next, accepted: true };
}
