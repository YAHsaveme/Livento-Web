import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canRunCommand,
  createCommandIntents,
  isP0Execution,
  isRuntimeGone,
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
  // accepted = delivered, final outcome pending: not shown as a failure.
  assert.equal(requireAppliedCommand(response), response);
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

test("command_id is replayed only to retry the same click; each click gets a new id", async () => {
  let n = 0;
  const intents = createCommandIntents(
    () => `id-${++n}`,
    async () => {},
  );
  const seen: string[] = [];
  const answer = (status: "applied" | "rejected" | "accepted") => async (id: string) => {
    seen.push(id);
    return { ...response, outcome: { ...response.outcome, command_id: id, status } };
  };
  // Click 1: two network failures then success -> same id replayed within the click.
  let fails = 2;
  const first = await intents.send(async (id) => {
    seen.push(id);
    if (fails-- > 0) throw new ApiError("offline", "NETWORK_ERROR", 503);
    return {
      ...response,
      outcome: { ...response.outcome, command_id: id, status: "applied" as const },
    };
  });
  assert.deepEqual(seen, ["id-1", "id-1", "id-1"]);
  assert.equal(first.outcome.command_id, "id-1");
  // Clicks 2-4 (accepted, applied, rejected): never reuse an earlier id.
  await intents.send(answer("accepted"));
  await intents.send(answer("applied"));
  await intents.send(answer("rejected"));
  assert.deepEqual(seen.slice(3), ["id-2", "id-3", "id-4"]);
  // A failed click (retries exhausted) does not leak its id to the next click.
  await assert.rejects(
    intents.send(async (id) => {
      seen.push(id);
      throw new ApiError("offline", "NETWORK_ERROR", 503);
    }),
  );
  assert.deepEqual(seen.slice(6), ["id-5", "id-5", "id-5"], "bounded attempts");
  await intents.send(answer("applied"));
  assert.equal(seen.at(-1), "id-6");
  // A definitive 4xx is not retried.
  let calls = 0;
  await assert.rejects(
    intents.send(async () => {
      calls++;
      throw new ApiError("conflict", "CONFLICT", 409);
    }),
  );
  assert.equal(calls, 1);
});

test("a network error is not a gone Runtime; a 502/404 still is", () => {
  assert.equal(isRuntimeGone(new ApiError("net", "NETWORK_ERROR", 503)), false);
  assert.equal(isRuntimeGone(new ApiError("bad", "BAD_GATEWAY", 502)), true);
  assert.equal(isRuntimeGone(new ApiError("nf", "NOT_FOUND", 404)), true);
});

