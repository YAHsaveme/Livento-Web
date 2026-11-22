import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { LiventoApi } from "../src/api";
import { typedErrorMessage } from "../src/api/helpers";
import {
  entitlementExhausted,
  formatLiveCreditTime,
  formatSignedLiveCreditTime,
  liveCreditForTenant,
  startLiveCreditReads,
  parseLiveCreditSummary,
} from "../src/api/liveCredits";
import type { LiveCreditState } from "../src/types";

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

function reply(body: BodyInit | null, init: ResponseInit) {
  globalThis.fetch = async (input, options) => {
    urls.push(String(input));
    methods.push(options?.method ?? "GET");
    return new Response(body, init);
  };
}

const wire = {
  unit: "ms",
  balance_ms: 5_400_000,
  granted_ms: 7_200_000,
  used_ms: 1_800_000,
  outstanding_lease_ms: 60_000,
  sessions: [
    {
      business_session_id: "bs-1",
      generation: "g1",
      billed_ms: 1_800_000,
      settled_through: "2026-10-03T01:00:00Z",
      stop_reason: "entitlement_exhausted",
      finalized: true,
    },
    {
      business_session_id: "bs-2",
      generation: "g1",
      billed_ms: 5,
      settled_through: null,
      stop_reason: null,
      finalized: false,
    },
  ],
  last_adjustment: {
    reason_code: "support_credit",
    direction: "credit",
    amount_ms: 600_000,
    created_at: "2026-10-02T10:00:00Z",
  },
};

test("formatLiveCreditTime is exact h:mm:ss from milliseconds", () => {
  assert.equal(formatLiveCreditTime(0), "0:00:00");
  assert.equal(formatLiveCreditTime(999), "0:00:00.999");
  assert.equal(formatLiveCreditTime(1), "0:00:00.001");
  assert.equal(formatLiveCreditTime(1000), "0:00:01");
  assert.equal(formatLiveCreditTime(59_999), "0:00:59.999");
  assert.equal(formatLiveCreditTime(3_661_000), "1:01:01");
  assert.equal(formatLiveCreditTime(30 * 3_600_000 + 5_000), "30:00:05");
  assert.equal(formatLiveCreditTime(100 * 3_600_000), "100:00:00");
});

test("formatLiveCreditTime guards negative, NaN, fractional, infinite and null input", () => {
  for (const bad of [-1, Number.NaN, 1.5, Infinity, null, undefined, "5" as unknown as number])
    assert.equal(formatLiveCreditTime(bad), "—");
});

test("parseLiveCreditSummary keeps exact ms and nulls invalid fields", () => {
  const ok = parseLiveCreditSummary(wire);
  assert.equal(ok.balance_ms, 5_400_000);
  assert.equal(ok.sessions[0].stop_reason, "entitlement_exhausted");
  assert.equal(ok.sessions[1].settled_through, null);
  assert.equal(ok.sessions[1].stop_reason, null);
  assert.equal(ok.last_adjustment?.amount_ms, 600_000);
  const bad = parseLiveCreditSummary({
    ...wire,
    balance_ms: "x",
    used_ms: "9",
    granted_ms: null,
    sessions: null,
    last_adjustment: null,
  });
  assert.equal(bad.balance_ms, null);
  assert.equal(bad.used_ms, null);
  assert.equal(bad.granted_ms, null);
  assert.deepEqual(bad.sessions, []);
  assert.equal(bad.last_adjustment, null);
  assert.throws(() => parseLiveCreditSummary({ ...wire, unit: "credits" }));
  assert.throws(() => parseLiveCreditSummary(null));
});

