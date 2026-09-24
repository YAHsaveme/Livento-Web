import type { ExecutionCommandResponse } from "../../types";

// HTTP receipt only confirms delivery to the command endpoint. The operator
// success path requires a correlated applied outcome.
export function requireAppliedCommand(result: ExecutionCommandResponse): ExecutionCommandResponse {
  if (result.outcome.status !== "applied") {
    throw new Error(result.outcome.reason_code || "runtime_command_not_applied");
  }
  return result;
}
