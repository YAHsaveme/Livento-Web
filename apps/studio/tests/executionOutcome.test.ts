import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canRunCommand,
  commandIntentKey,
  createCommandIntents,
  isP0Execution,
  EXECUTION_ALIVE_MESSAGE,
  REFRESH_PROMPT,
  requireAppliedCommand,
  requireShownGeneration,
  routeP0Transition,
  shownExecutions,
} from "../src/features/studio-actions/executionOutcome";
import { api } from "../src/api";
import { ApiError } from "../src/api/errors";
import { sendExecutionCommand } from "../src/features/studio-actions/runtime";
import { createRuntimeActions } from "../src/features/studio-actions/runtime";
import { createProjectsActions } from "../src/features/studio-actions/projects";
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
  assert.equal(isP0Execution("facebook", { p0_execution_contract: "p0.execution.v1" }), true);
  assert.equal(
    isP0Execution("facebook", undefined, { execution_contract: "p0.execution.v1" }),
    true,
  );
  assert.equal(isP0Execution("facebook", {}, undefined), false);
  // F1: platform gates P0 detection; TikTok/legacy never is P0.
  assert.equal(isP0Execution("tiktok", { p0_execution_contract: "p0.execution.v1" }), false);
  assert.equal(isP0Execution(undefined, { execution_contract: "p0.execution.v1" }), false);
});

const rescueCaps = {
  version: "p0.execution.v1" as const,
  available: ["hold", "resume", "interrupt", "end", "emergency_end"].map((c) => `command.${c}`),
};

function stubApi(overrides: Record<string, unknown>) {
  const target = api as unknown as Record<string, unknown>;
  const saved = Object.fromEntries(Object.keys(overrides).map((k) => [k, target[k]]));
  Object.assign(target, overrides);
  return () => Object.assign(target, saved);
}

// F3: the generation pinned is the one the operator was shown, never a fresh fetch.
test("command pins the shown generation and never retargets after a change", async () => {
  const sent: string[] = [];
  let fetched = 0;
  const restore = stubApi({
    getAIRuntimeExecution: async () => {
      fetched += 1;
      return { state: { generation: "gen-B" }, capabilities: rescueCaps };
    },
    requestAIRuntimeCommand: async (
      _t: string,
      _s: string,
      command: string,
      _id: string,
      _at: string,
      generation: string,
    ) => {
      sent.push(generation);
      return {
        replayed: false,
        outcome: {
          ...response.outcome,
          command,
          status: "rejected" as const,
          reason_code: "stale_generation",
        },
      };
    },
  });
  try {
    await assert.rejects(
      sendExecutionCommand("t", "s-f3", "hold", "gen-A"),
      /stale_generation.*làm mới/,
    );
    assert.deepEqual(sent, ["gen-A"]);
    await assert.rejects(
      sendExecutionCommand("t", "s-f3", "hold", undefined),
      /no_execution_state/,
    );
    assert.equal(sent.length, 1, "no state shown -> no request");
    assert.equal(fetched, 1, "only the post-stale reload; never a click-time fetch");
    assert.throws(() => requireShownGeneration(""), /no_execution_state/);
  } finally {
    restore();
  }
});

test("P0 transition routing sends End / Emergency End, blocks pause, keeps legacy otherwise", () => {
  assert.deepEqual(routeP0Transition("stop", true, rescueCaps), {
    kind: "command",
    command: "end",
  });
  assert.deepEqual(routeP0Transition("emergency-stop", true, rescueCaps), {
    kind: "command",
    command: "emergency_end",
  });
  assert.equal(routeP0Transition("pause", true, rescueCaps).kind, "blocked");
  assert.equal(routeP0Transition("resume", true, rescueCaps).kind, "blocked");
  // F2: no shown execution state on a P0 session with a Runtime blocks the
  // untracked stop / emergency-stop; without a Runtime session nothing is live.
  // R-B: no readable execution state => legacy route, the server decides.
  for (const action of ["stop", "emergency-stop"]) {
    assert.equal(routeP0Transition(action, true, undefined).kind, "legacy");
    assert.equal(routeP0Transition(action, true, undefined, false).kind, "legacy");
  }
  assert.equal(routeP0Transition("stop", true, { ...rescueCaps, available: [] }).kind, "legacy");
  assert.equal(routeP0Transition("pause", true, undefined).kind, "legacy");
  assert.equal(routeP0Transition("stop", false, rescueCaps).kind, "legacy");
  assert.equal(routeP0Transition("go-live", true, rescueCaps).kind, "legacy");
  // R4-O4: pre-live Stop / Emergency use the legacy pre-live route, never a command.
  for (const action of ["stop", "emergency-stop"]) {
    assert.equal(routeP0Transition(action, true, rescueCaps, true, false).kind, "legacy");
    assert.equal(routeP0Transition(action, true, undefined, true, false).kind, "legacy");
  }
});

