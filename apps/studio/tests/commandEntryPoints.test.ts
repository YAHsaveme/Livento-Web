import assert from "node:assert/strict";
import { test as nodeTest } from "node:test";
import { api, ApiError } from "../src/api";
import { createRunAction } from "../src/features/studio-actions/runAction";
import { outcomesLiveFor, shownExecutions } from "../src/features/studio-actions/executionOutcome";
import { createProjectsActions } from "../src/features/studio-actions/projects";
import { createRuntimeActions } from "../src/features/studio-actions/runtime";
import { isUnresolved } from "../src/features/merchant-outcomes/commandView";
import { listPending } from "../src/features/merchant-outcomes/pendingCommands";
import type { ExecutionCommand, ExecutionCommandResponse } from "../src/types";

// P0-FB-021: the REAL shared action handler (the one App uses), the REAL runtime/projects action
// factories and the REAL command sender, with API doubles only. Every execution-command entry
// point must (a) report accepted / unknown results as unconfirmed, never as "hoàn tất" or a
// failure, and (b) register the click's opaque id so a reload can find it.
// Set up inside each test: the other suites in this bundle register their own global hooks
// (window/token) that run after any hook registered here.
const test = (name: string, fn: () => void | Promise<void>) =>
  nodeTest(name, async () => {
    setup();
    try {
      await fn();
    } finally {
      teardown();
    }
  });

const TENANT = "11111111-1111-4111-8111-111111111111";
const STREAM = "22222222-2222-4222-8222-222222222222";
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
  });

function outcome(
  status: "accepted" | "applied",
  command: ExecutionCommand,
): ExecutionCommandResponse {
  return {
    replayed: false,
    outcome: {
      tenant_id: TENANT,
      business_session_id: STREAM,
      runtime_session_id: "rt-1",
      generation: "3",
      command_id: "x",
      command,
      actor_id: "a",
      requested_at: "2026-10-05T10:00:00Z",
      status,
      result_at: "2026-10-05T10:00:01Z",
      effect: status === "applied" ? "closing_started" : undefined,
    },
  };
}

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
  shownExecutions.remember(STREAM, {
    generation: "3",
    capabilities: {
      version: "p0.execution.v1",
      available: [
        "command.end",
        "command.interrupt",
        "command.emergency_end",
        "merchant.outcomes.v1",
      ],
    },
  });
  const a = api as unknown as Record<string, unknown>;
  a.getAIRuntimeSession = async () => ({
    id: "rt-1",
    metadata: { execution_contract: "p0.execution.v1" },
  });
  a.getStreamReadiness = async () => ({ preparation_mode: "merchant_preparation_required" });
  a.getAIRuntimeExecution = async () => ({
    state: { tenant_id: TENANT, business_session_id: STREAM, generation: "3", sequence: 1 },
    capabilities: (shownExecutions.get(STREAM) as { capabilities: unknown }).capabilities,
  });
  a.listStreams = async () => [];
  a.stopAIRuntime = async () => ({ id: "rt-1" });
}
function teardown() {
  for (const k of patched) (api as never)[k] = saved[k] as never;
  shownExecutions.forget(STREAM);
  globalThis.window = originalWindow;
}

