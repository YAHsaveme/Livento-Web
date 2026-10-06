import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { LiventoApi } from "../src/api";
import { ApiError } from "../src/api/errors";
import { classifyLiveCreditError } from "../src/api/liveCredits";
import { parseCommandOutcome, parseOutcomes } from "../src/features/merchant-outcomes/adapter";
import {
  applyError,
  applySuccess,
  classifyError,
  contextKey,
  hasOutcomesCapability,
  initialView,
  merchantOutcomesFlag,
  newestHold,
  viewerCountOrUnknown,
  outcomesActive,
  reconciliation,
  statusOf,
  viewFor,
} from "../src/features/merchant-outcomes/availability";
import {
  sendingView,
  unknownView,
  commandText,
  recordMatches,
  viewFromRecord,
  viewFromResponse,
} from "../src/features/merchant-outcomes/commandView";
import {
  createFence,
  identityMatches,
  mergeOutcomes,
} from "../src/features/merchant-outcomes/fence";
import {
  UNKNOWN_FAILURE,
  UNKNOWN_REASON,
  cleanupLabel,
  failureClasses,
  failureLabel,
  outcomeLabel,
  reasonCodes,
  safeMachineCode,
  reasonLabel,
} from "../src/features/merchant-outcomes/labels";
import {
  MAX_PENDING,
  PENDING_PREFIX,
  addPending,
  forgetBinding,
  loadBinding,
  saveBinding,
  clearPending,
  listPending,
} from "../src/features/merchant-outcomes/pendingCommands";
import { broadcastText, holdText } from "../src/features/merchant-outcomes/text";
import type { MerchantOutcomes, TerminalData } from "../src/features/merchant-outcomes/types";
import type { ExecutionCommandResponse } from "../src/types";

// Golden fixtures: exact HTTP bodies of the real API handlers (Livento-API p0-fb/021, see
// docs/contracts/merchant-outcomes-v1.md). Never hand-edited here, only cloned per test.
const fx = (name: string) =>
  JSON.parse(readFileSync(`tests/fixtures/merchantOutcomes/${name}.json`, "utf8"));
const body = (name: string) => fx(name).data;
const outcomes = (name: string) => parseOutcomes(body(name));
const terminalOf = (o: MerchantOutcomes): TerminalData => {
  assert.equal(o.terminal.availability, "available");
  return (o.terminal as { data: TerminalData }).data;
};

const REQ = { id: "cmd-0001", command: "end" };
const TENANT = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const ctx = { tenantID: TENANT, sessionID: SESSION, generation: "3" };

