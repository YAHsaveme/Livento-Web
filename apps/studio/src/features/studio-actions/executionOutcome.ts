import { hasOutcomesCapability } from "../merchant-outcomes/availability";
import type {
  ExecutionCapabilities,
  ExecutionCommand,
  ExecutionCommandResponse,
} from "../../types";

// HTTP receipt only confirms delivery to the command endpoint. The operator
// success path requires a correlated applied outcome.
export const REFRESH_PROMPT =
  "Trạng thái phiên AI đã thay đổi hoặc chưa được tải. Hãy làm mới trạng thái rồi thử lại.";

export function requireAppliedCommand(result: ExecutionCommandResponse): ExecutionCommandResponse {
  if (result.outcome.reason_code === "stale_generation") {
    throw new Error(`stale_generation: ${REFRESH_PROMPT}`);
  }
  // accepted = delivered, outcome not final yet: not a failure.
  if (result.outcome.status !== "applied" && result.outcome.status !== "accepted") {
    throw new Error(result.outcome.reason_code || "runtime_command_not_applied");
  }
  return result;
}

// P0-FB-021 (slice on only): the command is not confirmed applied. "accepted" = delivered, no
// applied outcome yet; "unknown" = no answer. Never shown as success nor as a failure.
export class CommandUnconfirmed extends Error {
  kind: "accepted" | "unknown" | "uncorrelated";
  commandID: string;
  constructor(kind: "accepted" | "unknown" | "uncorrelated", commandID: string) {
    super(
      kind === "accepted"
        ? "command_accepted_pending"
        : kind === "uncorrelated"
          ? "command_response_uncorrelated"
          : "command_result_unknown",
    );
    this.kind = kind;
    this.commandID = commandID;
  }
}

// A response is success only if it is the answer to THIS request: same command id, command,
// workspace, session and generation. (A stale_generation rejection legitimately carries the
// current generation.) Anything else is "unconfirmed", never success.
export interface CommandExpectation {
  tenantID: string;
  sessionID: string;
  generation: string;
  command: string;
  commandID: string;
}
export function correlates(
  result: ExecutionCommandResponse | undefined,
  expected: CommandExpectation,
): boolean {
  const o = result?.outcome;
  if (!o) return false;
  if (
    o.command_id !== expected.commandID ||
    o.command !== expected.command ||
    o.tenant_id !== expected.tenantID ||
    o.business_session_id !== expected.sessionID
  )
    return false;
  if (o.generation !== expected.generation)
    return o.status === "rejected" && o.reason_code === "stale_generation";
  return true;
}

// P0-FB-016: a rescue control is enabled only when the Runtime advertises it.
export function canRunCommand(
  capabilities: ExecutionCapabilities | null | undefined,
  command: ExecutionCommand,
): boolean {
  return (
    capabilities?.version === "p0.execution.v1" &&
    capabilities.available.includes(`command.${command}`)
  );
}

// F1: only a Facebook stream can be a P0 execution; a TikTok/legacy stream keeps
// its legacy controls. Server signals only: GET /streams/{id}/readiness
// preparation_mode (not "legacy") or the runtime session's execution_contract.
// Stream metadata is never read (the API does not write it; clients can forge it).
export function isP0Execution(
  platform: string | undefined,
  runtimeSessionMetadata: Record<string, unknown> | undefined,
  preparationMode?: string | null,
): boolean {
  if (platform !== "facebook") return false;
  return (
    runtimeSessionMetadata?.execution_contract === "p0.execution.v1" ||
    (Boolean(preparationMode) && preparationMode !== "legacy")
  );
}

// One fresh command_id per operator click. The SAME id is replayed only to
// retry that click after a transport/5xx failure (result unknown); the id is
// never kept past the click, so the next click always sends a new command.
export const COMMAND_SEND_ATTEMPTS = 3;

export function isUnknownSendFailure(error: unknown): boolean {
  const e = error as { status?: number; code?: string };
  if (e?.code === "NETWORK_ERROR" || typeof e?.status !== "number") return true;
  return e.status >= 500 || e.status === 408 || e.status === 429;
}

