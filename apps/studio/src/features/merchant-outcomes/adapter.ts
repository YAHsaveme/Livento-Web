import { ApiError } from "../../api/errors";
import type {
  CleanupStatus,
  CommandRecord,
  ExecutionData,
  MerchantOutcomes,
  OutcomeIdentity,
  Section,
  TerminalData,
} from "./types";

const shape = (what: string) =>
  new ApiError(`Dữ liệu kết quả phiên không hợp lệ (${what}).`, "MERCHANT_OUTCOMES_SHAPE", 502);

type Obj = Record<string, unknown>;
const obj = (v: unknown, what: string): Obj => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw shape(what);
  return v as Obj;
};
const str = (v: unknown, what: string): string => {
  if (typeof v !== "string" || v === "") throw shape(what);
  return v;
};
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const int = (v: unknown, what: string): number => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) throw shape(what);
  return v;
};
const bool = (v: unknown, what: string): boolean => {
  if (typeof v !== "boolean") throw shape(what);
  return v;
};
// Reasons are safe machine codes only; anything else is dropped, never displayed.
const safeCode = (v: unknown): string | null =>
  typeof v === "string" && /^[a-z0-9_.-]{1,64}$/i.test(v) ? v : null;

function identity(raw: unknown): OutcomeIdentity {
  const o = obj(raw, "identity");
  return {
    tenant_id: str(o.tenant_id, "tenant_id"),
    business_session_id: str(o.business_session_id, "business_session_id"),
    runtime_session_id: str(o.runtime_session_id, "runtime_session_id"),
    generation: str(o.generation, "generation"),
  };
}

function section<T>(raw: unknown, name: string, data: (d: unknown) => T): Section<T> {
  const o = obj(raw, name);
  switch (o.availability) {
    case "available":
      if (o.data === undefined || o.data === null) throw shape(`${name}.data`);
      return { availability: "available", data: data(o.data) };
    case "not_recorded":
      return { availability: "not_recorded" };
    case "unsupported":
      return { availability: "unsupported" };
    case "unavailable":
      return { availability: "unavailable", reason: safeCode(o.reason) };
    default:
      throw shape(`${name}.availability`);
  }
}

const cleanupStatuses: CleanupStatus[] = ["pending", "retrying", "succeeded", "failed"];

function terminal(raw: unknown): TerminalData {
  const o = obj(raw, "terminal");
  const c = obj(o.cleanup, "cleanup");
  const status = cleanupStatuses.find((s) => s === c.status);
  if (!status) throw shape("cleanup.status");
  return {
    terminal_record_id: str(o.terminal_record_id, "terminal_record_id"),
    terminal_phase: str(o.terminal_phase, "terminal_phase"),
    reason_code: str(o.reason_code, "reason_code"),
    failure_class: strOrNull(o.failure_class),
    business_outcome: str(o.business_outcome, "business_outcome"),
    source: str(o.source, "source"),
    terminal_sequence: int(o.terminal_sequence, "terminal_sequence"),
    first_ai_broadcast: bool(o.first_ai_broadcast, "first_ai_broadcast"),
    stop_requested_at: strOrNull(o.stop_requested_at),
    closing_started_at: strOrNull(o.closing_started_at),
    ending_started_at: strOrNull(o.ending_started_at),
    terminal_at: strOrNull(o.terminal_at),
    recorded_at: strOrNull(o.recorded_at),
    received_at: strOrNull(o.received_at),
    reconciled_at: strOrNull(o.reconciled_at),
    cleanup: {
      status,
      attempts: int(c.attempts, "cleanup.attempts"),
      last_error_class: strOrNull(c.last_error_class),
    },
  };
}

function execution(raw: unknown): ExecutionData {
  const o = obj(raw, "execution");
  let hold: ExecutionData["hold"] = null; // unknown unless the Runtime reported it
  if (o.hold !== undefined && o.hold !== null) {
    const h = obj(o.hold, "hold");
    if (typeof h.held === "boolean")
      hold = { held: h.held, held_at: strOrNull(h.held_at), resumed_at: strOrNull(h.resumed_at) };
  }
  return {
    phase: str(o.phase, "phase"),
    sequence: int(o.sequence, "sequence"),
    runtime_ready: bool(o.runtime_ready, "runtime_ready"),
    first_ai_broadcast: bool(o.first_ai_broadcast, "first_ai_broadcast"),
    healthy: typeof o.healthy === "boolean" ? o.healthy : null,
    terminal_reason: strOrNull(o.terminal_reason),
    hold,
  };
}

export function parseOutcomes(raw: unknown): MerchantOutcomes {
  const o = obj(raw, "body");
  if (o.schema !== "p0.merchant_outcomes.v1") throw shape("schema");
  const terminalSection = section(o.terminal, "terminal", terminal);
  const readAt = str(o.read_at, "read_at");
  const executionSection = section(o.execution, "execution", execution);
  return {
    max_sequence:
      executionSection.availability === "available" ? executionSection.data.sequence : null,
    terminal_observed_at: terminalSection.availability === "available" ? readAt : null,
    terminal_stale: false,
    identity: identity(o.identity),
    read_at: str(o.read_at, "read_at"),
    runtime_session_status:
      typeof o.runtime_session_status === "string" ? o.runtime_session_status : "",
    business_status: section(o.business_status, "business_status", (d) => ({
      status: str(obj(d, "business_status.data").status, "business_status.status"),
    })),
    execution: executionSection,
    terminal: terminalSection,
  };
}

const commandStates = ["pending", "not_recorded", "unavailable", "recorded"] as const;

export function parseCommandOutcome(raw: unknown): CommandRecord {
  const o = obj(raw, "body");
  if (o.schema !== "p0.merchant_command_outcome.v1") throw shape("schema");
  const state = commandStates.find((s) => s === o.state);
  if (!state) throw shape("state");
  let outcome: CommandRecord["outcome"] = null;
  if (state === "recorded") {
    const r = obj(o.outcome, "outcome");
    if (r.status !== "applied" && r.status !== "rejected" && r.status !== "accepted")
      throw shape("outcome.status");
    outcome = {
      command_id: strOrNull(r.command_id),
      command: safeCode(r.command),
      status: r.status,
      reason_code: safeCode(r.reason_code),
      effect: safeCode(r.effect),
      held: typeof r.held === "boolean" ? r.held : null,
      sequence:
        typeof r.sequence === "number" && Number.isSafeInteger(r.sequence) ? r.sequence : null,
      result_at: strOrNull(r.result_at),
    };
  }
  return {
    identity: identity(o.identity),
    command_id: str(o.command_id, "command_id"),
    command: safeCode(o.command),
    state,
    read_at: str(o.read_at, "read_at"),
    outcome,
  };
}