const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const token = `header.${Buffer.from(JSON.stringify({ sub: "user-test", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.signature`;
let client: LiventoApi;
let urls: string[] = [];
let methods: string[] = [];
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
  urls = [];
  methods = [];
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = originalWindow;
});
function reply(name: string, status: number) {
  globalThis.fetch = async (input, options) => {
    urls.push(String(input));
    methods.push(options?.method ?? "GET");
    return new Response(readFileSync(`tests/fixtures/merchantOutcomes/${name}.json`, "utf8"), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
}

// ---- adapter against every golden fixture ----------------------------------------------
test("every golden outcomes fixture parses and keeps its availability tag", () => {
  const expected: Record<string, [string, string]> = {
    terminal_ended: ["available", "unavailable"],
    terminal_failed: ["available", "unavailable"],
    terminal_canceled: ["available", "unavailable"],
    terminal_not_recorded: ["not_recorded", "available"],
    terminal_unavailable: ["unavailable", "available"],
    terminal_unsupported: ["unsupported", "unsupported"],
    business_unavailable: ["available", "unavailable"],
    execution_available_hold: ["not_recorded", "available"],
  };
  for (const [name, [terminal, execution]] of Object.entries(expected)) {
    const o = outcomes(name);
    assert.equal(o.terminal.availability, terminal, name);
    assert.equal(o.execution.availability, execution, name);
  }
});

test("every golden command fixture parses; only recorded carries an outcome", () => {
  const states: Record<string, string> = {
    command_applied: "recorded",
    command_rejected: "recorded",
    command_pending: "pending",
    command_not_recorded: "not_recorded",
    command_unavailable: "unavailable",
  };
  for (const [name, state] of Object.entries(states)) {
    const c = parseCommandOutcome(body(name));
    assert.equal(c.state, state, name);
    assert.equal(c.outcome !== null, state === "recorded", name);
  }
});

test("the adapter rejects an unknown schema, availability, cleanup status or missing data", () => {
  const bad = (mutate: (b: any) => void) => {
    const b = body("terminal_ended");
    mutate(b);
    assert.throws(() => parseOutcomes(b), /MERCHANT_OUTCOMES_SHAPE|không hợp lệ/);
  };
  bad((b) => (b.schema = "p0.merchant_outcomes.v2"));
  bad((b) => (b.terminal.availability = "maybe"));
  bad((b) => delete b.terminal.data);
  bad((b) => (b.terminal.data.cleanup.status = "weird"));
  bad((b) => delete b.identity.generation);
  assert.throws(() => parseOutcomes(null));
  assert.throws(() => parseCommandOutcome({ ...body("command_applied"), state: "done" }));
  assert.throws(() => parseCommandOutcome({ ...body("command_applied"), schema: "x" }));
});

test("unknown hold is null, never held=false; known hold keeps the Runtime value", () => {
  const unknown = body("execution_available_hold");
  delete unknown.execution.data.hold;
  const e = parseOutcomes(unknown).execution;
  assert.equal(e.availability === "available" && e.data.hold, null);
  assert.equal(
    holdText(e.availability === "available" ? e.data : null),
    "Chưa rõ trạng thái tạm giữ AI",
  );
  const known = outcomes("execution_available_hold").execution;
  assert.equal(known.availability === "available" && known.data.hold?.held, true);
  assert.equal(holdText(known.availability === "available" ? known.data : null), "AI đang tạm giữ");
  const nullHold = body("execution_available_hold");
  nullHold.execution.data.hold = null;
  const n = parseOutcomes(nullHold).execution;
  assert.equal(n.availability === "available" && n.data.hold, null);
  // healthy null stays unknown
  assert.equal(n.availability === "available" && n.data.healthy, null);
});

test("an unsafe reason is dropped, a safe machine code is kept", () => {
  const b = body("terminal_unavailable");
  b.execution = { availability: "unavailable", reason: "https://provider/x?token=abc" };
  const o = parseOutcomes(b);
  assert.equal(o.execution.availability === "unavailable" && o.execution.reason, null);
  assert.equal(
    (outcomes("terminal_unavailable").terminal as { reason: string | null }).reason,
    "terminal_store_unavailable",
  );
});

test("the adapter exposes no field the API contract never returns", () => {
  const t = terminalOf(outcomes("terminal_ended")) as unknown as Record<string, unknown>;
  for (const hidden of ["record_hash", "command_ref", "evidence_refs", "refs", "actor_id"])
    assert.equal(hidden in t, false, hidden);
});

// ---- identity == Studio stream id, through the real client -----------------------------
test("API business_session_id equals the Studio stream session id (real API fixture)", async () => {
  reply("terminal_ended", 200);
  const streamId = SESSION; // the Studio stream/session id the page is showing
  const data = await client.getMerchantOutcomes(TENANT, streamId, "3");
  assert.equal(data.identity.business_session_id, streamId);
  assert.ok(
    identityMatches(data.identity, { tenantID: TENANT, sessionID: streamId, generation: "3" }),
  );
  assert.equal(
    urls[0],
    `http://livento.test/api/v1/workspaces/${TENANT}/ai-runtime/sessions/${streamId}/outcomes?expected_generation=3`,
  );
  assert.deepEqual(methods, ["GET"]);
  // any other stream, workspace or generation is a different identity
  for (const other of [
    { ...ctx, sessionID: "33333333-3333-4333-8333-333333333333" },
    { ...ctx, tenantID: "44444444-4444-4444-8444-444444444444" },
    { ...ctx, generation: "2" },
  ])
    assert.equal(identityMatches(data.identity, other), false);
});

test("the command read is a GET by command id and carries the full identity", async () => {
  reply("command_applied", 200);
  const c = await client.getMerchantCommandOutcome(TENANT, SESSION, "cmd-0001", "3");
  assert.equal(
    urls[0],
    `http://livento.test/api/v1/workspaces/${TENANT}/ai-runtime/sessions/${SESSION}/execution/commands/cmd-0001?expected_generation=3`,
  );
  assert.deepEqual(methods, ["GET"]);
  assert.equal(c.command_id, "cmd-0001");
  assert.ok(identityMatches(c.identity, ctx));
});

test("typed API errors keep their machine code (disabled / unavailable / stale / live credits)", async () => {
  const cases: Array<[string, number, string, string]> = [
    ["error_disabled", 503, "MERCHANT_OUTCOMES_DISABLED", "disabled"],
    ["error_unavailable", 503, "MERCHANT_OUTCOMES_UNAVAILABLE", "unavailable"],
    ["error_stale_generation", 409, "stale_generation", "stale_generation"],
  ];
  for (const [name, status, code, kind] of cases) {
    reply(name, status);
    await assert.rejects(client.getMerchantOutcomes(TENANT, SESSION, "3"), (e: any) => {
      assert.equal(e.code, code);
      assert.equal(classifyError(e), kind);
      return true;
    });
  }
});

test("a network failure on the facade is unavailable, never a fabricated value", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("offline");
  };
  await assert.rejects(client.getMerchantOutcomes(TENANT, SESSION, "3"), (e: any) => {
    assert.equal(classifyError(e), "unavailable");
    return true;
  });
});

// ---- context fencing ---------------------------------------------------------------------
test("a newer request aborts and invalidates the older one", () => {
  const fence = createFence();
  const a = fence.begin(ctx);
  const b = fence.begin({ ...ctx, sessionID: "other" });
  assert.equal(a.signal.aborted, true);
  assert.equal(fence.isCurrent(a), false);
  assert.equal(fence.isCurrent(b), true);
  fence.cancel();
  assert.equal(fence.isCurrent(b), false);
});

test("a delayed response from another context never paints (out-of-order resolution)", async () => {
  const fence = createFence();
  let view = initialView(contextKey(TENANT, "A", "3"));
  const slowA = new Promise<MerchantOutcomes>((r) =>
    setTimeout(() => r(outcomes("terminal_ended")), 20),
  );
  const tokenA = fence.begin({ ...ctx, sessionID: "A" });
  const painted: string[] = [];
  const consumeA = slowA.then((d) => {
    if (!fence.isCurrent(tokenA)) return;
    painted.push("A");
    view = applySuccess(view, d);
  });
  fence.begin({ ...ctx, sessionID: "B" }); // user switched session
  await consumeA;
  assert.deepEqual(painted, []);
  assert.equal(view.data, null);
});

test("a body whose identity differs from the requested context is rejected", () => {
  const o = outcomes("terminal_ended");
  assert.equal(identityMatches(o.identity, ctx), true);
  assert.equal(identityMatches(o.identity, { ...ctx, generation: "4" }), false);
  assert.equal(identityMatches(o.identity, { ...ctx, sessionID: "x" }), false);
  // another-generation terminal is rejected by identity
  const g4 = body("terminal_ended");
  g4.identity.generation = "4";
  assert.equal(identityMatches(parseOutcomes(g4).identity, ctx), false);
});

test("viewFor shows nothing from another context", () => {
  const k1 = contextKey(TENANT, "A", "3");
  const k2 = contextKey(TENANT, "B", "3");
  const v = applySuccess(initialView(k1), outcomes("terminal_ended"));
  assert.equal(viewFor(v, k1).data !== null, true);
  const other = viewFor(v, k2);
  assert.equal(other.status, "loading");
  assert.equal(other.data, null);
});

