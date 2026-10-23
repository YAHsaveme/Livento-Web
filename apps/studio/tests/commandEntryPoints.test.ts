import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test as nodeTest } from "node:test";
import { api, ApiError } from "../src/api";
import { classifyLiveCreditError } from "../src/api/liveCredits";
import { viewerCountForDisplay } from "../src/features/merchant-outcomes/availability";
import { isUnresolved } from "../src/features/merchant-outcomes/commandView";
import { listPending } from "../src/features/merchant-outcomes/pendingCommands";
import { createRunAction } from "../src/features/studio-actions/runAction";
import {
  CommandUnconfirmed,
  correlates,
  generationIsOlder,
  outcomesLiveFor,
  shownExecutions,
} from "../src/features/studio-actions/executionOutcome";
import { createProjectsActions } from "../src/features/studio-actions/projects";
import { createRuntimeActions } from "../src/features/studio-actions/runtime";
import type { ExecutionCommand, ExecutionCommandResponse } from "../src/types";

// P0-FB-021: the REAL shared action handler (the one App uses), the REAL runtime/projects action
// factories, the REAL sender and the REAL shared execution store, with API doubles only.
// Bug classes swept across ALL command entry points (RescueControls runRescueCommand, runtime
// Stop, Interrupt, Studio Stop, Studio Emergency):
//  1. completion truth: only a CORRELATED applied response is success;
//  2. context fence: captured before the first await, workspace + session + generation;
//  3. eligibility/readiness: confirmed capability survives read outages, readiness does not;
//  4. gating: persistence and every new behavior need flag AND capability; completion truth is
//     flag-only (never claim success without a correlated applied response).

// Set up inside each test: other suites register their own global hooks (window/token).
const test = (name: string, fn: () => void | Promise<void>) =>
  nodeTest(name, async () => {
    setup();
    try {
      await fn();
    } finally {
      teardown();
    }
  });

// Inspection tests extract code regions; a wrong marker order or a missing marker must FAIL, not
// silently produce an empty string that makes later assertions vacuous.
function sliceOf(src: string, start: string, end: string): string {
  const a = src.indexOf(start);
  const b = src.indexOf(end);
  assert.ok(a >= 0, `start marker not found: ${start}`);
  assert.ok(b >= 0, `end marker not found: ${end}`);
  assert.ok(a < b, `end marker precedes start marker: ${start} .. ${end}`);
  const out = src.slice(a, b);
  assert.ok(out.length > 40, `extracted region is empty: ${start} .. ${end}`);
  return out;
}

const TENANT = "11111111-1111-4111-8111-111111111111";
const STREAM = "22222222-2222-4222-8222-222222222222";
const OTHER_STREAM = "33333333-3333-4333-8333-333333333333";
const token = `h.${Buffer.from(JSON.stringify({ sub: "user-e", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.s`;

const originalWindow = globalThis.window;
const saved: Record<string, unknown> = {};
const patched = [
  "requestAIRuntimeCommand",
  "getAIRuntimeSession",
  "getStreamReadiness",
  "getAIRuntimeExecution",
  "listStreams",
  "stopAIRuntime",
  "transitionStream",
] as const;
let toasts: string[] = [];
let activities: Array<{ detail: string; tone?: string }> = [];
let posts: string[] = [];
let store: Map<string, string>;
let storage: ReturnType<typeof memoryStore>;
// What the operator is looking at NOW (App's contextRef / generation).
let currentScope = "";
let currentGeneration = "3";

function memoryStore() {
  const m = new Map<string, string>();
  store = m;
  storage = {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  return storage;
}

const runAction = () =>
  createRunAction({
    setBusyAction: () => {},
    setToast: (m) => toasts.push(m),
    addActivity: (_t, detail, _s, tone) => activities.push({ detail, tone }),
    setConnection: () => {},
    getContext: () => currentScope,
    getGeneration: () => currentGeneration,
  });

const CAPS_WITH = {
  version: "p0.execution.v1" as const,
  available: ["command.end", "command.interrupt", "command.emergency_end", "merchant.outcomes.v1"],
};
const CAPS_WITHOUT_COMMANDS = {
  version: "p0.execution.v1" as const,
  available: [] as string[],
};
const CAPS_WITHOUT = {
  version: "p0.execution.v1" as const,
  available: ["command.end", "command.interrupt", "command.emergency_end"],
};
const observe = (caps = CAPS_WITH, generation = "3", stream = STREAM) =>
  shownExecutions.observe(TENANT, stream, { state: { generation }, capabilities: caps });

function setup() {
  const s = memoryStore();
  globalThis.window = {
    atob: globalThis.atob,
    localStorage: s,
    sessionStorage: s,
    location: { origin: "http://web.test", pathname: "/", search: "", assign: () => {} },
    setTimeout,
  } as unknown as Window & typeof globalThis;
  api.setTokens({ access_token: token, refresh_token: "x", expires_in: 3600 });
  for (const k of patched) saved[k] = (api as never)[k];
  toasts = [];
  activities = [];
  posts = [];
  currentScope = `${TENANT}|${STREAM}`;
  currentGeneration = "3";
  shownExecutions.reset();
  observe();
  const a = api as unknown as Record<string, unknown>;
  a.getAIRuntimeSession = async () => ({
    id: "rt-1",
    metadata: { execution_contract: "p0.execution.v1" },
  });
  a.getStreamReadiness = async () => ({ preparation_mode: "merchant_preparation_required" });
  a.getAIRuntimeExecution = async () => ({
    state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
    capabilities:
      (shownExecutions.get(STREAM) as { capabilities: unknown } | undefined)?.capabilities ??
      CAPS_WITH,
  });
  a.listStreams = async () => [];
  a.stopAIRuntime = async () => ({ id: "rt-1" });
}
function teardown() {
  for (const k of patched) (api as never)[k] = saved[k] as never;
  shownExecutions.reset();
  globalThis.window = originalWindow;
}

const stream = { id: STREAM, status: "live", platform: "facebook", title: "t" } as never;
function runtimeActions(outcomesFlag: boolean, action = runAction()) {
  return createRuntimeActions({
    outcomesFlag,
    upsertStream: () => {},
    refreshProfessionalStudio: async () => {},
    runAction: action,
    activeTenantID: TENANT,
    selectedStream: stream,
    selectedAvatarID: "",
    setRuntimeSession: () => {},
    setRuntimeCatalog: () => {},
    setMerchantPreparation: () => {},
    setMerchantPreparationBinding: () => {},
    setRuntimeMediaSources: () => {},
    liveAvatarHealth: null,
    setLiveAvatarSession: () => {},
    setLiveAvatarMediaToken: () => {},
  } as never);
}
function projectsActions(
  outcomesFlag: boolean,
  action = runAction(),
  upsert: (s: unknown) => void = () => {},
) {
  const ctx = {
    outcomesFlag,
    runAction: action,
    activeTenantID: TENANT,
    selectedStream: stream,
    upsertStream: upsert,
    setStreamEvents: () => {},
    runtimeSession: { id: "rt-1", metadata: { execution_contract: "p0.execution.v1" } },
    preparationMode: "merchant_preparation_required",
    setToast: (m: string) => toasts.push(m),
    setBusyAction: () => {},
  };
  return createProjectsActions(ctx as unknown as Parameters<typeof createProjectsActions>[0]);
}
const pending = () =>
  listPending(storage as unknown as Storage, {
    userID: "user-e",
    tenantID: TENANT,
    sessionID: STREAM,
    generation: "3",
  });
const lastToast = () => toasts[toasts.length - 1] ?? "";
const noGoodActivity = () => activities.every((a) => a.tone !== "good");

type Mutate = (r: ExecutionCommandResponse) => void;
function respond(
  status: "accepted" | "applied" | "rejected",
  mutate?: Mutate,
  gate?: Promise<void>,
) {
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
    tenantID: string,
    streamID: string,
    command: ExecutionCommand,
    id: string,
    _requestedAt: string,
    generation: string,
  ) => {
    posts.push(id);
    if (gate) await gate;
    const r: ExecutionCommandResponse = {
      replayed: false,
      outcome: {
        tenant_id: tenantID,
        business_session_id: streamID,
        runtime_session_id: "rt-1",
        generation,
        command_id: id,
        command,
        actor_id: "a",
        requested_at: "2026-10-05T10:00:00Z",
        status,
        result_at: "2026-10-05T10:00:01Z",
        effect: status === "applied" ? "closing_started" : undefined,
        reason_code: status === "rejected" ? "stale_generation" : undefined,
      },
    };
    mutate?.(r);
    return r;
  };
}
const answer = (status: "accepted" | "applied") => respond(status);
function lose() {
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
    _t: string,
    _s: string,
    _c: ExecutionCommand,
    id: string,
  ) => {
    posts.push(id);
    throw new ApiError("offline", "NETWORK_ERROR", 503);
  };
}
const deferred = () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  return { gate, release };
};
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

