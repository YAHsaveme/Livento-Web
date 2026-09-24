import assert from "node:assert/strict";
import { test } from "node:test";
import { requireAppliedCommand } from "../src/features/studio-actions/executionOutcome";
import type { ExecutionCommandResponse } from "../src/types";

const response: ExecutionCommandResponse = {
  replayed: false,
  outcome: {
    tenant_id: "t",
    business_session_id: "b",
    runtime_session_id: "r",
    generation: "g",
    command_id: "c",
    command: "interrupt",
    actor_id: "operator",
    requested_at: "2026-09-24T00:00:00Z",
    status: "accepted",
    result_at: "2026-09-24T00:00:01Z",
  },
};

test("command HTTP receipt and rejection never display applied success", () => {
  assert.throws(() => requireAppliedCommand(response), /runtime_command_not_applied/);
  assert.throws(
    () =>
      requireAppliedCommand({
        ...response,
        outcome: { ...response.outcome, status: "rejected", reason_code: "unsupported_capability" },
      }),
    /unsupported_capability/,
  );
  const applied = { ...response, outcome: { ...response.outcome, status: "applied" as const } };
  assert.equal(requireAppliedCommand(applied), applied);
});