test("a lower execution sequence is rejected and cannot overwrite newer facts", () => {
  const newer = outcomes("execution_available_hold"); // sequence 30
  const olderBody = body("execution_available_hold");
  olderBody.execution.data.sequence = 29;
  olderBody.execution.data.hold = { held: false, held_at: null, resumed_at: null };
  const merged = mergeOutcomes(newer, parseOutcomes(olderBody));
  assert.equal(merged.accepted, false);
  assert.equal(merged.value, newer);
  const equal = mergeOutcomes(newer, parseOutcomes(body("execution_available_hold")));
  assert.equal(equal.accepted, true);
  const higherBody = body("execution_available_hold");
  higherBody.execution.data.sequence = 31;
  assert.equal(mergeOutcomes(newer, parseOutcomes(higherBody)).accepted, true);
});

test("timestamps are not an ordering key: an older read_at with a higher sequence wins", () => {
  const prev = outcomes("execution_available_hold");
  const b = body("execution_available_hold");
  b.read_at = "2020-01-01T00:00:00Z";
  b.execution.data.sequence = 99;
  assert.equal(mergeOutcomes(prev, parseOutcomes(b)).accepted, true);
});

test("the terminal core is immutable: a later different record or reason cannot replace it", () => {
  const prev = outcomes("terminal_ended");
  const other = body("terminal_ended");
  other.terminal.data.terminal_record_id = "tr:other";
  other.terminal.data.reason_code = "execution_failed";
  other.terminal.data.failure_class = "runtime_lost";
  other.terminal.data.business_outcome = "FAILED";
  other.terminal.data.terminal_phase = "failed";
  const m = mergeOutcomes(prev, parseOutcomes(other)).value;
  const t = terminalOf(m);
  assert.equal(t.reason_code, "normal_end");
  assert.equal(t.business_outcome, "ENDED");
  assert.equal(t.failure_class, null);
  // a different record contributes nothing, not even its cleanup or reconciliation
  other.terminal.data.cleanup = { status: "failed", attempts: 9, last_error_class: "x" };
  other.terminal.data.reconciled_at = "2030-01-01T00:00:00Z";
  const t2 = terminalOf(mergeOutcomes(prev, parseOutcomes(other)).value);
  assert.equal(t2.cleanup.status, "succeeded");
  assert.equal(t2.reconciled_at, null);
});

test("a recorded FAILED never becomes ENDED", () => {
  const prev = outcomes("terminal_failed");
  const later = body("terminal_ended"); // same record id in the fixtures
  const m = terminalOf(mergeOutcomes(prev, parseOutcomes(later)).value);
  assert.equal(m.business_outcome, "FAILED");
  assert.equal(m.reason_code, "execution_failed");
});

test("a durable terminal never disappears when a later read says not_recorded/unavailable", () => {
  const prev = outcomes("terminal_ended");
  for (const name of ["terminal_not_recorded", "terminal_unavailable", "terminal_unsupported"]) {
    const merged = mergeOutcomes(prev, outcomes(name)).value;
    assert.equal(merged.terminal.availability, "available", name);
  }
});

test("cleanup only moves forward; attempts never decrease; failed is final", () => {
  const withCleanup = (status: string, attempts: number, err: string | null = null) => {
    const b = body("terminal_ended");
    b.terminal.data.cleanup = { status, attempts, last_error_class: err };
    return parseOutcomes(b);
  };
  let cur = withCleanup("retrying", 3);
  // pending after retrying: refused
  let next = terminalOf(mergeOutcomes(cur, withCleanup("pending", 3)).value);
  assert.equal(next.cleanup.status, "retrying");
  // fewer attempts: refused
  next = terminalOf(mergeOutcomes(cur, withCleanup("succeeded", 2)).value);
  assert.equal(next.cleanup.status, "retrying");
  assert.equal(next.cleanup.attempts, 3);
  // retrying -> succeeded: accepted
  cur = mergeOutcomes(cur, withCleanup("succeeded", 4)).value;
  assert.equal(terminalOf(cur).cleanup.status, "succeeded");
  // succeeded -> retrying: refused
  assert.equal(
    terminalOf(mergeOutcomes(cur, withCleanup("retrying", 5)).value).cleanup.status,
    "succeeded",
  );
  // succeeded -> failed: accepted (late cleanup failure after ENDED), outcome stays ENDED
  cur = mergeOutcomes(cur, withCleanup("failed", 5, "provider_timeout")).value;
  assert.equal(terminalOf(cur).cleanup.status, "failed");
  assert.equal(terminalOf(cur).business_outcome, "ENDED");
  // failed is final
  const after = terminalOf(mergeOutcomes(cur, withCleanup("succeeded", 9)).value);
  assert.equal(after.cleanup.status, "failed");
  assert.equal(after.cleanup.last_error_class, "provider_timeout");
});

test("a retained last_error_class is never erased by a later report without one", () => {
  const mk = (status: string, attempts: number, err: string | null) => {
    const b = body("terminal_ended");
    b.terminal.data.cleanup = { status, attempts, last_error_class: err };
    return parseOutcomes(b);
  };
  const cur = mk("retrying", 2, "provider_timeout");
  const next = terminalOf(mergeOutcomes(cur, mk("retrying", 3, null)).value);
  assert.equal(next.cleanup.last_error_class, "provider_timeout");
  assert.equal(next.cleanup.attempts, 3);
});

test("a confirmed reconciliation is never un-confirmed by an older read", () => {
  const prev = outcomes("business_unavailable"); // reconciled_at set
  const lag = outcomes("terminal_ended"); // reconciled_at null
  assert.equal(terminalOf(mergeOutcomes(prev, lag).value).reconciled_at, "2026-10-05T10:00:12Z");
  // and a lag read first then reconciliation arrives: accepted
  assert.equal(terminalOf(mergeOutcomes(lag, prev).value).reconciled_at, "2026-10-05T10:00:12Z");
});

