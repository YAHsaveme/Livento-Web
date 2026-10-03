import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { LiventoApi } from "../src/api";
import {
  entitlementExhausted,
  formatLiveCreditTime,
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
    balance_ms: -5,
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

test("404, 503, 403 and a non-JSON page are a quiet off state, never a throw", async () => {
  for (const status of [404, 503, 403]) {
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