// ---- 1. completion truth, every entry point -------------------------------------------------
test("Stop (runtime): an accepted End is 'chờ xác nhận', not 'hoàn tất' nor green, and its id is remembered", async () => {
  answer("accepted");
  await runtimeActions(true).stopAIRuntime();
  assert.match(lastToast(), /chờ xác nhận/);
  assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
  assert.deepEqual(
    activities.map((a) => a.tone),
    ["warn"],
  );
  assert.deepEqual(
    pending().map((p) => p.command_id),
    posts,
  );
  assert.equal(pending()[0].command, "end");
});

test("Interrupt: accepted is unconfirmed and remembered", async () => {
  answer("accepted");
  await runtimeActions(true).interruptAIRuntime();
  assert.match(lastToast(), /chờ xác nhận/);
  assert.equal(noGoodActivity(), true);
  assert.equal(pending()[0]?.command, "interrupt");
});

test("Studio Stop and Emergency (projects): accepted is unconfirmed and remembered", async () => {
  for (const action of ["stop", "emergency-stop"]) {
    toasts = [];
    activities = [];
    store.clear();
    answer("accepted");
    await projectsActions(true).transitionStream(action, "r");
    assert.match(lastToast(), /chờ xác nhận/, action);
    assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/, action);
    assert.equal(noGoodActivity(), true, action);
    assert.equal(pending().length, 1, action);
    assert.equal(pending()[0].command, action === "stop" ? "end" : "emergency_end");
  }
});

test("rescue path: accepted is unconfirmed", async () => {
  answer("accepted");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /chờ xác nhận/);
  assert.equal(noGoodActivity(), true);
  assert.equal(pending().length, 1);
});

test("a transport-unknown result is 'chưa xác nhận', not a failure, and the id survives", async () => {
  lose();
  await runtimeActions(true).stopAIRuntime();
  assert.match(lastToast(), /Chưa xác nhận kết quả/);
  assert.doesNotMatch(lastToast(), /thất bại/);
  assert.equal(pending().length, 1);
  assert.equal(new Set(posts).size, 1, "the same id is replayed, never a new command");
  assert.equal(pending()[0].command_id, posts[0]);
});

test("applied (correlated) is still success on every entry point", async () => {
  for (const run of [
    () => runtimeActions(true).stopAIRuntime(),
    () => runtimeActions(true).interruptAIRuntime(),
    () => runtimeActions(true).runRescueCommand("end", "3"),
    () => projectsActions(true).transitionStream("stop", "r"),
  ]) {
    toasts = [];
    activities = [];
    answer("applied");
    await run();
    assert.match(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
    assert.equal(activities[0].tone, "good");
  }
});

test("flag off: old behavior everywhere, nothing stored", async () => {
  answer("accepted");
  await runtimeActions(false).stopAIRuntime();
  assert.match(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/, "pre-021: accepted resolved as before");
  assert.equal(pending().length, 0);
  toasts = [];
  lose();
  await runtimeActions(false).stopAIRuntime();
  assert.match(lastToast(), /thất bại/);
  assert.equal(pending().length, 0);
});

test("flag on, capability ABSENT: never a false success, but NO persistence (D1)", async () => {
  shownExecutions.reset();
  observe(CAPS_WITHOUT); // a successful read WITHOUT merchant.outcomes.v1
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), false);
  answer("accepted");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /chờ xác nhận/);
  assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
  assert.equal(noGoodActivity(), true);
  assert.equal(pending().length, 0, "no recovery pointer without the capability");
  toasts = [];
  lose();
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /Chưa xác nhận kết quả/);
  assert.equal(pending().length, 0);
  // and no new fence either: the pre-021 handler behavior
  toasts = [];
  answer("applied");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
});

test("no capability information at all: an accepted End is never 'hoàn tất' (flag on), nothing stored", async () => {
  shownExecutions.reset();
  answer("accepted");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /chờ xác nhận/);
  assert.equal(noGoodActivity(), true);
  assert.equal(pending().length, 0);
});

test("a command that is not recorded stays recoverable until applied/rejected", () => {
  for (const state of ["pending", "accepted", "unknown", "unavailable", "not_recorded"] as const)
    assert.equal(isUnresolved(state), true, state);
  for (const state of ["applied", "rejected", "sending"] as const)
    assert.equal(isUnresolved(state), false, state);
});