// ---- labels ---------------------------------------------------------------------------------
test("all five reasons and all seven failure classes have distinct Vietnamese labels", () => {
  assert.deepEqual([...reasonCodes].sort(), [
    "entitlement_exhausted",
    "execution_failed",
    "merchant_emergency_end",
    "normal_end",
    "pre_live_cancel",
  ]);
  assert.deepEqual([...failureClasses].sort(), [
    "cleanup_failed",
    "control_lost",
    "media_failed",
    "platform_failed",
    "runtime_error",
    "runtime_lost",
    "safety_failed",
  ]);
  const labels = [...reasonCodes.map(reasonLabel), ...failureClasses.map(failureLabel)];
  assert.equal(new Set(labels).size, 12);
  for (const l of labels) (assert.notEqual(l, UNKNOWN_REASON), assert.notEqual(l, UNKNOWN_FAILURE));
});

test("an unknown reason or class gets the neutral fallback, not a guess", () => {
  for (const code of [
    "brand_new_reason",
    "",
    null,
    undefined,
    "constructor",
    "__proto__",
    "toString",
  ]) {
    assert.equal(reasonLabel(code), UNKNOWN_REASON);
    assert.equal(failureLabel(code), UNKNOWN_FAILURE);
  }
  assert.equal(cleanupLabel("surprise"), "Chưa rõ trạng thái dọn dẹp");
});

test('the API neutral "unknown" value renders neutrally, never as a code or a guessed reason', () => {
  const b = body("terminal_ended");
  b.terminal.data.reason_code = "unknown";
  b.terminal.data.failure_class = "unknown";
  b.terminal.data.business_outcome = "unknown";
  const t = terminalOf(parseOutcomes(b));
  assert.equal(reasonLabel(t.reason_code), UNKNOWN_REASON);
  assert.equal(failureLabel(t.failure_class), UNKNOWN_FAILURE);
  assert.equal(safeMachineCode(t.reason_code), null);
  assert.equal(outcomeLabel(t.business_outcome), "Chưa rõ kết quả");
  assert.equal(reconciliation(parseOutcomes(b)).kind, "syncing");
});

test("normal and emergency end read as ENDED reasons, failure keeps its class", () => {
  assert.notEqual(reasonLabel("normal_end"), reasonLabel("merchant_emergency_end"));
  const f = terminalOf(outcomes("terminal_failed"));
  assert.equal(f.business_outcome, "FAILED");
  assert.equal(failureLabel(f.failure_class), "Mất kết nối với bộ điều khiển AI");
  assert.equal(terminalOf(outcomes("terminal_canceled")).first_ai_broadcast, false);
});

// ---- availability machine --------------------------------------------------------------------
test("distinct error states: disabled, forbidden, unsupported, unavailable, stale", () => {
  const key = contextKey(TENANT, SESSION, "3");
  const fresh = initialView(key);
  assert.equal(fresh.status, "loading");
  const err = (code: string, status: number) => Object.assign(new Error(code), { code, status });
  assert.equal(applyError(fresh, err("MERCHANT_OUTCOMES_DISABLED", 503)).status, "disabled");
  assert.equal(applyError(fresh, err("TENANT_ACCESS_DENIED", 403)).status, "forbidden");
  assert.equal(applyError(fresh, err("UNSUPPORTED_CAPABILITY", 501)).status, "unsupported");
  assert.equal(applyError(fresh, err("MERCHANT_OUTCOMES_UNAVAILABLE", 503)).status, "unavailable");
  assert.equal(applyError(fresh, err("NETWORK_ERROR", 503)).status, "unavailable");
  assert.equal(applyError(fresh, err("HTTP_ERROR", 404)).status, "unavailable");
  const ok = applySuccess(fresh, outcomes("terminal_ended"));
  assert.equal(ok.status, "available");
  const stale = applyError(ok, err("MERCHANT_OUTCOMES_UNAVAILABLE", 503));
  assert.equal(stale.status, "stale");
  assert.equal(stale.data, ok.data, "last known facts are kept, marked stale");
  assert.equal(applyError(ok, err("stale_generation", 409)).status, "stale");
});

test("supported absence is not_recorded; both unsupported is unsupported; nothing readable is unavailable", () => {
  const noExec = (name: string) => {
    const b = body(name);
    b.execution = { availability: "unavailable", reason: "runtime_unreachable" };
    return parseOutcomes(b);
  };
  assert.equal(statusOf(noExec("terminal_not_recorded")), "not_recorded");
  assert.equal(statusOf(noExec("terminal_unavailable")), "unavailable");
  assert.equal(statusOf(outcomes("terminal_unsupported")), "unsupported");
  assert.equal(statusOf(outcomes("execution_available_hold")), "available");
  assert.equal(statusOf(outcomes("terminal_ended")), "available");
});

test("reconciliation: business status and terminal are separate; lag shows as syncing", () => {
  const lag = outcomes("terminal_ended"); // ENDED terminal, business still live, reconciled_at null
  assert.deepEqual(reconciliation(lag), { kind: "syncing" });
  const done = outcomes("terminal_failed"); // FAILED + business failed + reconciled
  assert.deepEqual(reconciliation(done), { kind: "reconciled", at: "2026-10-05T10:00:12Z" });
  // terminal recorded, business row already ended, but the API has not confirmed reconciliation
  const unconfirmed = body("terminal_failed");
  unconfirmed.terminal.data.reconciled_at = null;
  assert.deepEqual(reconciliation(parseOutcomes(unconfirmed)), { kind: "syncing" });
  // reconciled_at set but business row conflicts: still syncing, not silently overwritten
  const conflict = body("terminal_failed");
  conflict.business_status.data.status = "live";
  assert.deepEqual(reconciliation(parseOutcomes(conflict)), { kind: "syncing" });
  // business unavailable but the API says reconciled: reported as the API's fact
  assert.deepEqual(reconciliation(outcomes("business_unavailable")).kind, "reconciled");
  // a raw business terminal status without the record establishes no reconciliation
  assert.deepEqual(reconciliation(outcomes("execution_available_hold")), { kind: "none" });
  assert.deepEqual(reconciliation(outcomes("terminal_not_recorded")), { kind: "none" });
});