test("rescue visibility uses server signals only; forged stream metadata is ignored", () => {
  const session = { execution_contract: "p0.execution.v1" };
  assert.equal(isP0Execution("facebook", session, ""), true);
  assert.equal(isP0Execution("facebook", {}, "merchant_preparation_required"), true);
  assert.equal(isP0Execution("facebook", undefined, undefined), false);
  assert.equal(isP0Execution("facebook", {}, "legacy"), false);
  assert.equal(
    isP0Execution("facebook", { p0_execution_contract: "p0.execution.v1" }, "legacy"),
    false,
  );
  // platform gates P0 detection; TikTok/legacy never is P0.
  assert.equal(isP0Execution("tiktok", session, "merchant_preparation_required"), false);
  assert.equal(isP0Execution(undefined, session), false);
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
      sendExecutionCommand("t", "s-f3", "hold", "gen-A", { slice: false }),
      /stale_generation.*làm mới/,
    );
    assert.deepEqual(sent, ["gen-A"]);
    await assert.rejects(
      sendExecutionCommand("t", "s-f3", "hold", undefined, { slice: false }),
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
  const keys: string[] = [];
  const busy: Array<string | null> = [];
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
    runtimeSession: unknown = { metadata },
  ) =>
    createProjectsActions({
      runAction: async (
        k: string,
        _l: string,
        action: (fx: { toast: (m: string) => void }) => Promise<unknown>,
      ) => {
        keys.push(k);
        try {
          return await action({ toast: () => {} });
        } catch (error) {
          calls.push(`error:${(error as Error).message}`);
        }
      },
      setBusyAction: (key: string | null) => busy.push(key),
      activeTenantID: "t",
      selectedStream: { id, status: "live", metadata: {}, platform },
      runtimeSession,
      upsertStream: () => {},
    } as never);
  try {
    const p0 = { execution_contract: "p0.execution.v1" };
    shownExecutions.remember("s-f2", { generation: "gen-A", capabilities: rescueCaps });
    await make(p0).transitionStream("stop", "r");
    await make(p0).transitionStream("emergency-stop", "r");
    await make(p0).transitionStream("pause", "r");
    assert.deepEqual(calls.slice(0, 2), ["command:end", "command:emergency_end"]);
    // The pressed Stop / Emergency button is busy (also during the state refresh).
    assert.deepEqual(keys.slice(0, 2), ["stream-stop", "stream-emergency-stop"]);
    assert.deepEqual(busy.slice(0, 2), ["stream-stop", "stream-emergency-stop"]);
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
  const p0 = { execution_contract: "p0.execution.v1" };
  const restore = stubApi({
    getAIRuntimeSession: async () => ({ metadata: p0 }),
    getStreamReadiness: async () => ({ preparation_mode: "legacy" }),
    // The on-air stop reads the execution state first, like "Kết thúc".
    getAIRuntimeExecution: async () => ({
      state: { generation: "gen-A" },
      capabilities: rescueCaps,
    }),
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
      runAction: async (
        _k: string,
        _l: string,
        action: (fx: { toast: (m: string) => void }) => Promise<unknown>,
      ) => action({ toast: () => {} }),
      activeTenantID: "t",
      selectedStream: { id: "s-f5", status, metadata: {}, platform: "facebook" },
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
  const p0 = { execution_contract: "p0.execution.v1" };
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
      runAction: async (
        _k: string,
        _l: string,
        action: (fx: { toast: (m: string) => void }) => Promise<unknown>,
      ) => {
        try {
          return await action({ toast: (m: string) => toasts.push(m) });
        } catch (error) {
          errors.push((error as Error).message);
        }
      },
      activeTenantID: "t",
      selectedStream: { id: "s-rb", status: "live", metadata: {}, platform: "facebook" },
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
    // 502 is an unknown result: the same click retries (bounded) before the fallback.
    assert.deepEqual(calls, ["command:end", "command:end", "command:end", "transition:stop"]);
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

// R1/O3: the AI-panel Stop and Interrupt use the execution command only when the
// session advertises it; otherwise the legacy runtime call (the API refuses it on
// rescue-marked sessions, so the fallback fails safe).
test("AI-panel Stop/Interrupt: command only with capability on a P0 Facebook stream", async () => {
  const calls: string[] = [];
  let readiness: () => Promise<unknown> = async () => ({ preparation_mode: "merchant_prep" });
  let executionCaps: unknown = null;
  const restore = stubApi({
    getAIRuntimeSession: async () => ({ metadata: {} }),
    // The on-air stop reads the execution state first (no capability => nothing cached).
    getAIRuntimeExecution: async () => {
      if (!executionCaps) throw new ApiError("no execution", "NOT_FOUND", 404);
      return { state: { generation: "g" }, capabilities: executionCaps };
    },
    getStreamReadiness: async () => {
      calls.push("readiness");
      return readiness();
    },
    requestAIRuntimeCommand: async (_t: string, _s: string, command: string) => {
      calls.push(`command:${command}`);
      return { replayed: false, outcome: { ...response.outcome, command, status: "applied" } };
    },
    stopAIRuntime: async () => (calls.push("runtime-stop"), { metadata: {} }),
    interruptAIRuntime: async () => (calls.push("runtime-interrupt"), { metadata: {} }),
  });
  const actions = (id: string, platform = "facebook") =>
    createRuntimeActions({
      runAction: async (
        _k: string,
        _l: string,
        action: (fx: { toast: (m: string) => void }) => Promise<unknown>,
      ) => action({ toast: () => {} }),
      activeTenantID: "t",
      selectedStream: { id, status: "live", metadata: {}, platform },
      setRuntimeSession: () => {},
      setRuntimeMediaSources: () => {},
    } as never);
  const both = async (id: string, platform?: string) => {
    calls.length = 0;
    await actions(id, platform).stopAIRuntime();
    await actions(id, platform).interruptAIRuntime();
    return [...calls];
  };
  try {
    // P0 readiness without the capability: legacy calls.
    shownExecutions.forget("s-r1");
    assert.deepEqual(await both("s-r1"), [
      "readiness",
      "runtime-stop",
      "readiness",
      "runtime-interrupt",
    ]);
    // P0 with the capability: commands.
    executionCaps = rescueCaps;
    shownExecutions.remember("s-r1", { generation: "g", capabilities: rescueCaps });
    assert.deepEqual(await both("s-r1"), [
      "readiness",
      "command:end",
      "readiness",
      "command:interrupt",
    ]);
    // Legacy Facebook keeps the legacy call even with capabilities cached.
    readiness = async () => ({ preparation_mode: "legacy" });
    assert.deepEqual(await both("s-r1"), [
      "readiness",
      "runtime-stop",
      "readiness",
      "runtime-interrupt",
    ]);
    // TikTok: legacy calls and no readiness request at all.
    assert.deepEqual(await both("s-r1", "tiktok"), ["runtime-stop", "runtime-interrupt"]);
    // Readiness fails: legacy fallback, Stop is not blocked.
    readiness = async () => {
      throw new Error("readiness down");
    };
    shownExecutions.forget("s-r1");
    assert.deepEqual(await both("s-r1"), [
      "readiness",
      "runtime-stop",
      "readiness",
      "runtime-interrupt",
    ]);
  } finally {
    shownExecutions.forget("s-r1");
    restore();
  }
});
