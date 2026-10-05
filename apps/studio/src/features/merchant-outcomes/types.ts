// P0-FB-021 Web: typed view of the API contract docs/contracts/merchant-outcomes-v1.md.
// Built against the API golden fixtures (tests/fixtures/merchantOutcomes). Nothing is invented.

export interface OutcomeIdentity {
  tenant_id: string;
  business_session_id: string;
  runtime_session_id: string;
  generation: string;
}

export type Section<T> =
  | { availability: "available"; data: T }
  | { availability: "not_recorded" }
  | { availability: "unavailable"; reason: string | null }
  | { availability: "unsupported" };

export type CleanupStatus = "pending" | "retrying" | "succeeded" | "failed";

export interface TerminalData {
  terminal_record_id: string;
  terminal_phase: string;
  reason_code: string;
  failure_class: string | null;
  business_outcome: string;
  source: string;
  terminal_sequence: number;
  first_ai_broadcast: boolean;
  stop_requested_at: string | null;
  closing_started_at: string | null;
  ending_started_at: string | null;
  terminal_at: string | null;
  recorded_at: string | null;
  received_at: string | null;
  reconciled_at: string | null;
  cleanup: { status: CleanupStatus; attempts: number; last_error_class: string | null };
}

// hold === null means unknown (never "not held").
export interface ExecutionData {
  phase: string;
  sequence: number;
  runtime_ready: boolean;
  first_ai_broadcast: boolean;
  healthy: boolean | null;
  terminal_reason: string | null;
  hold: { held: boolean; held_at: string | null; resumed_at: string | null } | null;
}

export interface MerchantOutcomes {
  identity: OutcomeIdentity;
  read_at: string;
  runtime_session_status: string;
  business_status: Section<{ status: string }>;
  execution: Section<ExecutionData>;
  terminal: Section<TerminalData>;
  // When the durable terminal was last actually READ (not when the envelope arrived). If a
  // later read could not read it, the old terminal is kept with terminal_stale = true.
  terminal_observed_at: string | null;
  terminal_stale: boolean;
  // Highest execution sequence ever accepted for this identity. It survives reads where the
  // execution is unavailable, so 31 -> unavailable -> 29 cannot slip an older fact in.
  max_sequence: number | null;
}

export type CommandRecordState = "pending" | "not_recorded" | "unavailable" | "recorded";

export interface CommandRecord {
  identity: OutcomeIdentity;
  command_id: string;
  command: string | null;
  state: CommandRecordState;
  read_at: string;
  outcome: {
    // The nested outcome names its own command; it must equal the outer record and the request.
    command_id: string | null;
    command: string | null;
    status: "applied" | "rejected" | "accepted";
    reason_code: string | null;
    effect: string | null;
    held: boolean | null;
    sequence: number | null;
    result_at: string | null;
  } | null;
}