test("preparation is never viewer-live; AI broadcast is not external viewer acceptance", () => {
  const base = {
    phase: "ready",
    sequence: 1,
    runtime_ready: true,
    first_ai_broadcast: false,
    healthy: null,
    terminal_reason: null,
    hold: null,
  };
  assert.match(broadcastText(base), /chưa phát cho người xem/);
  assert.match(broadcastText({ ...base, phase: "preparing" }), /chưa phát cho người xem/);
  assert.match(broadcastText({ ...base, phase: "warming" }), /chưa ghi nhận phát sóng AI/);
  const live = broadcastText({ ...base, phase: "selling", first_ai_broadcast: true });
  assert.match(live, /Chưa xác nhận người xem trên Facebook/);
  assert.doesNotMatch(live, /người xem đã/i);
  assert.match(broadcastText({ ...base, phase: "closing" }), /chưa hoàn tất/);
  assert.doesNotMatch(broadcastText({ ...base, phase: "closing" }), /Đã kết thúc/);
  assert.match(broadcastText({ ...base, phase: "ending" }), /chưa hoàn tất/);
});

test("flag defaults off and the slice needs flag AND backend capability", () => {
  assert.equal(merchantOutcomesFlag(), false);
  assert.equal(merchantOutcomesFlag(undefined), false);
  assert.equal(merchantOutcomesFlag("false"), false);
  assert.equal(merchantOutcomesFlag("1"), false);
  assert.equal(merchantOutcomesFlag("true"), true);
  const caps = {
    version: "p0.execution.v1" as const,
    available: ["command.hold", "merchant.outcomes.v1"],
  };
  const noCap = { version: "p0.execution.v1" as const, available: ["command.hold"] };
  assert.equal(hasOutcomesCapability(caps), true);
  assert.equal(hasOutcomesCapability(noCap), false);
  assert.equal(hasOutcomesCapability(null), false);
  assert.equal(outcomesActive(true, caps), true);
  assert.equal(outcomesActive(false, caps), false, "flag off = old behavior");
  assert.equal(outcomesActive(true, noCap), false, "capability absent = old behavior");
});

// ---- Live Credit: disabled vs outage ---------------------------------------------------------
test("flag on: only LIVE_CREDITS_DISABLED is off; bare 404/503 and non-JSON are outage", async () => {
  reply("error_live_credits_disabled", 503);
  assert.deepEqual(await client.getLiveCreditSummary("t", true), { kind: "off" });
  const bare = (status: number, contentType: string, text: string) => {
    globalThis.fetch = async () =>
      new Response(text, { status, headers: { "content-type": contentType } });
  };
  bare(
    503,
    "application/json",
    JSON.stringify({ success: false, error: { code: "LIVE_CREDIT_INTERNAL_ERROR", message: "x" } }),
  );
  assert.deepEqual(await client.getLiveCreditSummary("t", true), { kind: "unavailable" });
  bare(503, "text/html", "<html>down</html>");
  assert.deepEqual(await client.getLiveCreditSummary("t", true), { kind: "unavailable" });
  bare(404, "text/html", "not found");
  assert.deepEqual(await client.getLiveCreditSummary("t", true), { kind: "unavailable" });
  bare(
    500,
    "application/json",
    JSON.stringify({ success: false, error: { code: "LIVE_CREDIT_INTERNAL_ERROR", message: "x" } }),
  );
  assert.deepEqual(await client.getLiveCreditSummary("t", true), { kind: "unavailable" });
  bare(
    403,
    "application/json",
    JSON.stringify({ success: false, error: { code: "TENANT_ACCESS_DENIED", message: "x" } }),
  );
  assert.deepEqual(await client.getLiveCreditSummary("t", true), { kind: "forbidden" });
});

test("flag off keeps the pre-021 mapping unchanged (404/503/non-JSON are quiet off)", () => {
  for (const status of [404, 503])
    assert.deepEqual(classifyLiveCreditError(new ApiError("x", "HTTP_ERROR", status)), {
      kind: "off",
    });
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "INVALID_CONTENT_TYPE", 200)), {
    kind: "off",
  });
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "HTTP_ERROR", 403)), {
    kind: "forbidden",
  });
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "NETWORK_ERROR", 503)), {
    kind: "unavailable",
  });
  assert.deepEqual(classifyLiveCreditError(new TypeError("offline")), { kind: "unavailable" });
  // same inputs with the flag on: only the explicit code is off
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "HTTP_ERROR", 503), true), {
    kind: "unavailable",
  });
  assert.deepEqual(classifyLiveCreditError(new ApiError("x", "LIVE_CREDITS_DISABLED", 503), true), {
    kind: "off",
  });
  // the tenant-scoped client default follows the flag, which is off here
  assert.equal(merchantOutcomesFlag(), false);
});

// ---- command display ------------------------------------------------------------------------------
test("only a correlated status=applied is applied; accepted is pending, not success", () => {
  const response = (
    status: "accepted" | "applied" | "rejected",
    id = "cmd-0001",
  ): ExecutionCommandResponse => ({
    replayed: false,
    outcome: {
      tenant_id: TENANT,
      business_session_id: SESSION,
      runtime_session_id: "rt-0001",
      generation: "3",
      command_id: id,
      command: "end",
      actor_id: "a",
      requested_at: "2026-10-05T10:00:00Z",
      status,
      result_at: "2026-10-05T10:00:01Z",
      effect: status === "applied" ? "closing_started" : undefined,
    },
  });
  assert.equal(viewFromResponse("cmd-0001", response("applied")).state, "applied");
  assert.equal(viewFromResponse("cmd-0001", response("accepted")).state, "accepted");
  assert.equal(viewFromResponse("cmd-0001", response("rejected")).state, "rejected");
  // an outcome for another command id can never mark this click applied
  assert.equal(viewFromResponse("cmd-0001", response("applied", "cmd-9999")).state, "unknown");
  assert.equal(sendingView("c", "hold").state, "sending");
  assert.equal(unknownView("c", "hold").state, "unknown");
});