// ---- 1b. correlation of the response with the issued request -------------------------------------
test("an applied response for ANOTHER command/tenant/session/generation is never success (sender path)", async () => {
  const breakers: Array<[string, Mutate]> = [
    ["command id", (r) => (r.outcome.command_id = "someone-else")],
    ["command", (r) => (r.outcome.command = "interrupt")],
    ["tenant", (r) => (r.outcome.tenant_id = "44444444-4444-4444-8444-444444444444")],
    ["session", (r) => (r.outcome.business_session_id = OTHER_STREAM)],
    ["generation", (r) => (r.outcome.generation = "9")],
  ];
  for (const [what, mutate] of breakers) {
    for (const run of [
      (onOutcome: () => void) => runtimeActions(true).runRescueCommand("end", "3", onOutcome),
      () => runtimeActions(true).stopAIRuntime(),
      () => projectsActions(true).transitionStream("stop", "r"),
    ]) {
      toasts = [];
      activities = [];
      let forwarded = 0;
      respond("applied", mutate);
      await run(() => forwarded++);
      assert.match(lastToast(), /không khớp/, what);
      assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/, what);
      assert.equal(noGoodActivity(), true, what);
      assert.equal(
        forwarded,
        0,
        `${what}: an uncorrelated response is not forwarded as an outcome`,
      );
    }
  }
});

test("correlates(): identity, command and id must all match; a stale_generation rejection may carry the current generation", () => {
  const base = {
    tenantID: TENANT,
    sessionID: STREAM,
    generation: "3",
    command: "end",
    commandID: "c1",
  };
  const r = (patch: Record<string, unknown> = {}) =>
    ({
      replayed: false,
      outcome: {
        tenant_id: TENANT,
        business_session_id: STREAM,
        runtime_session_id: "rt",
        generation: "3",
        command_id: "c1",
        command: "end",
        actor_id: "a",
        requested_at: "x",
        status: "applied",
        result_at: "y",
        ...patch,
      },
    }) as unknown as ExecutionCommandResponse;
  assert.equal(correlates(r(), base), true);
  assert.equal(correlates(undefined, base), false);
  for (const patch of [
    { command_id: "c2" },
    { command: "hold" },
    { tenant_id: "t" },
    { business_session_id: "s" },
    { generation: "4" },
  ])
    assert.equal(correlates(r(patch), base), false, JSON.stringify(patch));
  assert.equal(
    correlates(r({ generation: "4", status: "rejected", reason_code: "stale_generation" }), base),
    true,
  );
  assert.equal(
    correlates(r({ generation: "4", status: "rejected", reason_code: "other" }), base),
    false,
  );
});

// ---- 2. context fence, every entry point ---------------------------------------------------------------
const lateEntries: Array<[string, (gate: Promise<void>) => Promise<unknown>]> = [
  ["runtime Stop", () => runtimeActions(true).stopAIRuntime()],
  ["Interrupt", () => runtimeActions(true).interruptAIRuntime()],
  ["rescue End", () => runtimeActions(true).runRescueCommand("end", "3")],
  ["Studio Stop", () => projectsActions(true).transitionStream("stop", "r")],
  ["Studio Emergency", () => projectsActions(true).transitionStream("emergency-stop", "r")],
];

test("every entry point: a late completion issued in session A writes nothing into session B", async () => {
  for (const [name, start] of lateEntries) {
    toasts = [];
    activities = [];
    currentScope = `${TENANT}|${STREAM}`;
    const { gate, release } = deferred();
    respond("applied", undefined, gate);
    const done = start(gate);
    await tick();
    currentScope = `${TENANT}|${OTHER_STREAM}`; // operator switched session
    release();
    await done;
    assert.deepEqual(toasts, [toasts[0]], `${name}: only the 'running' toast, no completion in B`);
    assert.doesNotMatch(
      toasts.join("|"),
      /Đã gửi yêu cầu dừng|Đã xử lý|thất bại|chờ xác nhận/,
      name,
    );
    assert.deepEqual(activities, [], name);
  }
});

test("Stop in A, switch to B DURING execution discovery, then A resolves: nothing is shown in B", async () => {
  const discovery = deferred();
  (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
    await discovery.gate; // slow Runtime read before the command is even issued
    return {
      state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
      capabilities: CAPS_WITH,
    };
  };
  answer("applied");
  const done = projectsActions(true).transitionStream("stop", "r");
  await tick();
  currentScope = `${TENANT}|${OTHER_STREAM}`; // switched while discovery is still running
  discovery.release();
  await done;
  assert.equal(posts.length, 1, "the command still targets A");
  assert.doesNotMatch(toasts.join("|"), /Đã gửi yêu cầu dừng|Đã xử lý|thất bại|chờ xác nhận/);
  assert.deepEqual(activities, []);
});

test("generation moved on: a late success/unconfirmed feedback is suppressed, a stale_generation rejection is still shown", async () => {
  // success
  let g = deferred();
  respond("applied", undefined, g.gate);
  let done = runtimeActions(true).runRescueCommand("end", "3");
  await tick();
  currentGeneration = "4"; // the session advanced to generation 4 (same session)
  g.release();
  await done;
  assert.doesNotMatch(toasts.join("|"), /Đã gửi yêu cầu dừng|Đã xử lý/);
  assert.deepEqual(activities, []);
  // accepted (unconfirmed) belongs to the old generation as well
  currentGeneration = "3";
  toasts = [];
  g = deferred();
  respond("accepted", undefined, g.gate);
  done = runtimeActions(true).runRescueCommand("end", "3");
  await tick();
  currentGeneration = "4";
  g.release();
  await done;
  assert.doesNotMatch(toasts.join("|"), /chờ xác nhận/);
  // the command's own rejection (stale_generation) must surface its message
  currentGeneration = "3";
  toasts = [];
  activities = [];
  g = deferred();
  respond("rejected", (r) => (r.outcome.generation = "4"), g.gate);
  done = runtimeActions(true).runRescueCommand("end", "3");
  await tick();
  currentGeneration = "4";
  g.release();
  await done;
  assert.match(lastToast(), /thất bại: stale_generation/);
  assert.equal(activities.at(-1)?.tone, "danger");
});

test("the fence follows the flag, not capability discovery (capability absent or unknown: still fenced)", async () => {
  for (const setupStore of [
    () => {
      shownExecutions.reset();
      observe(CAPS_WITHOUT);
    },
    () => shownExecutions.reset(), // eligibility not (yet) known at all
  ]) {
    setupStore();
    toasts = [];
    currentScope = `${TENANT}|${STREAM}`;
    const { gate, release } = deferred();
    respond("applied", undefined, gate);
    const done = runtimeActions(true).runRescueCommand("end", "3");
    await tick();
    currentScope = `${TENANT}|${OTHER_STREAM}`;
    release();
    await done;
    assert.doesNotMatch(toasts.join("|"), /Đã gửi yêu cầu dừng|Đã xử lý/);
  }
  // Toast scope protection applies even when the outcomes feature is off.
  toasts = [];
  currentScope = `${TENANT}|${STREAM}`;
  const g = deferred();
  respond("applied", undefined, g.gate);
  const done = runtimeActions(false).runRescueCommand("end", "3");
  await tick();
  currentScope = `${TENANT}|${OTHER_STREAM}`;
  g.release();
  await done;
  assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
});

