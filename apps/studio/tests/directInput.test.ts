import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { ApiError, LiventoApi, api } from "../src/api";
import {
  isSessionMutation,
  operationLabel,
  withoutSessionMutations,
  type Catalog,
  type Operation,
} from "../src/features/runtime-operations/contracts";
import { DIRECT_INPUT_DISABLED_NOTICE } from "../src/features/studio-actions/directInput";
import { createModerationActions } from "../src/features/studio-actions/moderation";
import {
  approvalOutcome,
  fetchApprovalEvents,
  itemsNeedingOutcome,
} from "../src/features/studio-actions/moderationOutcome";
import { createRuntimeActions } from "../src/features/studio-actions/runtime";
import { createVoicesActions } from "../src/features/studio-actions/voices";
import { aiConfigs, aiHosts, moderationItems, streams } from "../src/mockData";
import type { ModerationQueueEvent, ModerationQueueItem } from "../src/types";

const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const token = `header.${Buffer.from(JSON.stringify({ sub: "user-test", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.signature`;
let client: LiventoApi;
beforeEach(() => {
  const storage = { getItem: () => null, removeItem: () => {}, setItem: () => {} };
  globalThis.window = {
    atob: globalThis.atob,
    localStorage: storage,
    sessionStorage: storage,
    location: { origin: "http://web.test", pathname: "/studio", search: "", assign: () => {} },
  } as unknown as Window & typeof globalThis;
  client = new LiventoApi("http://livento.test/api/v1");
  client.setTokens({ access_token: token, refresh_token: "x", expires_in: 3600 });
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = originalWindow;
});

function rejection(status: number, code: string, message = "English server text") {
  globalThis.fetch = async () =>
    Response.json({ success: false, error: { code, message } }, { status });
}

// --- typed rejection mapping ---------------------------------------------

test("DIRECT_INPUT_DISABLED (409) maps to Vietnamese and keeps code and status", async () => {
  rejection(409, "DIRECT_INPUT_DISABLED");
  await assert.rejects(client.sayWithAIRuntime("t", "s", "xin chao"), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, "DIRECT_INPUT_DISABLED");
    assert.equal(error.status, 409);
    assert.match(error.message, /Phiên AI P0 không nhận nội dung nhập trực tiếp/);
    assert.doesNotMatch(error.message, /English server text/);
    return true;
  });
});

test("approval error codes map to Vietnamese; unknown codes keep the server text", async () => {
  rejection(400, "CHAT_APPROVAL_REQUIRES_DECISION");
  await assert.rejects(client.decideModeration("t", "i", "approve", "ok"), /thao tác Duyệt/);
  rejection(503, "CHAT_APPROVAL_UNAVAILABLE");
  await assert.rejects(
    client.decideModeration("t", "i", "approve", "ok"),
    /kho lưu trữ chưa sẵn sàng/,
  );
  rejection(409, "SOMETHING_ELSE", "Server says no");
  await assert.rejects(client.decideModeration("t", "i", "approve", "ok"), /Server says no/);
});

// --- request shapes ---------------------------------------------------------

test("say keeps its legacy request shape; decision and events keep tenant routing", async () => {
  const seen: Array<{ url: string; method: string; body: unknown }> = [];
  globalThis.fetch = async (url, options) => {
    seen.push({
      url: String(url),
      method: String(options?.method),
      body: options?.body ? JSON.parse(String(options.body)) : undefined,
    });
    return Response.json({ success: true, data: { ok: true, events: [{ id: "e1" }] } });
  };
  await client.sayWithAIRuntime("tenant-a", "stream-1", "câu thoại");
  await client.decideModeration("tenant-a", "item-1", "approve", "ok");
  const events = await client.listModerationQueueEvents("tenant-a", "item-1");
  const base = "http://livento.test/api/v1/workspaces/tenant-a";
  assert.equal(seen[0].url, `${base}/ai-runtime/sessions/stream-1/say`);
  assert.deepEqual(seen[0].body, { text: "câu thoại", generate: false });
  assert.equal(seen[1].url, `${base}/moderation/queue/item-1/decision`);
  assert.equal(seen[1].method, "POST");
  assert.equal((seen[1].body as { action: string }).action, "approve");
  assert.equal(seen[2].method, "GET");
  assert.ok(seen[2].url.startsWith(`${base}/moderation/queue/item-1/events`));
  assert.deepEqual(
    events.map((event) => event.id),
    ["e1"],
  );
});