const stream = { id: STREAM, status: "live", platform: "facebook", title: "t" } as never;
function runtimeActions(outcomesFlag: boolean) {
  return createRuntimeActions({
    outcomesFlag,
    upsertStream: () => {},
    refreshProfessionalStudio: async () => {},
    runAction: runAction(),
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
function projectsActions(outcomesFlag: boolean) {
  const ctx = {
    outcomesFlag,
    runAction: runAction(),
    activeTenantID: TENANT,
    selectedStream: stream,
    upsertStream: () => {},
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

function answer(status: "accepted" | "applied") {
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
    _t: string,
    _s: string,
    command: ExecutionCommand,
    id: string,
  ) => {
    posts.push(id);
    const r = outcome(status, command);
    r.outcome.command_id = id;
    return r;
  };
}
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

test("Stop (runtime): an accepted End is 'chờ xác nhận', not 'hoàn tất' nor green, and its id is remembered", async () => {
  answer("accepted");
  await runtimeActions(true).stopAIRuntime();
  assert.match(lastToast(), /chờ xác nhận/);
  assert.doesNotMatch(lastToast(), /hoàn tất/);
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
  assert.doesNotMatch(activities.map((a) => a.tone).join(), /good/);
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
    assert.doesNotMatch(lastToast(), /hoàn tất/, action);
    assert.equal(
      activities.some((a) => a.tone === "good"),
      false,
      action,
    );
    assert.equal(pending().length, 1, action);
    assert.equal(pending()[0].command, action === "stop" ? "end" : "emergency_end");
  }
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

test("applied is still success; an applied command also leaves its id (bounded pointer)", async () => {
  answer("applied");
  await runtimeActions(true).stopAIRuntime();
  assert.match(lastToast(), /hoàn tất/);
  assert.equal(activities[0].tone, "good");
  assert.equal(pending().length, 1);
});

test("slice off (flag and capability not both on): old behavior and nothing stored", async () => {
  answer("accepted");
  await runtimeActions(false).stopAIRuntime();
  assert.match(lastToast(), /hoàn tất/, "pre-021: accepted resolved as before");
  assert.equal(pending().length, 0);
  toasts = [];
  lose();
  await runtimeActions(false).stopAIRuntime();
  assert.match(lastToast(), /thất bại/);
  assert.equal(pending().length, 0);
});

test("a command that is not recorded stays recoverable until applied/rejected", () => {
  for (const state of ["pending", "accepted", "unknown", "unavailable", "not_recorded"] as const)
    assert.equal(isUnresolved(state), true, state);
  for (const state of ["applied", "rejected", "sending"] as const)
    assert.equal(isUnresolved(state), false, state);
});

test("divergent execution reads: the slice follows the shared store, so an accepted End is never 'hoàn tất'", async () => {
  // App's own read FAILED (it forgets the entry) while RescueControls' read succeeded (it
  // remembers the capabilities it uses): both write the ONE shared store the sender reads.
  shownExecutions.forget(STREAM);
  assert.equal(outcomesLiveFor(true, shownExecutions, STREAM), false);
  shownExecutions.remember(STREAM, {
    generation: "3",
    capabilities: {
      version: "p0.execution.v1",
      available: ["command.end", "merchant.outcomes.v1"],
    },
  });
  assert.equal(outcomesLiveFor(true, shownExecutions, STREAM), true);
  answer("accepted");
  // the rescue path (runRescueCommand) with the flag on
  const actions = runtimeActions(true);
  await actions.runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /chờ xác nhận/);
  assert.doesNotMatch(lastToast(), /hoàn tất/);
  assert.equal(
    activities.some((a) => a.tone === "good"),
    false,
  );
  assert.equal(pending().length, 1);
});

test("reverse completion order: App's read fails AFTER RescueControls succeeded, accepted is still unconfirmed", async () => {
  shownExecutions.remember(STREAM, {
    generation: "3",
    capabilities: {
      version: "p0.execution.v1",
      available: ["command.end", "merchant.outcomes.v1"],
    },
  });
  shownExecutions.forget(STREAM); // App's own execution request then fails and deletes the entry
  answer("accepted");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /chờ xác nhận/);
  assert.doesNotMatch(lastToast(), /hoàn tất/);
  assert.equal(
    activities.some((a) => a.tone === "good"),
    false,
  );
  assert.equal(pending().length, 1);
});

test("no capability information at all: an accepted End is never 'hoàn tất' (flag on)", async () => {
  shownExecutions.forget(STREAM);
  answer("accepted");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /chờ xác nhận/);
  assert.doesNotMatch(lastToast(), /hoàn tất/);
  assert.equal(
    activities.some((a) => a.tone === "good"),
    false,
  );
  toasts = [];
  activities = [];
  lose(); // transport-unknown with no capability information either
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /Chưa xác nhận kết quả/);
  assert.doesNotMatch(lastToast(), /thất bại|hoàn tất/);
  assert.equal(
    activities.some((a) => a.tone === "good" || a.tone === "danger"),
    false,
  );
});

test("only a response status=applied is completion", async () => {
  shownExecutions.forget(STREAM);
  answer("applied");
  await runtimeActions(true).runRescueCommand(
    "end",
    "3",
    () => {},
    () => {},
  );
  assert.match(lastToast(), /hoàn tất/);
  assert.equal(activities[0].tone, "good");
});

test("a late completion issued in another context writes nothing into the current one", async () => {
  let current = "tenant|A";
  const busy: Array<string | null> = [];
  const run = createRunAction({
    setBusyAction: (k) => busy.push(k),
    setToast: (m) => toasts.push(m),
    addActivity: (_t, detail, _s, tone) => activities.push({ detail, tone }),
    setConnection: () => {},
    getContext: () => current,
  });
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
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
  current = "tenant|B"; // operator switched session while A is in flight
  release();
  await done;
  assert.deepEqual(toasts, ["Kết thúc A..."], "no success toast for A in B");
  assert.deepEqual(activities, []);
  assert.equal(succeeded, 0, "A's onSuccess state is not applied in B");
  // the same for a failure and for an unconfirmed result
  toasts = [];
  const f = run(
    "x",
    "L",
    async () => {
      current = "tenant|C";
      throw new Error("boom");
    },
    undefined,
    { fence: true },
  );
  await f;
  assert.deepEqual(toasts, ["L..."]);
  // busy: a late completion does not clear the busy state of a newer action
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

test("real runtime Stop: End applied in A after switching to B shows nothing in B (fenced)", async () => {
  let current = `${TENANT}|${STREAM}`;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  (api as unknown as Record<string, unknown>).requestAIRuntimeCommand = async (
    _t: string,
    _s: string,
    command: ExecutionCommand,
    id: string,
  ) => {
    await gate;
    const r = outcome("applied", command);
    r.outcome.command_id = id;
    return r;
  };
  const actions = createRuntimeActions({
    outcomesFlag: true,
    upsertStream: () => {},
    refreshProfessionalStudio: async () => {},
    runAction: createRunAction({
      setBusyAction: () => {},
      setToast: (m) => toasts.push(m),
      addActivity: (_t, detail, _s, tone) => activities.push({ detail, tone }),
      setConnection: () => {},
      getContext: () => current,
    }),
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
  const p = actions.stopAIRuntime();
  await new Promise((r) => setTimeout(r, 20));
  current = `${TENANT}|other-session`;
  release();
  await p;
  assert.equal(
    toasts.some((t) => /hoàn tất/.test(t)),
    false,
  );
  assert.equal(activities.length, 0);
});

test("the shared execution store notifies App-level subscribers on every change", () => {
  let n = 0;
  const off = shownExecutions.subscribe(() => n++);
  const v = shownExecutions.version();
  shownExecutions.forget(STREAM);
  shownExecutions.remember(STREAM, {
    generation: "4",
    capabilities: { version: "p0.execution.v1", available: [] },
  });
  assert.equal(n, 2);
  assert.equal(shownExecutions.version(), v + 2);
  off();
  shownExecutions.forget(STREAM);
  assert.equal(n, 2);
});
