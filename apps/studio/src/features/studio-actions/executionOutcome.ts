import type {
  ExecutionCapabilities,
  ExecutionCommand,
  ExecutionCommandResponse,
} from "../../types";

// HTTP receipt only confirms delivery to the command endpoint. The operator
// success path requires a correlated applied outcome.
export function requireAppliedCommand(result: ExecutionCommandResponse): ExecutionCommandResponse {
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

export function isP0Execution(...metadata: Array<Record<string, unknown> | undefined>): boolean {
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