test("Stop from UNKNOWN eligibility: switch to B, discovery then confirms the capability, A's success still never shows in B", async () => {
  shownExecutions.reset(); // eligibility unknown at the click
  const discovery = deferred();
  (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
    await discovery.gate;
    return {
      state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
      capabilities: CAPS_WITH, // the capability is confirmed only now
    };
  };
  answer("applied");
  const done = projectsActions(true).transitionStream("stop", "r");
  await tick();
  currentScope = `${TENANT}|${OTHER_STREAM}`;
  discovery.release();
  await done;
  assert.equal(posts.length, 0, "no confirmed generation at the click: nothing is sent (rule)");
  assert.doesNotMatch(toasts.join("|"), /Đã gửi yêu cầu dừng|Đã xử lý|thất bại|chờ xác nhận/);
  assert.deepEqual(activities, []);
});

test("Runtime fallback notice goes through the same fenced token (never shown in another session)", async () => {
  const gone = (gate?: Promise<void>) => {
    (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
      _t: string,
      _s: string,
      _c: ExecutionCommand,
      id: string,
    ) => {
      posts.push(id);
      if (gate) await gate;
      throw new ApiError("gone", "HTTP_ERROR", 404); // Runtime gone: business-route fallback
    };
    (api as unknown as Record<string, unknown>).transitionStream = async () => ({
      id: STREAM,
      status: "stopped",
    });
  };
  // control: still in A, the notice and the legacy completion are shown
  gone();
  await projectsActions(true).transitionStream("stop", "r");
  assert.match(toasts.join("|"), /Runtime không phản hồi/);
  // switched to B before the fallback runs: no notice, no completion in B
  toasts = [];
  activities = [];
  currentScope = `${TENANT}|${STREAM}`;
  shownExecutions.observe(TENANT, STREAM, { state: { generation: "3" }, capabilities: CAPS_WITH });
  const { gate, release } = deferred();
  gone(gate);
  const done = projectsActions(true).transitionStream("stop", "r");
  await tick();
  currentScope = `${TENANT}|${OTHER_STREAM}`;
  release();
  await done;
  assert.doesNotMatch(
    toasts.join("|"),
    /Runtime không phản hồi|Đã gửi yêu cầu dừng|Đã xử lý|thất bại/,
  );
  assert.deepEqual(activities, []);
});

test("the shared store rejects an OLDER discovery itself: a late generation 3 never reopens the fence", async () => {
  shownExecutions.reset();
  observe(CAPS_WITH, "4"); // RescueControls discovered generation 4
  shownExecutions.observe(TENANT, STREAM, {
    state: { generation: "3" },
    capabilities: CAPS_WITHOUT,
  }); // App's late, older read
  assert.equal(shownExecutions.generationOf(STREAM), "4");
  assert.equal(shownExecutions.get(STREAM)?.generation, "4");
  assert.deepEqual(
    shownExecutions.get(STREAM)?.capabilities,
    CAPS_WITH,
    "older discovery does not replace readiness",
  );
  assert.equal(
    outcomesLiveFor(true, shownExecutions, TENANT, STREAM),
    true,
    "nor revoke eligibility",
  );
  shownExecutions.remember(STREAM, { generation: "2", capabilities: CAPS_WITHOUT }); // same rule for remember()
  assert.equal(shownExecutions.get(STREAM)?.generation, "4");
  assert.equal(generationIsOlder("3", "4"), true);
  assert.equal(generationIsOlder("10", "9"), false, "numeric, not lexical");
  assert.equal(generationIsOlder("4", "4"), false);
  assert.equal(generationIsOlder("x", "4"), false);
  // the race through the production store as the fence's generation source
  shownExecutions.reset();
  observe(CAPS_WITH, "3");
  const gated = deferred();
  respond("applied", undefined, gated.gate);
  const action = createRunAction({
    setBusyAction: () => {},
    setToast: (m) => toasts.push(m),
    addActivity: (_t, detail, _s, tone) => activities.push({ detail, tone }),
    setConnection: () => {},
    getContext: () => currentScope,
    getGeneration: () => shownExecutions.generationOf(STREAM), // production wiring, not injected
  });
  const done = runtimeActions(true, action).runRescueCommand("end", "3");
  await tick();
  observe(CAPS_WITH, "4"); // RescueControls discovers generation 4
  observe(CAPS_WITH, "3"); // a late OLDER discovery lands afterwards
  gated.release();
  await done;
  assert.doesNotMatch(
    toasts.join("|"),
    /Đã gửi yêu cầu dừng|Đã xử lý/,
    "the gen-3 End must not report success",
  );
  assert.deepEqual(activities, []);
});