export function createCommandIntents(
  newID: () => string = () => crypto.randomUUID(),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
) {
  return {
    async send(
      request: (commandID: string, requestedAt: string) => Promise<ExecutionCommandResponse>,
      // P0-FB-021: called once with the click's id BEFORE the first request, so the id can be
      // remembered (opaque pointer) and looked up if the result never arrives.
      onIssued?: (commandID: string) => void,
    ): Promise<ExecutionCommandResponse> {
      const commandID = newID();
      const requestedAt = new Date().toISOString();
      onIssued?.(commandID);
      for (let attempt = 1; ; attempt++) {
        try {
          return await request(commandID, requestedAt);
        } catch (error) {
          if (attempt >= COMMAND_SEND_ATTEMPTS || !isUnknownSendFailure(error)) throw error;
          await sleep(300 * attempt);
        }
      }
    },
  };
}

// P0-FB-016 F3: the generation is the one the operator was shown (last loaded
// execution state), never one fetched at click time.
export type ShownExecution = { generation: string; capabilities: ExecutionCapabilities };

// Generations are monotonic per session. Numeric strings compare numerically; anything else is
// treated as "not older" (cannot be ordered, so it is accepted and replaces).
export function generationIsOlder(candidate: string, known: string | undefined): boolean {
  if (!known || !/^\d+$/.test(candidate) || !/^\d+$/.test(known)) return false;
  return BigInt(candidate) < BigInt(known);
}

export function createShownExecutions() {
  const shown = new Map<string, ShownExecution>();
  // Last generation ever confirmed for a stream. Survives a failed read (it is the fence's
  // notion of "which generation was the operator looking at").
  const lastGeneration = new Map<string, string>();
  // Confirmed feature eligibility (Web flag is separate; this is the backend capability
  // merchant.outcomes.v1 CONFIRMED for a workspace+stream). Unlike command readiness above it
  // survives outages: only a SUCCESSFUL read without the capability, or a reset, revokes it.
  const eligible = new Set<string>();
  const listeners = new Set<() => void>();
  let version = 0;
  const changed = () => {
    version++;
    for (const l of listeners) l();
  };
  const ekey = (tenantID: string, streamID: string) => `${tenantID}|${streamID}`;
  return {
    remember: (streamID: string, execution: ShownExecution) => {
      // A late OLDER discovery (generation 3 after generation 4 was seen) is rejected here, in
      // the store itself: it must not reopen the fence nor replace newer readiness.
      if (generationIsOlder(execution.generation, lastGeneration.get(streamID))) return;
      shown.set(streamID, execution);
      lastGeneration.set(streamID, execution.generation);
      changed();
    },
    get: (streamID: string) => shown.get(streamID),
    generationOf: (streamID: string) => lastGeneration.get(streamID) ?? "",
    // A failed or stale read must never leave old capabilities behind.
    forget: (streamID: string) => {
      if (shown.delete(streamID)) changed();
    },
    // A SUCCESSFUL execution read: command readiness + feature eligibility in one place.
    observe: (
      tenantID: string,
      streamID: string,
      loaded: { state: { generation: string }; capabilities: ExecutionCapabilities },
    ) => {
      if (generationIsOlder(loaded.state.generation, lastGeneration.get(streamID))) return;
      shown.set(streamID, {
        generation: loaded.state.generation,
        capabilities: loaded.capabilities,
      });
      lastGeneration.set(streamID, loaded.state.generation);
      if (hasOutcomesCapability(loaded.capabilities)) eligible.add(ekey(tenantID, streamID));
      else eligible.delete(ekey(tenantID, streamID));
      changed();
    },
    // Any authoritative identity (409 current_generation, outcomes, discovery) advances the same
    // watermark the older-generation gates use.
    advanceGeneration: (streamID: string, generation: string) => {
      if (generationIsOlder(generation, lastGeneration.get(streamID))) return;
      if (lastGeneration.get(streamID) !== generation) {
        lastGeneration.set(streamID, generation);
        changed();
      }
    },
    confirmEligibility: (tenantID: string, streamID: string) => {
      if (!eligible.has(ekey(tenantID, streamID))) {
        eligible.add(ekey(tenantID, streamID));
        changed();
      }
    },
    isEligible: (tenantID: string, streamID: string) => eligible.has(ekey(tenantID, streamID)),
    // Logout / user change.
    reset: () => {
      shown.clear();
      lastGeneration.clear();
      eligible.clear();
      changed();
    },
    // One shared discovery (P0-FB-021): App display and command senders read the SAME store.
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    version: () => version,
  };
}

export const shownExecutions = createShownExecutions();