test("durable command records: applied end is closing, rejected keeps its reason, pending stays unresolved", () => {
  const applied = viewFromRecord(parseCommandOutcome(body("command_applied")), REQ);
  assert.equal(applied.state, "applied");
  assert.equal(applied.effect, "closing_started");
  const rejected = viewFromRecord(parseCommandOutcome(body("command_rejected")), REQ);
  assert.equal(rejected.state, "rejected");
  assert.equal(rejected.reason, "stale_generation");
  assert.equal(viewFromRecord(parseCommandOutcome(body("command_pending")), REQ).state, "pending");
  assert.equal(
    viewFromRecord(parseCommandOutcome(body("command_not_recorded")), REQ).state,
    "not_recorded",
  );
  assert.equal(
    viewFromRecord(parseCommandOutcome(body("command_unavailable")), REQ).state,
    "unavailable",
  );
});

// ---- pending command persistence -----------------------------------------------------------------
function memoryStore() {
  const m = new Map<string, string>();
  return {
    m,
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}
const pctx = { userID: "u1", tenantID: TENANT, sessionID: SESSION, generation: "3" };

test("pending ids are bounded, opaque, deduplicated and per user/workspace/session/generation", () => {
  const s = memoryStore();
  for (let i = 0; i < MAX_PENDING + 3; i++)
    addPending(s, pctx, { command_id: `c${i}`, command: "end" });
  const list = listPending(s, pctx);
  assert.equal(list.length, MAX_PENDING);
  assert.equal(
    JSON.parse([...s.m.values()][0]).length,
    MAX_PENDING,
    "stored bound, not only read bound",
  );
  assert.equal(list[list.length - 1].command_id, `c${MAX_PENDING + 2}`);
  addPending(s, pctx, { command_id: `c${MAX_PENDING + 2}`, command: "end" });
  assert.equal(listPending(s, pctx).length, MAX_PENDING);
  for (const other of [
    { ...pctx, userID: "u2" },
    { ...pctx, tenantID: "t2" },
    { ...pctx, sessionID: "s2" },
    { ...pctx, generation: "4" },
  ])
    assert.deepEqual(listPending(s, other), []);
});

test("pending storage holds only id+command: no outcome, token or free text", () => {
  const s = memoryStore();
  addPending(s, pctx, { command_id: "cmd-1", command: "emergency_end" });
  addPending(s, pctx, { command_id: "has space", command: "end" });
  addPending(s, pctx, { command_id: "x".repeat(200), command: "end" });
  addPending(s, pctx, { command_id: "ok", command: "launch_missiles" });
  addPending(s, { ...pctx, userID: "" }, { command_id: "anon", command: "end" });
  assert.equal(s.m.size, 1);
  const raw = [...s.m.values()][0];
  assert.deepEqual(JSON.parse(raw), [{ command_id: "cmd-1", command: "emergency_end" }]);
  assert.doesNotMatch(raw, /applied|rejected|token|outcome/);
  // tampered storage cannot inject anything else
  s.m.set(
    [...s.m.keys()][0],
    JSON.stringify([{ command_id: "ok", command: "end", outcome: "applied", extra: 1 }, "x", null]),
  );
  assert.deepEqual(listPending(s, pctx), [{ command_id: "ok", command: "end" }]);
  s.m.set([...s.m.keys()][0], "{not json");
  assert.deepEqual(listPending(s, pctx), []);
});

test("pending ids are cleared on logout and on context change", () => {
  const s = memoryStore();
  s.setItem("unrelated", "keep");
  addPending(s, pctx, { command_id: "a", command: "end" });
  addPending(s, { ...pctx, sessionID: "s2" }, { command_id: "b", command: "end" });
  addPending(s, { ...pctx, generation: "4" }, { command_id: "c", command: "end" });
  clearPending(s, pctx); // context change: keep only the current context
  assert.equal(listPending(s, pctx).length, 1);
  assert.deepEqual(listPending(s, { ...pctx, sessionID: "s2" }), []);
  assert.deepEqual(listPending(s, { ...pctx, generation: "4" }), []);
  clearPending(s); // logout
  assert.deepEqual(listPending(s, pctx), []);
  assert.equal(s.getItem("unrelated"), "keep");
  assert.equal(
    [...s.m.keys()].some((k) => k.startsWith(PENDING_PREFIX)),
    false,
  );
});

test("logout (clearTokens) removes pending ids from sessionStorage", () => {
  const s = memoryStore();
  addPending(s, pctx, { command_id: "a", command: "end" });
  (globalThis.window as unknown as { sessionStorage: unknown }).sessionStorage = s;
  client.clearTokens();
  assert.deepEqual(listPending(s, pctx), []);
});

test("an unusable storage never throws", () => {
  const broken = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
    removeItem: () => {
      throw new Error("denied");
    },
  };
  assert.doesNotThrow(() => addPending(broken, pctx, { command_id: "a", command: "end" }));
  assert.deepEqual(listPending(broken, pctx), []);
  assert.doesNotThrow(() => clearPending(broken));
});