test("sweep: nothing reachable from an issued command writes feedback outside the fenced token", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  const between = (src: string, from: string, to: string) => sliceOf(src, from, to);
  const projects = read("src/features/studio-actions/projects.ts");
  const transition = between(
    projects,
    "async function transitionStream",
    "async function createStream",
  );
  assert.doesNotMatch(transition, /setToast\(/, "Stop/Emergency fallback notice uses fx.toast");
  assert.doesNotMatch(transition, /addActivity\(/);
  assert.match(transition, /fx\.toast\(/);
  assert.equal((transition.match(/runAction\(/g) ?? []).length, 3);
  assert.equal(
    (transition.match(/fenceOpts/g) ?? []).length >= 4,
    true,
    "every runAction of the flow carries the token",
  );
  const runtime = read("src/features/studio-actions/runtime.ts");
  const commands = between(
    runtime,
    "async function stopAIRuntime",
    "async function sayWithAIRuntime",
  );
  assert.doesNotMatch(commands, /setToast\(|addActivity\(/);
  assert.equal((commands.match(/fenceFor\(/g) ?? []).length, 3, "stop, interrupt, rescue");
  // runAction is the only place that writes the toast/activity/busy of an action
  const handler = read("src/features/studio-actions/runAction.ts");
  // every toast write goes through the sequenced showToast (showToast, plus runAction.show for follow-up tickets)
  assert.equal((handler.match(/deps\.setToast\(/g) ?? []).length, 2);
  assert.equal((handler.match(/showToast\(/g) ?? []).length >= 5, true);
});

test("a late completion in another context writes nothing; busy state is owned by the newest action", async () => {
  let current = "tenant|A";
  const run = createRunAction({
    setBusyAction: () => {},
    setToast: (m) => toasts.push(m),
    addActivity: (_t, detail, _s, tone) => activities.push({ detail, tone }),
    setConnection: () => {},
    getContext: () => current,
  });
  const { gate, release } = deferred();
  let succeeded = 0;
  const done = run(
    "end-A",
    "Kết thúc A",
    async () => {
      await gate;
      return 1;
    },
    () => succeeded++,
    { fence: true },
  );
  current = "tenant|B";
  release();
  await done;
  assert.deepEqual(toasts, ["Kết thúc A…"]);
  assert.deepEqual(activities, []);
  assert.equal(succeeded, 0);
  toasts = [];
  await run(
    "x",
    "L",
    async () => {
      current = "tenant|C";
      throw new Error("boom");
    },
    undefined,
    { fence: true },
  );
  assert.deepEqual(toasts, ["L…"]);
  const b1: Array<string | null> = [];
  const run2 = createRunAction({
    setBusyAction: (k) => b1.push(k),
    setToast: () => {},
    addActivity: () => {},
    setConnection: () => {},
    getContext: () => current,
  });
  let rel1: () => void = () => {};
  const first = run2("A", "A", () => new Promise<void>((r) => (rel1 = r)), undefined, {
    fence: true,
  });
  let rel2: () => void = () => {};
  const second = run2("B", "B", () => new Promise<void>((r) => (rel2 = r)), undefined, {
    fence: true,
  });
  rel1();
  await first;
  assert.deepEqual(b1, ["A", "B"], "A finishing late must not clear B's busy state");
  rel2();
  await second;
  assert.deepEqual(b1, ["A", "B", null]);
});

// ---- 3. eligibility survives outages, readiness does not ------------------------------------------------
test("confirmed eligibility survives a failed read; command readiness does not; a read without the capability revokes it", () => {
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), true);
  shownExecutions.forget(STREAM); // App's second read FAILED and deleted the entry
  assert.equal(shownExecutions.get(STREAM), undefined, "readiness is gone");
  assert.equal(shownExecutions.generationOf(STREAM), "3", "the last confirmed generation stays");
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), true, "eligibility stays");
  assert.equal(outcomesLiveFor(false, shownExecutions, TENANT, STREAM), false, "flag off = off");
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, OTHER_STREAM), false, "per stream");
  shownExecutions.observe(TENANT, STREAM, {
    state: { generation: "3" },
    capabilities: CAPS_WITHOUT,
  });
  assert.equal(
    outcomesLiveFor(true, shownExecutions, TENANT, STREAM),
    false,
    "a successful read without the capability",
  );
  shownExecutions.confirmEligibility(TENANT, STREAM);
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), true);
  shownExecutions.reset(); // logout
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), false);
});

test("outage after confirmation: unknown viewers stay unknown, legacy values only without the slice", () => {
  const emptyAggregate = {
    session_id: STREAM,
    summary: { latest_viewers: 0, sample_count: 0, peak_viewers: 0, average_viewers: 0 },
  };
  shownExecutions.forget(STREAM); // outage
  const live = outcomesLiveFor(true, shownExecutions, TENANT, STREAM);
  assert.equal(live, true);
  assert.equal(viewerCountForDisplay(live, emptyAggregate, STREAM), null, "not '0 người xem'");
  // a supported measurement is still shown
  assert.equal(
    viewerCountForDisplay(
      live,
      {
        session_id: STREAM,
        summary: { latest_viewers: 5, sample_count: 3, latest_at: "2026-10-05T10:00:00Z" },
      },
      STREAM,
    ),
    5,
  );
  // flag on but capability absent: the pre-021 display
  shownExecutions.observe(TENANT, STREAM, {
    state: { generation: "3" },
    capabilities: CAPS_WITHOUT,
  });
  assert.equal(
    viewerCountForDisplay(
      outcomesLiveFor(true, shownExecutions, TENANT, STREAM),
      emptyAggregate,
      STREAM,
    ),
    0,
  );
});

test("outage after confirmation: Live Credit keeps the explicit disabled-vs-outage semantics", () => {
  shownExecutions.forget(STREAM);
  const live = outcomesLiveFor(true, shownExecutions, TENANT, STREAM);
  // a bare 503 is an outage, not "disabled"
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "HTTP_ERROR", 503), live), {
    kind: "unavailable",
  });
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "LIVE_CREDITS_DISABLED", 503), live), {
    kind: "off",
  });
  // capability absent: the pre-021 mapping
  shownExecutions.observe(TENANT, STREAM, {
    state: { generation: "3" },
    capabilities: CAPS_WITHOUT,
  });
  const notLive = outcomesLiveFor(true, shownExecutions, TENANT, STREAM);
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "HTTP_ERROR", 503), notLive), {
    kind: "off",
  });
});

test("the shared execution store notifies App-level subscribers on every change", () => {
  let n = 0;
  const off = shownExecutions.subscribe(() => n++);
  const v = shownExecutions.version();
  shownExecutions.forget(STREAM);
  shownExecutions.observe(TENANT, STREAM, { state: { generation: "4" }, capabilities: CAPS_WITH });
  assert.equal(n, 2);
  assert.equal(shownExecutions.version(), v + 2);
  off();
  shownExecutions.forget(STREAM);
  assert.equal(n, 2);
});

test("logout (clearTokens) drops the confirmed eligibility with the pending pointers", () => {
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), true);
  api.clearTokens();
  assert.equal(outcomesLiveFor(true, shownExecutions, TENANT, STREAM), false);
});

// ---- round 8 ---------------------------------------------------------------------------------------------
test("the command target is captured at the click: Stop at gen 3, discovery pauses, gen 4 becomes current -> NO POST", async () => {
  for (const kind of ["stop", "interrupt"] as const) {
    toasts = [];
    activities = [];
    posts = [];
    shownExecutions.reset(); // generations are monotonic: start each probe from a clean store
    observe(CAPS_WITH, "3");
    currentGeneration = "3";
    const sentGenerations: string[] = [];
    (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
      _t: string,
      _s: string,
      _c: ExecutionCommand,
      id: string,
      _r: string,
      generation: string,
    ) => {
      posts.push(id);
      sentGenerations.push(generation);
      throw new ApiError("should not be reached", "HTTP_ERROR", 500);
    };
    const discovery = deferred();
    (api as unknown as Record<string, unknown>).getAIRuntimeSession = async () => {
      await discovery.gate; // session/readiness discovery pauses AFTER the click
      return { id: "rt-1", metadata: { execution_contract: "p0.execution.v1" } };
    };
    const actions = runtimeActions(true);
    const done = kind === "stop" ? actions.stopAIRuntime() : actions.interruptAIRuntime();
    await tick();
    observe(CAPS_WITH, "4"); // the session advanced while discovery was paused
    currentGeneration = "4";
    discovery.release();
    await done;
    assert.deepEqual(posts, [], `${kind}: nothing is sent to generation 4`);
    assert.match(lastToast(), /thất bại: stale_generation/, kind);
    assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/, kind);
  }
});

