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
  if (result.outcome.status !== "applied") {
    throw new Error(result.outcome.reason_code || "runtime_command_not_applied");
  }
  return result;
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
// its legacy controls even if stale metadata carries the marker.
export function isP0Execution(
  platform: string | undefined,
  ...metadata: Array<Record<string, unknown> | undefined>
): boolean {
  if (platform !== "facebook") return false;
  return metadata.some(
    (item) =>
      item?.p0_execution_contract === "p0.execution.v1" ||
      item?.execution_contract === "p0.execution.v1",
  );
}

type Intent = { command_id: string; requested_at: string };

// One command_id per operator intent. An unknown result (thrown transport
// error) keeps the intent so the retry replays the same command; a final
// outcome (applied/rejected) or a server answer such as a 409 clears it.
export function createCommandIntents(newID: () => string = () => crypto.randomUUID()) {
  const intents = new Map<string, Intent>();
  return {
    pending: (key: string) => intents.get(key),
    async send(
      key: string,
      request: (commandID: string, requestedAt: string) => Promise<ExecutionCommandResponse>,
    ): Promise<ExecutionCommandResponse> {
      let intent = intents.get(key);
      if (!intent) {
        intent = { command_id: newID(), requested_at: new Date().toISOString() };
        intents.set(key, intent);
      }
      try {
        const result = await request(intent.command_id, intent.requested_at);
        if (result.outcome.status !== "accepted") intents.delete(key);
        return result;
      } catch (error) {
        const status = (error as { status?: number }).status;
        // 4xx is a definitive server answer; anything else may have applied.
        if (
          typeof status === "number" &&
          status >= 400 &&
          status < 500 &&
          ![408, 429].includes(status)
        )
          intents.delete(key);
        throw error;
      }
    },
  };
}

export const commandIntentKey = (streamID: string, generation: string, command: ExecutionCommand) =>
  `${streamID}:${generation}:${command}`;

// P0-FB-016 F3: the generation is the one the operator was shown (last loaded
// execution state), never one fetched at click time.
export type ShownExecution = { generation: string; capabilities: ExecutionCapabilities };

export function createShownExecutions() {
  const shown = new Map<string, ShownExecution>();
  return {
    remember: (streamID: string, execution: ShownExecution) => void shown.set(streamID, execution),
    get: (streamID: string) => shown.get(streamID),
    // A failed or stale read must never leave old capabilities behind.
    forget: (streamID: string) => void shown.delete(streamID),
  };
}

export const shownExecutions = createShownExecutions();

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
  const e = error as { status?: number; message?: string };
  if (typeof e?.status === "number" && [404, 502, 503, 504].includes(e.status)) return true;
  return /invalid_lifecycle_state|runtime_not_ready|runtime_unavailable|session_not_found/i.test(
    e?.message ?? "",
  );
}