// F2 end to end through the real transitionStream action.
test("on-air Stop routes to End on P0 with the capability and to /stop otherwise", async () => {
  const calls: string[] = [];
  let execution: unknown = { state: { generation: "gen-A" }, capabilities: rescueCaps };
  const restore = stubApi({
    getAIRuntimeExecution: async () => {
      if (!execution) throw new Error("runtime gone");
      return execution;
    },
    requestAIRuntimeCommand: async (_t: string, _s: string, command: string) => {
      calls.push(`command:${command}`);
      return { replayed: false, outcome: { ...response.outcome, command, status: "applied" } };
    },
    transitionStream: async (_t: string, _s: string, action: string) => {
      calls.push(`transition:${action}`);
      return { id: "s-f2", status: "ending" };
    },
    listStreams: async () => [],
  });
  const make = (
    metadata: Record<string, unknown>,
    id = "s-f2",
    platform = "facebook",
    runtimeSession: unknown = null,
  ) =>
    createProjectsActions({
      runAction: async (_k: string, _l: string, action: () => Promise<unknown>) => {
        try {
          return await action();
        } catch (error) {
          calls.push(`error:${(error as Error).message}`);
        }
      },
      activeTenantID: "t",
      selectedStream: { id, status: "live", metadata, platform },
      runtimeSession,
      upsertStream: () => {},
    } as never);
  try {
    const p0 = { p0_execution_contract: "p0.execution.v1" };
    shownExecutions.remember("s-f2", { generation: "gen-A", capabilities: rescueCaps });
    await make(p0).transitionStream("stop", "r");
    await make(p0).transitionStream("emergency-stop", "r");
    await make(p0).transitionStream("pause", "r");
    assert.deepEqual(calls.slice(0, 2), ["command:end", "command:emergency_end"]);
    assert.match(calls[2], /^error:.*Tạm giữ AI/);
    execution = { state: { generation: "gen-A" }, capabilities: { ...rescueCaps, available: [] } };
    await make(p0).transitionStream("stop", "r");
    await make({}).transitionStream("stop", "r");
    assert.deepEqual(calls.slice(3), ["transition:stop", "transition:stop"]);
    // R-B: no readable execution state (read keeps failing, cache dropped): the
    // legacy route is used and the server decides; never a refresh-prompt dead end.
    calls.length = 0;
    execution = null;
    const live = { id: "s-f2-unloaded", session: { metadata: p0 } };
    for (const action of ["emergency-stop", "stop"])
      await make(p0, live.id, "facebook", live.session).transitionStream(action, "r");
    assert.deepEqual(calls, ["transition:emergency-stop", "transition:stop"]);
    // F1: a TikTok stream with stale P0 metadata keeps the legacy transition.
    calls.length = 0;
    await make(p0, "s-tiktok", "tiktok", live.session).transitionStream("emergency-stop", "r");
    assert.deepEqual(calls, ["transition:emergency-stop"]);
  } finally {
    restore();
  }
});

// Final-heads F5: the AI-panel stop on a READY P0 stream must not send End.
test("AI-panel stop sends End only on air; READY uses the pre-live runtime stop", async () => {
  const calls: string[] = [];
  const p0 = { p0_execution_contract: "p0.execution.v1" };
  const restore = stubApi({
    getAIRuntimeSession: async () => ({ metadata: p0 }),
    requestAIRuntimeCommand: async (_t: string, _s: string, command: string) => {
      calls.push(`command:${command}`);
      return { replayed: false, outcome: { ...response.outcome, command, status: "applied" } };
    },
    stopAIRuntime: async () => {
      calls.push("runtime-stop");
      return { metadata: p0 };
    },
  });
  const noop = () => {};
  const stop = (status: string) =>
    createRuntimeActions({
      runAction: async (_k: string, _l: string, action: () => Promise<unknown>) => action(),
      activeTenantID: "t",
      selectedStream: { id: "s-f5", status, metadata: p0, platform: "facebook" },
      setRuntimeSession: noop,
      setRuntimeMediaSources: noop,
    } as never).stopAIRuntime();
  try {
    shownExecutions.remember("s-f5", { generation: "gen-A", capabilities: rescueCaps });
    await stop("ready");
    await stop("preparing");
    await stop("live");
    assert.deepEqual(calls, ["runtime-stop", "runtime-stop", "command:end"]);
  } finally {
    restore();
  }
});