test("control: with an unchanged generation the command is sent pinned to the captured generation", async () => {
  observe(CAPS_WITH, "3");
  const sent: string[] = [];
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
    tenantID: string,
    streamID: string,
    command: ExecutionCommand,
    id: string,
    _r: string,
    generation: string,
  ) => {
    sent.push(generation);
    const r: ExecutionCommandResponse = {
      replayed: false,
      outcome: {
        tenant_id: tenantID,
        business_session_id: streamID,
        runtime_session_id: "rt-1",
        generation,
        command_id: id,
        command,
        actor_id: "a",
        requested_at: "x",
        status: "applied",
        result_at: "y",
      },
    };
    return r;
  };
  await runtimeActions(true).stopAIRuntime();
  await runtimeActions(true).interruptAIRuntime();
  assert.deepEqual(sent, ["3", "3"]);
});

test("startup writes obey the issued context: a delayed Stop writes no 'running' toast and cannot steal B's busy state", async () => {
  const busy: Array<string | null> = [];
  const act = createRunAction({
    setBusyAction: (k) => busy.push(k),
    setToast: (m) => toasts.push(m),
    addActivity: (_t, detail, _s, tone) => activities.push({ detail, tone }),
    setConnection: () => {},
    getContext: () => currentScope,
    getGeneration: () => currentGeneration,
  });
  const discovery = deferred();
  (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
    await discovery.gate;
    return {
      state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
      capabilities: CAPS_WITH,
    };
  };
  answer("applied");
  const stop = projectsActions(true, act).transitionStream("stop", "r");
  await tick();
  assert.deepEqual(busy, ["stream-stop"], "busy taken at the click, in A");
  // the operator switches to B and starts an action of its own
  currentScope = `${TENANT}|${OTHER_STREAM}`;
  const rel = deferred();
  const other = act("B-action", "Việc của B", () => rel.gate, undefined, { fence: true });
  await tick();
  assert.deepEqual(busy, ["stream-stop", "B-action"]);
  toasts = [];
  discovery.release();
  await stop; // A's runAction only starts now
  assert.deepEqual(toasts, [], "no startup toast, no completion toast for A in B");
  assert.equal(busy.at(-1), "B-action", "A did not clear or replace B's busy state");
  rel.release();
  await other;
  assert.equal(busy.at(-1), null);
  assert.deepEqual(busy.filter((b) => b === null).length, 1);
});

test("the post-success stream refresh is re-checked against the issued context before upsertStream", async () => {
  const upserts: unknown[] = [];
  for (const moves of ["generation", "session", "none"] as const) {
    upserts.length = 0;
    currentScope = `${TENANT}|${STREAM}`;
    currentGeneration = "3";
    observe(CAPS_WITH, "3");
    const gate = deferred();
    (api as unknown as Record<string, unknown>).listStreams = async () => {
      await gate.gate;
      return [{ id: STREAM, status: "ending" }];
    };
    answer("applied");
    await projectsActions(true, runAction(), (st) => upserts.push(st)).transitionStream(
      "stop",
      "r",
    );
    // End applied; the (un-awaited) refresh is now waiting on listStreams()
    if (moves === "generation") currentGeneration = "4";
    if (moves === "session") currentScope = `${TENANT}|${OTHER_STREAM}`;
    gate.release();
    await tick();
    assert.equal(upserts.length, moves === "none" ? 1 : 0, moves);
  }
});

test("RescueControls and the store share one older-generation gate (inspection)", () => {
  const rc = readFileSync("src/components/RescueControls.tsx", "utf8");
  const refresh = sliceOf(rc, "const refresh = useCallback", "useEffect(refresh");
  const gate = refresh.indexOf("generationIsOlder(");
  assert.ok(gate > 0);
  for (const w of [
    "setExecution(",
    "adoptBinding(",
    "setBinding(",
    "forgetBinding(",
    "shownExecutions.observe(",
  ])
    assert.ok(refresh.indexOf(w) > gate, `${w} comes after the older-generation gate`);
  const adopt = sliceOf(rc, "const adoptBinding", "// Flag on: responses");
  assert.ok(adopt.indexOf("generationIsOlder(") > 0);
  assert.ok(adopt.indexOf("generationIsOlder(") < adopt.indexOf("setBinding("));
  assert.ok(adopt.indexOf("generationIsOlder(") < adopt.indexOf("saveBinding("));
});