test("getLiveCreditSummary reads the tenant route with GET and unwraps the envelope", async () => {
  reply(JSON.stringify({ success: true, data: wire }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
  const state = await client.getLiveCreditSummary("tenant 1");
  assert.equal(state.kind, "ready");
  assert.deepEqual(urls, ["http://livento.test/api/v1/workspaces/tenant%201/live-credits/summary"]);
  assert.deepEqual(methods, ["GET"]);
});

test("404, 503 and a non-JSON page are a quiet off state, never a throw", async () => {
  for (const status of [404, 503]) {
    reply(JSON.stringify({ success: false, error: { code: "X", message: "m" } }), {
      status,
      headers: { "content-type": "application/json" },
    });
    assert.deepEqual(await client.getLiveCreditSummary("t"), { kind: "off" });
  }
  reply("<html></html>", { status: 200, headers: { "content-type": "text/html" } });
  assert.deepEqual(await client.getLiveCreditSummary("t"), { kind: "off" });
});

test("a 500, a network failure and a bad shape are unavailable, not off", async () => {
  reply(JSON.stringify({ success: false, error: { code: "LIVE_CREDIT_INTERNAL_ERROR" } }), {
    status: 500,
    headers: { "content-type": "application/json" },
  });
  assert.deepEqual(await client.getLiveCreditSummary("t"), { kind: "unavailable" });
  globalThis.fetch = async () => {
    throw new TypeError("offline");
  };
  assert.deepEqual(await client.getLiveCreditSummary("t"), { kind: "unavailable" });
  reply(JSON.stringify({ unit: "credits" }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
  assert.deepEqual(await client.getLiveCreditSummary("t"), { kind: "unavailable" });
});

test("entitlement_exhausted comes only from the matching session record", () => {
  const ready: LiveCreditState = { kind: "ready", summary: parseLiveCreditSummary(wire) };
  assert.equal(entitlementExhausted(ready, "bs-1"), true);
  assert.equal(entitlementExhausted(ready, "bs-2"), false);
  assert.equal(entitlementExhausted(ready, "other"), false);
  assert.equal(entitlementExhausted(ready, ""), false);
  assert.equal(entitlementExhausted({ kind: "off" }, "bs-1"), false);
  // A record with no id must not match an empty selected id.
  const anon = parseLiveCreditSummary({
    ...wire,
    sessions: [{ stop_reason: "entitlement_exhausted" }],
  });
  assert.equal(entitlementExhausted({ kind: "ready", summary: anon }, ""), false);
  // A zero balance alone must not read as exhausted.
  const zero = parseLiveCreditSummary({ ...wire, balance_ms: 0, sessions: [] });
  assert.equal(entitlementExhausted({ kind: "ready", summary: zero }, "bs-1"), false);
});

test("403 is a distinct quiet forbidden state, not off", async () => {
  reply(JSON.stringify({ success: false, error: { code: "TENANT_ACCESS_DENIED", message: "m" } }), {
    status: 403,
    headers: { "content-type": "application/json" },
  });
  assert.deepEqual(await client.getLiveCreditSummary("t"), { kind: "forbidden" });
});

test("a negative balance is kept signed and shown exactly; other negatives stay invalid", () => {
  const s = parseLiveCreditSummary({ ...wire, balance_ms: -300_000, used_ms: -1, granted_ms: -2 });
  assert.equal(s.balance_ms, -300_000);
  assert.equal(s.used_ms, null);
  assert.equal(s.granted_ms, null);
  assert.equal(formatSignedLiveCreditTime(-300_000), "-0:05:00");
  assert.equal(formatSignedLiveCreditTime(-1), "-0:00:00.001");
  assert.equal(formatSignedLiveCreditTime(5_400_000), "1:30:00");
  assert.equal(formatSignedLiveCreditTime(0), "0:00:00");
  for (const bad of [Number.NaN, 1.5, null, undefined])
    assert.equal(formatSignedLiveCreditTime(bad), "—");
  assert.equal(formatLiveCreditTime(-300_000), "—");
});

test("data read for tenant A never shows for tenant B after a workspace switch", () => {
  const ready: LiveCreditState = { kind: "ready", summary: parseLiveCreditSummary(wire) };
  const entry = { tenantID: "A", state: ready };
  assert.equal(liveCreditForTenant(entry, "A"), ready);
  assert.deepEqual(liveCreditForTenant(entry, "B"), { kind: "loading" });
  assert.deepEqual(liveCreditForTenant(null, "A"), { kind: "loading" });
  // The stop notice built from the switched-to view must not use A's sessions.
  assert.equal(entitlementExhausted(liveCreditForTenant(entry, "B"), "bs-1"), false);
});

function fakeTimers() {
  const timers = new Map<number, () => void>();
  let next = 1;
  return {
    timers,
    setTimer: (fn: () => void) => {
      timers.set(next, fn);
      return next++;
    },
    clearTimer: (id: unknown) => void timers.delete(id as number),
    fire: () => [...timers.values()].forEach((fn) => fn()),
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("reads once, then on every interval tick, and stops on stop()", async () => {
  const t = fakeTimers();
  let reads = 0;
  const seen: string[] = [];
  const stop = startLiveCreditReads({
    read: async () => (reads++, { kind: "unavailable" }),
    onState: (s) => seen.push(s.kind),
    intervalMs: 20_000,
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });
  await flush();
  assert.equal(reads, 1);
  t.fire();
  await flush();
  assert.equal(reads, 2);
  stop();
  assert.equal(t.timers.size, 0, "interval cleared");
  t.fire();
  await flush();
  assert.equal(reads, 2);
  assert.deepEqual(seen, ["unavailable", "unavailable"]);
});

test("a single read has no interval; focus signals trigger a refresh", async () => {
  const t = fakeTimers();
  let reads = 0;
  let refresh = () => {};
  let unlistened = false;
  const stop = startLiveCreditReads({
    read: async () => (reads++, { kind: "unavailable" }),
    onState: () => {},
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
    listen: (r) => {
      refresh = r;
      return () => {
        unlistened = true;
      };
    },
  });
  await flush();
  assert.equal(t.timers.size, 0);
  refresh();
  await flush();
  assert.equal(reads, 2);
  stop();
  assert.equal(unlistened, true);
});

test("never overlaps requests and ignores a response that lands after stop()", async () => {
  const t = fakeTimers();
  let reads = 0;
  let release: (s: LiveCreditState) => void = () => {};
  const seen: string[] = [];
  const stop = startLiveCreditReads({
    read: () => (reads++, new Promise<LiveCreditState>((resolve) => (release = resolve))),
    onState: (s) => seen.push(s.kind),
    intervalMs: 1,
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });
  t.fire();
  t.fire();
  assert.equal(reads, 1, "no second request while one is in flight");
  stop();
  release({ kind: "ready", summary: parseLiveCreditSummary(wire) });
  await flush();
  assert.deepEqual(seen, [], "late response after stop is dropped");
});

test("the interval stops itself once the API says off or forbidden", async () => {
  for (const kind of ["off", "forbidden"] as const) {
    const t = fakeTimers();
    startLiveCreditReads({
      read: async () => ({ kind }),
      onState: () => {},
      intervalMs: 20_000,
      setTimer: t.setTimer,
      clearTimer: t.clearTimer,
    });
    await flush();
    assert.equal(t.timers.size, 0, kind);
  }
});

test("unexpected balance reader rejection is unavailable and can retry", async () => {
  const t = fakeTimers();
  const seen: string[] = [];
  let count = 0;
  const stop = startLiveCreditReads({
    read: async () => {
      if (count++ === 0) throw new Error("offline");
      return { kind: "off" };
    },
    onState: (s) => seen.push(s.kind),
    intervalMs: 15000,
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  });
  await flush();
  assert.deepEqual(seen, ["unavailable"]);
  t.fire();
  await flush();
  assert.deepEqual(seen, ["unavailable", "off"]);
  stop();
});

test("prepare rejections map by API code to Vietnamese copy", () => {
  assert.match(typedErrorMessage("ENTITLEMENT_EXHAUSTED") || "", /hết phút live/);
  assert.match(typedErrorMessage("PREPARE_LIMIT_REACHED") || "", /3 phiên/);
});

test("script and product error codes override English server messages", async () => {
  for (const [code, message] of [
    ["VALIDATION_FAILED", "Thông tin gửi lên chưa hợp lệ. Kiểm tra lại rồi thử lại."],
    [
      "AI_RUNTIME_INVALID_STATE",
      "Thao tác này chưa làm được ở trạng thái hiện tại. Tải lại trang rồi thử lại.",
    ],
    ["PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm. Hãy lưu sản phẩm trước rồi thử lại."],
    [
      "INTAKE_BUSY_TRY_AGAIN",
      "Hệ thống đang tách thông tin của sản phẩm này. Đợi một lát rồi thử lại.",
    ],
  ]) {
    assert.equal(typedErrorMessage(code), message);
    assert.equal(typedErrorMessage(code, "English server detail"), message);
    assert.equal(typedErrorMessage(code, ""), message);
    for (const status of [400, 200]) {
      reply(JSON.stringify({ success: false, error: { code, message: "English server detail" } }), {
        status,
        headers: { "content-type": "application/json" },
      });
      await assert.rejects(client.getProduct("t", "p"), (error: Error) => {
        assert.equal(error.message, message);
        return true;
      });
      for (const serverMessage of [
        "Vui lòng kiểm tra lại thông tin phiên phát.",
        "Vui lòng kiểm tra lại thông tin phiên phát.".normalize("NFD"),
        "Đ",
        "Ư",
        "ấ",
        "â",
        "ă",
        "ê",
        "ô",
      ]) {
        assert.equal(typedErrorMessage(code, serverMessage), serverMessage);
        reply(JSON.stringify({ success: false, error: { code, message: serverMessage } }), {
          status,
          headers: { "content-type": "application/json" },
        });
        await assert.rejects(client.getProduct("t", "p"), (error: Error) => {
          assert.equal(error.message, serverMessage);
          return true;
        });
      }
    }
  }
});
