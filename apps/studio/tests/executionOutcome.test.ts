import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canRunCommand,
  commandIntentKey,
  createCommandIntents,
  isP0Execution,
  requireAppliedCommand,
} from "../src/features/studio-actions/executionOutcome";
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

// P0-FB-016 rescue command helpers.
test("rescue controls are enabled only for advertised capabilities", () => {
  const caps = {
    version: "p0.execution.v1" as const,
    available: ["command.hold", "command.resume"],
  };
  assert.equal(canRunCommand(caps, "hold"), true);
  assert.equal(canRunCommand(caps, "resume"), true);
  assert.equal(canRunCommand(caps, "end"), false);
  assert.equal(canRunCommand(caps, "emergency_end"), false);
  assert.equal(canRunCommand(null, "hold"), false);
  assert.equal(
    canRunCommand({ ...caps, version: "p0.execution.v2" as unknown as "p0.execution.v1" }, "hold"),
    false,
  );
});

test("one command_id per intent: reused after unknown failure, fresh after a final outcome", async () => {
  let n = 0;
  const intents = createCommandIntents(() => `id-${++n}`);
  const key = commandIntentKey("stream-1", "gen-1", "hold");
  const seen: Array<[string, string]> = [];
  const answer =
    (status: "applied" | "rejected" | "accepted") => async (id: string, at: string) => {
      seen.push([id, at]);
      return { ...response, outcome: { ...response.outcome, command_id: id, status } };
    };
  await assert.rejects(
    intents.send(key, async (id, at) => {
      seen.push([id, at]);
      throw Object.assign(new Error("network"), { status: 503 });
    }),
  );
  await intents.send(key, answer("accepted"));
  const applied = await intents.send(key, answer("applied"));
  assert.equal(applied.outcome.command_id, "id-1");
  assert.deepEqual(new Set(seen.map((item) => item.join("|"))).size, 1, "retry reuses id and time");
  await intents.send(key, answer("rejected"));
  assert.equal(seen.at(-1)?.[0], "id-2", "a new intent after a final outcome");
  await assert.rejects(
    intents.send(key, async () => {
      throw Object.assign(new Error("conflict"), { status: 409 });
    }),
  );
  assert.equal(intents.pending(key), undefined, "a definitive 4xx clears the intent");
  assert.notEqual(
    commandIntentKey("stream-1", "gen-2", "hold"),
    key,
    "a new generation is a new intent",
  );
});

test("P0 streams never map voice pause to business pause", () => {
  assert.equal(isP0Execution({ p0_execution_contract: "p0.execution.v1" }), true);
  assert.equal(isP0Execution(undefined, { execution_contract: "p0.execution.v1" }), true);
  assert.equal(isP0Execution({}, undefined), false);
});