// R-B end to end: dead Runtime with a cached capabilities entry, dead Runtime
// without a cache, alive Runtime with a failed read, and the server 409 message.
test("on-air Stop never dead-ends: stale cache, no cache, failed read, server 409", async () => {
  const calls: string[] = [];
  const toasts: string[] = [];
  const errors: string[] = [];
  const p0 = { p0_execution_contract: "p0.execution.v1" };
  const good = { state: { generation: "gen-A" }, capabilities: rescueCaps };
  let execution: unknown = good;
  let commandError: unknown = null;
  let serverAlive = false;
  const restore = stubApi({
    getAIRuntimeExecution: async () => {
      if (!execution) throw new ApiError("runtime gone", "NOT_FOUND", 404);
      return execution;
    },
    requestAIRuntimeCommand: async (_t: string, _s: string, command: string) => {
      calls.push(`command:${command}`);
      if (commandError) throw commandError;
      return { replayed: false, outcome: { ...response.outcome, command, status: "applied" } };
    },
    transitionStream: async (_t: string, _s: string, action: string) => {
      calls.push(`transition:${action}`);
      if (serverAlive)
        throw new ApiError(
          "invalid status transition: use_execution_command",
          "INVALID_TRANSITION",
          409,
        );
      return { id: "s-rb", status: "ending" };
    },
    listStreams: async () => [],
  });
  const make = () =>
    createProjectsActions({
      runAction: async (_k: string, _l: string, action: () => Promise<unknown>) => {
        try {
          return await action();
        } catch (error) {
          errors.push((error as Error).message);
        }
      },
      activeTenantID: "t",
      selectedStream: { id: "s-rb", status: "live", metadata: p0, platform: "facebook" },
      runtimeSession: { metadata: p0 },
      upsertStream: () => {},
      setToast: (message: string) => toasts.push(message),
    } as never);
  try {
    // Dead Runtime, stale cache from before the failure: the refresh fails, the cache
    // is dropped, no End is sent, the business route is used.
    shownExecutions.remember("s-rb", { generation: "gen-A", capabilities: rescueCaps });
    execution = null;
    await make().transitionStream("stop", "r");
    assert.deepEqual(calls, ["transition:stop"]);
    assert.equal(shownExecutions.get("s-rb"), undefined);
    // Dead Runtime, no cache at all: same.
    calls.length = 0;
    await make().transitionStream("emergency-stop", "r");
    assert.deepEqual(calls, ["transition:emergency-stop"]);
    // Alive Runtime whose first read failed: the bounded retry recovers and End is sent.
    calls.length = 0;
    let reads = 0;
    execution = null;
    (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
      if (++reads === 1) throw new ApiError("blip", "UNAVAILABLE", 503);
      return good;
    };
    await make().transitionStream("stop", "r");
    assert.deepEqual(calls, ["command:end"]);
    // End sent to a Runtime that died after the read: one fallback to the business route.
    calls.length = 0;
    (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => good;
    commandError = new ApiError("upstream", "BAD_GATEWAY", 502);
    await make().transitionStream("stop", "r");
    assert.deepEqual(calls, ["command:end", "transition:stop"]);
    assert.match(toasts.at(-1) ?? "", /nghiệp vụ/);
    // Server says the execution is alive: a plain message, not a refresh prompt.
    calls.length = 0;
    errors.length = 0;
    commandError = null;
    (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
      throw new ApiError("gone", "NOT_FOUND", 404);
    };
    serverAlive = true;
    await make().transitionStream("stop", "r");
    assert.deepEqual(calls, ["transition:stop"]);
    assert.equal(errors.length, 1);
    assert.ok(errors[0].includes(EXECUTION_ALIVE_MESSAGE) && !errors[0].includes(REFRESH_PROMPT));
  } finally {
    restore();
  }
});