// ONE rule for every command entry point: a command targets exactly the generation the merchant
// SAW at click time (the last confirmed generation for this session: it survives read outages,
// unlike a store entry). Captured synchronously at the click; after any await it is only ever
// COMPARED, never read as a value to send.
type ShownStore = {
  generationOf: (streamID: string) => string;
  get: (streamID: string) => ShownExecution | undefined;
};
export const NO_CONFIRMED_SESSION = "Chưa xác nhận phiên, thử lại";
export function captureTargetGeneration(store: ShownStore, streamID: string): string {
  return store.generationOf(streamID);
}
// Flag ON: the click-time rule below. Flag OFF: exactly the pre-021 behavior (the generation the
// store holds after discovery), D1.
export function resolveCommandTarget(
  flag: boolean,
  store: ShownStore,
  streamID: string,
  captured: string,
): string | undefined {
  return flag
    ? resolveTargetGeneration(store, streamID, captured)
    : store.get(streamID)?.generation;
}

export function resolveTargetGeneration(
  store: ShownStore,
  streamID: string,
  captured: string,
): string {
  if (!captured) throw new Error(NO_CONFIRMED_SESSION); // nothing known at click: send nothing
  if (store.generationOf(streamID) !== captured)
    throw new Error(`stale_generation: ${REFRESH_PROMPT}`); // moved after discovery: no POST
  return captured;
}

// Flag AND confirmed capability for this workspace+stream (D1). Survives read outages.
export function outcomesLiveFor(
  flag: boolean,
  store: { isEligible: (tenantID: string, streamID: string) => boolean },
  tenantID: string,
  streamID: string,
): boolean {
  return flag && store.isEligible(tenantID, streamID);
}

export function requireShownGeneration(generation: string | undefined | null): string {
  if (!generation) throw new Error(`no_execution_state: ${REFRESH_PROMPT}`);
  return generation;
}

// P0-FB-016 F2: on a P0 stream with the capability advertised, the on-air Stop /
// Emergency buttons run the execution commands and business pause/resume is
// refused (AI Hold is the P0 control). Otherwise the legacy transition stays.
export type TransitionRoute =
  | { kind: "legacy" }
  | { kind: "command"; command: ExecutionCommand }
  | { kind: "blocked"; message: string };

export function routeP0Transition(
  action: string,
  p0: boolean,
  capabilities: ExecutionCapabilities | null | undefined,
  hasRuntime = true,
  streamLive = true,
): TransitionRoute {
  if (!p0) return { kind: "legacy" };
  // R4-O4: before live there is nothing to End; the API allows the pre-live route.
  if (!streamLive && (action === "stop" || action === "emergency-stop")) return { kind: "legacy" };
  // R-B: with no readable execution state the legacy route is used and the
  // SERVER decides (409 use_execution_command while alive, allowed when dead);
  // the Web never blocks forever on a refresh that cannot succeed.
  const command = action === "stop" ? "end" : action === "emergency-stop" ? "emergency_end" : null;
  if (command && canRunCommand(capabilities, command)) return { kind: "command", command };
  if ((action === "pause" || action === "resume") && canRunCommand(capabilities, "hold")) {
    return {
      kind: "blocked",
      message: "Phiên AI P0 không dùng tạm dừng phiên; hãy dùng Tạm giữ AI / Tiếp tục AI.",
    };
  }
  return { kind: "legacy" };
}

export const EXECUTION_ALIVE_MESSAGE =
  "Phiên AI đang chạy: hãy dùng Tạm giữ AI hoặc Kết thúc phiên AI (lệnh có kiểm soát).";

// The server answers use_execution_command while the execution is alive.
export function isUseExecutionCommand(error: unknown): boolean {
  const e = error as { message?: string; code?: string };
  return /use_execution_command/i.test(`${e?.message ?? ""} ${e?.code ?? ""}`);
}

// A command sent to a dead Runtime: transport/5xx/404 or a phase rejection.
export function isRuntimeGone(error: unknown): boolean {
  const e = error as { status?: number; message?: string; code?: string };
  if (e?.code === "NETWORK_ERROR") return false; // our own connectivity, not a dead Runtime
  if (typeof e?.status === "number" && [404, 502, 503, 504].includes(e.status)) return true;
  return /invalid_lifecycle_state|runtime_not_ready|runtime_unavailable|session_not_found/i.test(
    e?.message ?? "",
  );
}