test("the pending module cannot send commands (no resubmit path)", () => {
  const src = readFileSync("src/features/merchant-outcomes/pendingCommands.ts", "utf8");
  assert.doesNotMatch(src, /requestAIRuntimeCommand|fetch\(|sendExecutionCommand|import /);
});

// ---- Codex review round 1 regressions ----------------------------------------------------------
test("a confirmed terminal that a later read cannot read stays, stale, with its ORIGINAL observation time", () => {
  const first = applySuccess(initialView("k"), outcomes("terminal_ended"));
  const later = body("terminal_unavailable");
  later.read_at = "2026-10-05T11:30:00Z";
  const merged = applySuccess(first, parseOutcomes(later));
  assert.equal(merged.status, "stale");
  assert.equal(merged.data?.terminal_stale, true);
  assert.equal(merged.data?.terminal.availability, "available");
  assert.equal(merged.data?.terminal_observed_at, "2026-10-05T10:01:00Z");
  // not_recorded / unsupported after a confirmed terminal behave the same
  for (const name of ["terminal_not_recorded", "terminal_unsupported"]) {
    const m = applySuccess(first, outcomes(name));
    assert.equal(m.status, "stale", name);
    assert.equal(m.data?.terminal_observed_at, "2026-10-05T10:01:00Z", name);
  }
  // a later successful read clears the stale mark and moves the observation time
  const again = body("terminal_ended");
  again.read_at = "2026-10-05T12:00:00Z";
  const fresh = applySuccess(merged, parseOutcomes(again));
  assert.equal(fresh.status, "available");
  assert.equal(fresh.data?.terminal_stale, false);
  assert.equal(fresh.data?.terminal_observed_at, "2026-10-05T12:00:00Z");
  // repeated unreadable reads keep the first observation time
  const twice = applySuccess(merged, parseOutcomes(later));
  assert.equal(twice.data?.terminal_observed_at, "2026-10-05T10:01:00Z");
});

test("Hold comes from the newest fact by execution sequence, unknown stays unknown", () => {
  assert.equal(newestHold({ sequence: 29, held: false }, { sequence: 30, held: true }), true);
  assert.equal(newestHold({ sequence: 31, held: false }, { sequence: 30, held: true }), false);
  assert.equal(
    newestHold({ sequence: 30, held: false }, { sequence: 30, held: true }),
    false,
    "tie: legacy",
  );
  // the NEWEST fact is chosen first; if it does not know Hold, Hold is unknown (not filled from an
  // older fact)
  assert.equal(
    newestHold({ sequence: 29, held: false }, { sequence: 30, held: undefined }),
    undefined,
  );
  assert.equal(
    newestHold({ sequence: 31, held: undefined }, { sequence: 30, held: true }),
    undefined,
  );
  assert.equal(
    newestHold({ sequence: 5, held: undefined }, { sequence: 4, held: true }),
    undefined,
  );
  assert.equal(
    newestHold({ sequence: 5, held: false }, { sequence: 9, held: undefined }),
    undefined,
  );
  assert.equal(
    newestHold({ sequence: 5, held: undefined }, { sequence: 5, held: true }),
    true,
    "same snapshot",
  );
  assert.equal(newestHold({ sequence: 5, held: undefined }, null), undefined);
  assert.equal(newestHold(null, null), undefined);
});

test("viewers are unknown unless a measurement exists for THIS session; a measured zero is zero", () => {
  const report = (
    session_id: string,
    latest: number,
    samples = 3,
    latest_at: string | null = "2026-10-05T10:00:00Z",
  ) => ({
    session_id,
    summary: { latest_viewers: latest, sample_count: samples, latest_at: latest_at ?? undefined },
  });
  assert.equal(viewerCountOrUnknown(null, SESSION), null);
  assert.equal(viewerCountOrUnknown({ session_id: SESSION, summary: null }, SESSION), null);
  assert.equal(viewerCountOrUnknown(report("other", 1248), SESSION), null, "demo/other session");
  assert.equal(viewerCountOrUnknown(report(SESSION, 0, 0, null), SESSION), null, "empty aggregate");
  assert.equal(viewerCountOrUnknown(report(SESSION, 0, 0), SESSION), null, "no samples");
  assert.equal(viewerCountOrUnknown(report(SESSION, 7, 2, null), SESSION), null, "no latest_at");
  assert.equal(viewerCountOrUnknown(report(SESSION, 7, 2, ""), SESSION), null);
  assert.equal(viewerCountOrUnknown(report(SESSION, 0, 4), SESSION), 0, "measured zero");
  assert.equal(viewerCountOrUnknown(report(SESSION, 12), SESSION), 12);
});

test("the real analytics path: an empty API aggregate is unknown, a measured report is a number", async () => {
  const wire = (summary: unknown) => {
    globalThis.fetch = async (input) => {
      urls.push(String(input));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            session_id: SESSION,
            platform: "tiktok",
            interval: "5m",
            source: "platform_snapshot",
            points: [],
            summary,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
  };
  wire({ latest_viewers: 0, peak_viewers: 0, average_viewers: 0, sample_count: 0 });
  const empty = await client.getAnalyticsViewers(TENANT, SESSION);
  assert.equal(viewerCountOrUnknown(empty, SESSION), null);
  wire({ latest_viewers: 0, peak_viewers: 0, average_viewers: 0, sample_count: 0, latest_at: "" });
  assert.equal(
    viewerCountOrUnknown(await client.getAnalyticsViewers(TENANT, SESSION), SESSION),
    null,
  );
  wire({
    latest_viewers: 5,
    peak_viewers: 9,
    average_viewers: 4.5,
    sample_count: 6,
    latest_at: "2026-10-05T10:00:00Z",
  });
  assert.equal(viewerCountOrUnknown(await client.getAnalyticsViewers(TENANT, SESSION), SESSION), 5);
});

test("D1 gating: flag alone, or capability alone, never activates the slice", () => {
  const cap = { version: "p0.execution.v1" as const, available: ["merchant.outcomes.v1"] };
  const none = { version: "p0.execution.v1" as const, available: ["command.hold"] };
  assert.equal(outcomesActive(true, none), false);
  assert.equal(outcomesActive(false, cap), false);
  assert.equal(outcomesActive(true, undefined), false);
  assert.equal(outcomesActive(true, cap), true);
});

test("the last confirmed binding is a bounded pointer per user/workspace/session and dies with logout", () => {
  const s = memoryStore();
  const b = { userID: "u1", tenantID: TENANT, sessionID: SESSION };
  assert.equal(loadBinding(s, b), null);
  saveBinding(s, b, { generation: "3" });
  assert.deepEqual(loadBinding(s, b), { generation: "3" });
  assert.equal(loadBinding(s, { ...b, userID: "u2" }), null);
  assert.equal(loadBinding(s, { ...b, sessionID: "other" }), null);
  saveBinding(s, b, { generation: "has space" });
  saveBinding(s, { ...b, userID: "" }, { generation: "9" });
  assert.deepEqual(loadBinding(s, b), { generation: "3" }, "invalid values are refused");
  s.m.set([...s.m.keys()][0], "{bad");
  assert.equal(loadBinding(s, b), null);
  saveBinding(s, b, { generation: "3" });
  clearPending(s, { ...pctx, sessionID: "elsewhere" }); // context change drops other contexts
  assert.equal(loadBinding(s, b), null);
  saveBinding(s, b, { generation: "3" });
  clearPending(s); // logout
  assert.equal(loadBinding(s, b), null);
  saveBinding(s, b, { generation: "3" });
  forgetBinding(s, b);
  assert.equal(loadBinding(s, b), null);
});

test("a stale_generation error keeps the API's current_generation for adoption", async () => {
  reply("error_stale_generation", 409);
  await assert.rejects(client.getMerchantOutcomes(TENANT, SESSION, "1"), (e: any) => {
    assert.equal(e.code, "stale_generation");
    assert.equal(e.data.current_generation, "3");
    return true;
  });
});

test("the execution sequence watermark survives an unavailable read: 31 -> unavailable -> 29 is rejected", () => {
  const seq = (n: number, available = true) => {
    const b = body("execution_available_hold");
    if (available) b.execution.data.sequence = n;
    else b.execution = { availability: "unavailable", reason: "runtime_unreachable" };
    return parseOutcomes(b);
  };
  let v = applySuccess(initialView("k"), seq(31));
  assert.equal(v.data?.max_sequence, 31);
  v = applySuccess(v, seq(0, false)); // outage of the Runtime read
  assert.equal(v.data?.execution.availability, "unavailable");
  assert.equal(v.data?.max_sequence, 31, "watermark kept");
  const before = v;
  v = applySuccess(v, seq(29)); // an older fact arrives afterwards
  assert.equal(v.data, before.data, "the older read is rejected whole");
  assert.equal(v.data?.execution.availability, "unavailable");
  // an equal or newer sequence is accepted again and raises the watermark
  v = applySuccess(v, seq(33));
  assert.equal(v.data?.max_sequence, 33);
  assert.equal(v.data?.execution.availability, "available");
  // a failed (error) read keeps the data and its watermark too
  const err = applyError(v, new ApiError("x", "NETWORK_ERROR", 503));
  assert.equal(applySuccess(err, seq(32)).data?.max_sequence, 33);
  assert.equal(applySuccess(err, seq(32)).data?.execution.availability, "available");
  assert.equal(
    (applySuccess(err, seq(32)).data?.execution as { data: { sequence: number } }).data.sequence,
    33,
  );
});

test("a response is shown as applied only when it correlates with the expected identity and command", () => {
  const resp = (patch: Record<string, unknown> = {}) =>
    ({
      replayed: false,
      outcome: {
        tenant_id: TENANT,
        business_session_id: SESSION,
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
  const expected = { tenantID: TENANT, sessionID: SESSION, generation: "3", command: "end" };
  assert.equal(viewFromResponse("c1", resp(), expected).state, "applied");
  for (const patch of [
    { tenant_id: "t" },
    { business_session_id: "s" },
    { generation: "9" },
    { command: "hold" },
    { command_id: "c2" },
  ])
    assert.equal(
      viewFromResponse("c1", resp(patch), expected).state,
      "unknown",
      JSON.stringify(patch),
    );
});

test("recovery: the NESTED outcome must name the requested command id and command (real adapter + view)", () => {
  // outer record says cmd-0001/end, the nested outcome is another command's applied result
  const mutate = (patch: Record<string, unknown>) => {
    const b = body("command_applied");
    Object.assign(b.outcome, patch);
    return parseCommandOutcome(b);
  };
  const applied = parseCommandOutcome(body("command_applied"));
  assert.equal(applied.outcome?.command_id, "cmd-0001", "the adapter keeps the nested id");
  assert.equal(applied.outcome?.command, "end", "...and the nested command");
  assert.equal(recordMatches(applied, REQ), true);
  assert.equal(viewFromRecord(applied, REQ).state, "applied");
  for (const patch of [
    { command_id: "another-command", command: "interrupt" },
    { command_id: "another-command" },
    { command: "interrupt" },
    { command_id: undefined },
    { command: undefined },
  ]) {
    const rec = mutate(patch);
    assert.equal(recordMatches(rec, REQ), false, JSON.stringify(patch));
    const view = viewFromRecord(rec, REQ);
    assert.equal(view.state, "unknown", JSON.stringify(patch));
    assert.equal(commandText(view).includes("đã áp dụng"), false, JSON.stringify(patch));
  }
  // outer mismatches
  const outerId = parseCommandOutcome({ ...body("command_applied"), command_id: "cmd-9" });
  assert.equal(viewFromRecord(outerId, REQ).state, "unknown");
  const outerCmd = parseCommandOutcome({ ...body("command_applied"), command: "hold" });
  assert.equal(viewFromRecord(outerCmd, REQ).state, "unknown");
  // the same holds for a rejected record
  const rej = body("command_rejected");
  rej.outcome.command_id = "another-command";
  assert.equal(viewFromRecord(parseCommandOutcome(rej), REQ).state, "unknown");
});