// --- no direct events/chat/ingest from the Web --------------------------------

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory()
      ? sourceFiles(path)
      : /\.(ts|tsx)$/.test(name)
        ? [path]
        : [];
  });
}

test("the Web has no client for the events, chat or ingest routes", () => {
  const clientAsAny = client as unknown as Record<string, unknown>;
  for (const name of ["sendAIRuntimeEvents", "sendAIRuntimeChat", "ingestAIRuntimeComments"])
    assert.equal(clientAsAny[name], undefined, name);
  const offenders = sourceFiles("src").filter((file) =>
    /ai-runtime\/sessions\/[^`"']*\/(events|chat|ingest)\b/.test(readFileSync(file, "utf8")),
  );
  assert.deepEqual(offenders, []);
});

// --- say composer / P0 selection ----------------------------------------------

function runtimeCtx(
  selectedStream = { ...streams[0], platform: "facebook" as const, status: "live" as const },
) {
  const failures: string[] = [];
  const ctx = {
    async runAction(_k: string, _l: string, action: () => Promise<unknown>) {
      try {
        return await action();
      } catch (error) {
        failures.push((error as Error).message);
        return undefined;
      }
    },
    activeTenantID: "tenant-test",
    selectedStream,
    activeHost: aiHosts[0],
    activeConfig: aiConfigs[0],
    configs: aiConfigs,
    streams,
    guidedCreateAttemptRef: { current: null },
    runtimeSession: null,
    liveAvatarSession: null,
    selectedVoiceProfileID: "",
    selectedAvatarID: "",
    liveAvatarHealth: null,
    upsertStream() {},
    setStreamEvents() {},
    setStreams() {},
    setToast() {},
    setSelectedStreamID() {},
    setRuntimeSession() {},
    setRuntimeCatalog() {},
    setRuntimeMediaSources() {},
    setLiveAvatarSession() {},
    setLiveAvatarMediaToken() {},
    setLiveKitEgress() {},
    setMerchantPreparation() {},
    setMerchantPreparationBinding() {},
    refreshProfessionalStudio: async () => {},
  } as unknown as Parameters<typeof createRuntimeActions>[0];
  return { ctx, failures };
}

test("say on a P0 session (runtime marker) sends nothing and shows the Vietnamese notice", async (t) => {
  const { ctx, failures } = runtimeCtx();
  t.mock.method(
    api,
    "getAIRuntimeSession",
    async () => ({ metadata: { execution_contract: "p0.execution.v1" } }) as any,
  );
  t.mock.method(api, "getStreamReadiness", async () => ({ preparation_mode: "legacy" }) as any);
  const say = t.mock.method(api, "sayWithAIRuntime", async () => ({ ok: true }));
  await createRuntimeActions(ctx).sayWithAIRuntime("xin chào các bạn");
  assert.equal(say.mock.callCount(), 0);
  assert.deepEqual(failures, [DIRECT_INPUT_DISABLED_NOTICE]);
});

test("say on a P0 session (readiness preparation_mode) sends nothing", async (t) => {
  const { ctx, failures } = runtimeCtx();
  t.mock.method(api, "getAIRuntimeSession", async () => ({ metadata: {} }) as any);
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ preparation_mode: "guided_facebook" }) as any,
  );
  const say = t.mock.method(api, "sayWithAIRuntime", async () => ({ ok: true }));
  await createRuntimeActions(ctx).sayWithAIRuntime("xin chào");
  assert.equal(say.mock.callCount(), 0);
  assert.equal(failures.length, 1);
});

test("say on a legacy session still calls the API; forged stream metadata never selects P0", async (t) => {
  const { ctx, failures } = runtimeCtx({
    ...streams[0],
    platform: "facebook",
    status: "live",
    metadata: { p0_execution_contract: "p0.execution.v1" },
  });
  t.mock.method(api, "getAIRuntimeSession", async () => ({ metadata: {} }) as any);
  t.mock.method(api, "getStreamReadiness", async () => ({ preparation_mode: "legacy" }) as any);
  const say = t.mock.method(api, "sayWithAIRuntime", async () => ({ ok: true }));
  await createRuntimeActions(ctx).sayWithAIRuntime("xin chào");
  assert.equal(say.mock.callCount(), 1);
  assert.deepEqual(say.mock.calls[0].arguments, ["tenant-test", ctx.selectedStream.id, "xin chào"]);
  assert.deepEqual(failures, []);
});

test("say on a non-Facebook stream makes no readiness request and calls say", async (t) => {
  const { ctx } = runtimeCtx({ ...streams[0], platform: "tiktok", status: "live" });
  t.mock.method(api, "getAIRuntimeSession", async () => ({ metadata: {} }) as any);
  const readiness = t.mock.method(api, "getStreamReadiness", async () => ({}) as any);
  const say = t.mock.method(api, "sayWithAIRuntime", async () => ({ ok: true }));
  await createRuntimeActions(ctx).sayWithAIRuntime("xin chào");
  assert.equal(readiness.mock.callCount(), 0);
  assert.equal(say.mock.callCount(), 1);
});

test("live-avatar speak and chat are not sent on a P0 stream, and are sent on legacy", async (t) => {
  const failures: string[] = [];
  const runAction = async (_k: string, _l: string, action: () => Promise<unknown>) => {
    try {
      return await action();
    } catch (error) {
      failures.push((error as Error).message);
      return undefined;
    }
  };
  const speak = t.mock.method(api, "speakWithLiveAvatar", async () => ({}) as any);
  const chat = t.mock.method(api, "chatWithLiveAvatar", async () => ({}) as any);
  const base = {
    setSelectedVoiceProfileID() {},
    activeTenantID: "t",
    selectedStream: streams[0],
    setVoiceProfilesState() {},
    runAction,
    setVoiceProfiles() {},
    selectedVoiceProfileID: "",
  } as unknown as Parameters<typeof createVoicesActions>[0];
  const p0 = createVoicesActions({ ...base, directInputDisabled: () => true });
  await p0.speakWithLiveAvatar("a");
  await p0.chatWithLiveAvatar("b");
  assert.equal(speak.mock.callCount() + chat.mock.callCount(), 0);
  assert.deepEqual(failures, [DIRECT_INPUT_DISABLED_NOTICE, DIRECT_INPUT_DISABLED_NOTICE]);
  const legacy = createVoicesActions({ ...base, directInputDisabled: () => false });
  await legacy.speakWithLiveAvatar("a");
  await legacy.chatWithLiveAvatar("b");
  assert.equal(speak.mock.callCount(), 1);
  assert.equal(chat.mock.callCount(), 1);
});

// --- manual moderation: truthful outcome ------------------------------------------

const chatItem = (over: Partial<ModerationQueueItem> = {}): ModerationQueueItem => ({
  ...moderationItems[0],
  id: "item-1",
  source_type: "chat_message",
  status: "approved",
  ...over,
});
const event = (over: Partial<ModerationQueueEvent>): ModerationQueueEvent => ({
  id: "ev",
  item_id: "item-1",
  event_type: "decision",
  ...over,
});

test("an approved chat item without a non-delivery event never claims delivery or an answer", () => {
  for (const events of [undefined, null, [], [event({ event_type: "decision" })]]) {
    const outcome = approvalOutcome(chatItem(), events);
    assert.equal(outcome.kind, "awaiting_delivery");
    assert.match(outcome.kind === "none" ? "" : outcome.label, /chưa xác nhận đã chuyển/);
    assert.match(
      outcome.kind === "none" ? "" : outcome.detail,
      /không có nghĩa là người dẫn AI đã nhận hay đã trả lời/,
    );
  }
});

test("approved_not_delivered shows a distinct Vietnamese reason for every API reason", () => {
  const reasons = [
    "hard_expired",
    "session_not_live",
    "binding_inactive",
    "missing_original_time",
    "no_canonical_message",
  ];
  const details = new Set<string>();
  for (const reason of reasons) {
    const outcome = approvalOutcome(chatItem(), [
      event({ event_type: "approved_not_delivered", metadata: { reason, delivered: false } }),
    ]);
    assert.equal(outcome.kind, "not_delivered");
    if (outcome.kind !== "not_delivered") return;
    assert.equal(outcome.reason, reason);
    assert.match(outcome.label, /không chuyển cho người dẫn AI/);
    assert.doesNotMatch(outcome.detail, new RegExp(reason));
    details.add(outcome.detail);
  }
  assert.equal(details.size, reasons.length);
  const top = approvalOutcome(chatItem(), [
    event({ event_type: "approved_not_delivered", reason: "hard_expired" }),
  ]);
  assert.equal(top.kind === "not_delivered" && top.reason, "hard_expired");
  const unknown = approvalOutcome(chatItem(), [
    event({ event_type: "approved_not_delivered", metadata: { reason: "new_reason" } }),
  ]);
  assert.equal(unknown.kind, "not_delivered");
});

test("only approved chat messages get an outcome; other items and statuses are untouched", () => {
  assert.equal(approvalOutcome(chatItem({ status: "pending" }), []).kind, "none");
  assert.equal(approvalOutcome(chatItem({ status: "blocked" }), []).kind, "none");
  assert.equal(approvalOutcome(chatItem({ source_type: "ai_output" }), []).kind, "none");
});

test("outcomes are re-read for approved chat items until a non-delivery is known, capped", async () => {
  const known = {
    b: [event({ event_type: "approved_not_delivered", metadata: { reason: "hard_expired" } })],
  };
  const items = [
    chatItem({ id: "a" }),
    chatItem({ id: "b" }),
    chatItem({ id: "c", status: "pending" }),
  ];
  assert.deepEqual(
    itemsNeedingOutcome(items, known).map((item) => item.id),
    ["a"],
  );
  const many = Array.from({ length: 30 }, (_, index) => chatItem({ id: `m${index}` }));
  assert.equal(itemsNeedingOutcome(many, {}).length, 20);
  const loaded = await fetchApprovalEvents(
    async (id) => {
      if (id === "bad") throw new Error("x");
      return [event({ item_id: id })];
    },
    [chatItem({ id: "ok" }), chatItem({ id: "bad" })],
  );
  assert.deepEqual(Object.keys(loaded), ["ok"]);
});

test("Duyệt sends only the decision call (never a PATCH of status) and keeps the returned item", async (t) => {
  const decide = t.mock.method(api, "decideModeration", async (_t: string, id: string) =>
    chatItem({ id }),
  );
  const fetchCalls = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("no direct HTTP expected");
  });
  let next: ModerationQueueItem[] = [];
  const actions = createModerationActions({
    moderationText: "",
    setToast() {},
    async runAction(_k, _l, action, onSuccess) {
      const result = await action();
      onSuccess?.(result);
      return result;
    },
    activeTenantID: "tenant-test",
    setModerationResult() {},
    selectedStream: streams[0],
    setModerationItems: ((update: (current: ModerationQueueItem[]) => ModerationQueueItem[]) => {
      next = update([chatItem({ id: "item-1", status: "pending" })]);
    }) as any,
  });
  await actions.approveModeration(chatItem({ id: "item-1", status: "pending" }));
  assert.equal(decide.mock.callCount(), 1);
  assert.equal(decide.mock.calls[0].arguments[1], "item-1");
  assert.equal(decide.mock.calls[0].arguments[2], "approve");
  assert.equal(fetchCalls.mock.callCount(), 0);
  assert.equal(next[0].status, "approved");
});

// --- runtime operations catalog -------------------------------------------------------

const op = (method: string, path: string): Operation => ({
  id: `${method} ${path}`,
  method,
  path,
  summary: "",
  description: "",
  parameters: null,
  body_required: false,
});

test("operator catalog drops session-scoped mutations and keeps authoring and read operations", () => {
  const dropped = [
    op("POST", "/api/v1/sessions/{session_id}/events"),
    op("POST", "/api/v1/sessions/{session_id}/say"),
    op("POST", "/api/v1/sessions/{session_id}/attach"),
    op("POST", "/api/v1/sessions/{session_id}/interrupt"),
    op("POST", "/api/v1/sessions/{session_id}/stop"),
    op("POST", "/api/v1/sessions/{session_id}/plan/create"),
    op("PATCH", "/api/v1/sessions/{session_id}/config"),
    op("PUT", "/api/v1/sessions/{session_id}/script-set"),
    op("POST", "/api/v1/media/livekit/room/{session_id}"),
  ];
  const kept = [
    op("GET", "/api/v1/sessions/{session_id}/config"),
    op("GET", "/api/v1/sessions/{session_id}"),
    op("POST", "/api/v1/sessions"),
    op("POST", "/api/v1/engines/tts/preview"),
    op("POST", "/api/v1/entities"),
    op("PUT", "/api/v1/script-sets/{set_id}"),
    op("POST", "/api/v1/avatars"),
  ];
  const catalog: Catalog = { operations: [...dropped, ...kept], schemas: { keep: {} } };
  const filtered = withoutSessionMutations(catalog);
  assert.deepEqual(
    filtered.operations.map((item) => item.id),
    kept.map((item) => item.id),
  );
  assert.deepEqual(filtered.schemas, catalog.schemas);
  assert.equal(dropped.every(isSessionMutation), true);
  assert.equal(isSessionMutation(op("post", "/api/v1/sessions/{session_id}/say")), true);
  assert.notEqual(operationLabel(op("POST", "/api/v1/sessions/{session_id}/say")), "Cho AI nói");
});