test("inventory: EVERY state write reachable from an issued command is accounted for (adding one fails this test)", () => {
  const WRITES =
    /\b(setToast|setBusyAction|addActivity|upsertStream|setExecution|setBinding|adoptBinding|saveBinding|forgetBinding|setRuntimeSession|setRuntimeMediaSources|setStreamEvents|setLast|setLoadFailed|setStreams|setSelectedStreamID)\(/g;
  const count = (txt: string) => {
    const out: Record<string, number> = {};
    for (const m of txt.matchAll(WRITES)) out[m[1]] = (out[m[1]] ?? 0) + 1;
    return out;
  };
  const read = (p: string) => readFileSync(p, "utf8");
  const region = (src: string, a: string, b: string) => sliceOf(src, a, b);
  const projects = read("src/features/studio-actions/projects.ts");
  const transition = region(
    projects,
    "async function transitionStream",
    "async function createStream",
  );
  // both upsertStream calls and the event log run inside runAction onSuccess callbacks (fenced
  // by the issued token); the first one re-checks the context after its async gap
  assert.deepEqual(count(transition), { upsertStream: 2, setStreamEvents: 1 });
  assert.ok(
    transition.indexOf("fx.current()") > 0 &&
      transition.indexOf("fx.current()") < transition.indexOf("upsertStream("),
  );
  const runtime = read("src/features/studio-actions/runtime.ts");
  const commands = region(
    runtime,
    "async function stopAIRuntime",
    "async function sayWithAIRuntime",
  );
  assert.deepEqual(
    count(commands),
    { setRuntimeSession: 1, setRuntimeMediaSources: 1 },
    "only inside the Stop onSuccess",
  );
  assert.ok(
    commands.indexOf("fenceFor(") > commands.indexOf("setRuntimeSession("),
    "the Stop onSuccess is passed to runAction with the fence token",
  );
  const rc = read("src/components/RescueControls.tsx");
  assert.deepEqual(count(region(rc, "const refresh = useCallback", "useEffect(refresh")), {
    setExecution: 2,
    setLoadFailed: 2,
    adoptBinding: 1,
    setBinding: 1,
    forgetBinding: 1,
  });
  assert.deepEqual(count(region(rc, "const adoptBinding", "// Flag on: responses")), {
    setBinding: 1,
    saveBinding: 1,
  });
  const run = region(rc, "const run = (", "const enabled =");
  assert.deepEqual(count(run), { setLast: 1 });
  assert.ok(
    run.indexOf("if (!current()) return;") < run.indexOf("setLast("),
    "setLast only for the current context",
  );
  // the handler itself: every toast/activity/busy write sits behind the token checks
  const handler = read("src/features/studio-actions/runAction.ts");
  assert.deepEqual(count(handler), { setToast: 2, setBusyAction: 4, addActivity: 3 });
});

test("an action that only starts after the operator moved on does not take over the current busy ownership", async () => {
  const busy: Array<string | null> = [];
  const act = createRunAction({
    setBusyAction: (k) => busy.push(k),
    setToast: (m) => toasts.push(m),
    addActivity: () => {},
    setConnection: () => {},
    getContext: () => currentScope,
    getGeneration: () => currentGeneration,
  });
  currentScope = `${TENANT}|${OTHER_STREAM}`;
  const rel = deferred();
  const mine = act("B-action", "Việc của B", () => rel.gate, undefined, { fence: true });
  await tick();
  // a late-starting action issued for A (scope captured earlier) runs while B owns the screen
  const late = await act("A-late", "Việc của A", async () => 1, undefined, {
    fence: true,
    scope: `${TENANT}|${STREAM}`,
  });
  assert.equal(late, 1);
  assert.deepEqual(toasts, ["Việc của B…"], "no startup or completion write for A in B");
  assert.deepEqual(busy, ["B-action"], "A neither set nor cleared busy");
  rel.release();
  await mine;
  assert.deepEqual(busy, ["B-action", null], "B still owns its busy clear");
});

// ---- round 9: ONE rule, the generation the merchant SAW at the click ------------------------------------
const noPostAndStale = () => {
  assert.deepEqual(posts, [], "no POST");
  assert.match(lastToast(), /thất bại: stale_generation/);
  assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
};

test("Studio Stop/Emergency: clicked at gen 3, discovery pauses, gen 4 becomes current -> NO POST", async () => {
  for (const action of ["stop", "emergency-stop"]) {
    toasts = [];
    activities = [];
    posts = [];
    shownExecutions.reset();
    observe(CAPS_WITH, "3");
    currentGeneration = "3";
    const discovery = deferred();
    (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
      await discovery.gate;
      return {
        state: { tenant_id: TENANT, business_session_id: STREAM, generation: "4", sequence: 1 },
        capabilities: CAPS_WITH,
      };
    };
    respond("applied");
    const done = projectsActions(true).transitionStream(action, "r");
    await tick();
    currentGeneration = "4";
    discovery.release();
    await done;
    noPostAndStale();
  }
});

test("Studio Stop with NO confirmed generation at the click: nothing is sent (Chưa xác nhận phiên, thử lại); the next deliberate click works", async () => {
  shownExecutions.reset();
  (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => ({
    state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
    capabilities: CAPS_WITH,
  });
  respond("applied");
  await projectsActions(true).transitionStream("stop", "r");
  assert.deepEqual(posts, []);
  assert.match(lastToast(), /Chưa xác nhận phiên, thử lại/);
  toasts = [];
  await projectsActions(true).transitionStream("stop", "r"); // discovery has now confirmed gen 3
  assert.equal(posts.length, 1);
  assert.match(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
});

test("Runtime Stop/Interrupt during a read OUTAGE: the target is the last confirmed generation, never the live value", async () => {
  for (const kind of ["stop", "interrupt"] as const) {
    toasts = [];
    activities = [];
    posts = [];
    shownExecutions.reset();
    observe(CAPS_WITH, "3");
    assert.equal(shownExecutions.generationOf(STREAM), "3");
    const discovery = deferred();
    (api as unknown as Record<string, unknown>).getAIRuntimeSession = async () => {
      await discovery.gate;
      return { id: "rt-1", metadata: { execution_contract: "p0.execution.v1" } };
    };
    currentGeneration = "3";
    respond("applied");
    const actions = runtimeActions(true);
    const done = kind === "stop" ? actions.stopAIRuntime() : actions.interruptAIRuntime();
    await tick();
    // outage: the entry is deleted, then discovery confirms generation 4
    shownExecutions.forget(STREAM);
    assert.equal(
      shownExecutions.generationOf(STREAM),
      "3",
      "the last confirmed generation survives the outage",
    );
    observe(CAPS_WITH, "4");
    currentGeneration = "4";
    discovery.release();
    await done;
    assert.deepEqual(posts, [], `${kind}: nothing sent to generation 4`);
    assert.doesNotMatch(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/, kind);
  }
});

test("the shared watermark advances on ANY authoritative identity (409 current_generation), so a later gen-3 read is rejected", () => {
  shownExecutions.reset();
  observe(CAPS_WITH, "3");
  shownExecutions.advanceGeneration(STREAM, "4");
  assert.equal(shownExecutions.generationOf(STREAM), "4");
  assert.equal(generationIsOlder("3", shownExecutions.generationOf(STREAM)), true);
  shownExecutions.advanceGeneration(STREAM, "3"); // never goes back
  assert.equal(shownExecutions.generationOf(STREAM), "4");
});

test("inspection: no command path reads a generation to SEND after an await; every send is pinned to a click-time capture", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  const region = (src: string, a: string, b: string) => sliceOf(src, a, b);
  const fourthArgs = (txt: string) => {
    const out: string[] = [];
    let i = txt.indexOf("sendExecutionCommand(");
    while (i >= 0) {
      let depth = 0;
      let arg = "";
      const args: string[] = [];
      for (let j = txt.indexOf("(", i); j < txt.length; j++) {
        const c = txt[j];
        if (c === "(" || c === "{" || c === "[") {
          if (depth++ === 0) continue;
        } else if (c === ")" || c === "}" || c === "]") {
          if (--depth === 0) {
            args.push(arg.trim());
            break;
          }
        } else if (c === "," && depth === 1) {
          args.push(arg.trim());
          arg = "";
          continue;
        }
        arg += c;
      }
      out.push(args[3].replace(/\s+/g, "").replace(/,\)$/, ")"));
      i = txt.indexOf("sendExecutionCommand(", i + 1);
    }
    return out;
  };
  const LIVE_READS =
    /shown\?\.generation|shownGeneration\(|generationOf\(|\.get\(selectedStream\.id\)/;
  const projects = read("src/features/studio-actions/projects.ts");
  const transition = region(
    projects,
    "async function transitionStream",
    "async function createStream",
  );
  assert.deepEqual(fourthArgs(transition), [
    "resolveCommandTarget(outcomesFlag,shownExecutions,selectedStream.id,issuedGeneration)",
  ]);
  assert.doesNotMatch(transition, /shown\?\.generation|shownGeneration\(|generationOf\(/); // capabilities may still come from the store
  const code = transition.replace(/\/\/.*$/gm, "");
  assert.match(
    code.slice(0, code.indexOf("await")),
    /captureTargetGeneration\(/,
    "captured before the first await",
  );
  const runtime = read("src/features/studio-actions/runtime.ts");
  const commands = region(
    runtime,
    "async function stopAIRuntime",
    "async function sayWithAIRuntime",
  );
  assert.deepEqual(fourthArgs(commands), [
    "resolveTarget(target)",
    "resolveTarget(target)",
    "expectedGeneration",
  ]);
  assert.doesNotMatch(commands, LIVE_READS);
  for (const fn of ["async function stopAIRuntime", "async function interruptAIRuntime"]) {
    const body = commands.slice(commands.indexOf(fn)).replace(/\/\/.*$/gm, "");
    assert.ok(
      body.indexOf("issueTarget()") > 0 && body.indexOf("issueTarget()") < body.indexOf("await"),
      fn,
    );
  }
  // no fallback to a live value in the resolver helpers
  assert.doesNotMatch(
    sliceOf(runtime, "const issueTarget", "async function stopAIRuntime"),
    /\?\?|\|\| live/,
  );
  const outcome = read("src/features/studio-actions/executionOutcome.ts");
  const resolver = sliceOf(
    outcome,
    "export function resolveTargetGeneration",
    "export function outcomesLiveFor",
  );
  assert.match(resolver, /NO_CONFIRMED_SESSION/);
  assert.doesNotMatch(resolver, /\?\?|\|\| live/);
});

// ---- round 10 ---------------------------------------------------------------------------------------------
test("legacy Stop/Emergency fallback is guarded by the captured generation (no unpinned POST after the session moved)", async () => {
  for (const action of ["stop", "emergency-stop"]) {
    for (const path of ["no-capability", "runtime-gone"] as const) {
      toasts = [];
      activities = [];
      posts = [];
      let legacyPosts = 0;
      (api as unknown as Record<string, unknown>).transitionStream = async () => {
        legacyPosts++;
        return { id: STREAM, status: "stopped" };
      };
      shownExecutions.reset();
      observe(CAPS_WITH, "3");
      currentGeneration = "3";
      const gate = deferred();
      if (path === "no-capability") {
        // discovery lacks the command capability (so the business route would be used) and ALSO
        // reports generation 4 by the time it answers
        (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => {
          await gate.gate;
          return {
            state: { tenant_id: TENANT, business_session_id: STREAM, generation: "4", sequence: 1 },
            capabilities: CAPS_WITHOUT_COMMANDS,
          };
        };
      } else {
        (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
          _t: string,
          _s: string,
          _c: ExecutionCommand,
          id: string,
        ) => {
          posts.push(id);
          await gate.gate;
          throw new ApiError("gone", "HTTP_ERROR", 404); // Runtime gone: business fallback
        };
      }
      const done = projectsActions(true).transitionStream(action, "r");
      await tick();
      observe(CAPS_WITH, "4"); // generation 4 becomes current while the click is in flight
      currentGeneration = "4";
      gate.release();
      await done;
      assert.equal(legacyPosts, 0, `${action}/${path}: no business POST to a moved session`);
      assert.match(lastToast(), /thất bại: stale_generation/, `${action}/${path}`);
    }
  }
});

test("control: with an UNCHANGED generation the legacy fallback still runs", async () => {
  let legacyPosts = 0;
  (api as unknown as Record<string, unknown>).transitionStream = async () => {
    legacyPosts++;
    return { id: STREAM, status: "stopped" };
  };
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async () => {
    throw new ApiError("gone", "HTTP_ERROR", 404);
  };
  await projectsActions(true).transitionStream("stop", "r");
  assert.equal(legacyPosts, 1);
  assert.match(toasts.join("|"), /Runtime không phản hồi/);
});

test("FLAG OFF restores the pre-021 behavior exactly: no confirmed generation at the click + successful discovery => Stop is sent", async () => {
  shownExecutions.reset(); // nothing confirmed at the click
  (api as unknown as Record<string, unknown>).getAIRuntimeExecution = async () => ({
    state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
    capabilities: CAPS_WITH,
  });
  let sentGeneration = "";
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
    tenantID: string,
    streamID: string,
    command: ExecutionCommand,
    id: string,
    _r: string,
    generation: string,
  ) => {
    sentGeneration = generation;
    posts.push(id);
    return {
      replayed: false,
      outcome: {
        tenant_id: tenantID,
        business_session_id: streamID,
        runtime_session_id: "rt-1",
        generation,
        command_id: id,
        command,
        actor_id: "a",
        requested_at: "x",
        status: "applied",
        result_at: "y",
      },
    } as ExecutionCommandResponse;
  };
  await projectsActions(false).transitionStream("stop", "r");
  assert.equal(posts.length, 1, "Stop POST sent as before");
  assert.equal(sentGeneration, "3", "pinned to what the successful discovery returned");
  assert.match(lastToast(), /Đã gửi yêu cầu dừng|Đã xử lý/);
  // same for runtime Stop / Interrupt with the flag off: the discovery result is used
  for (const run of [
    () => runtimeActions(false).stopAIRuntime(),
    () => runtimeActions(false).interruptAIRuntime(),
  ]) {
    posts = [];
    shownExecutions.reset();
    shownExecutions.remember(STREAM, { generation: "3", capabilities: CAPS_WITH });
    (api as unknown as Record<string, unknown>).getAIRuntimeSession = async () => {
      shownExecutions.remember(STREAM, { generation: "5", capabilities: CAPS_WITH }); // discovery moves it
      return { id: "rt-1", metadata: { execution_contract: "p0.execution.v1" } };
    };
    await run();
    assert.equal(sentGeneration, "5", "flag off: the pre-021 live read after discovery, unchanged");
    assert.equal(posts.length, 1);
  }
});

test("restoring a persisted binding advances the shared watermark (inspection)", () => {
  const rc = readFileSync("src/components/RescueControls.tsx", "utf8");
  const effect = sliceOf(rc, "const b = loadBinding(", "const adoptBinding");
  assert.match(effect, /advanceGeneration\(/);
  assert.ok(effect.indexOf("advanceGeneration(") > effect.indexOf("usable"));
});

test("every inspection extraction is guarded against a vacuous slice", () => {
  assert.throws(() => sliceOf("abc def", "def", "abc"), /precedes/);
  assert.throws(() => sliceOf("abc def", "zzz", "abc"), /not found/);
  assert.throws(() => sliceOf("abc def", "abc", "def"), /empty/);
});
