import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  OpsApiError,
  changeAdminPassword,
  changeTtsEndpoint,
  clearTtsEndpoint,
  parseTtsEndpoint,
  readTtsEndpoint,
  ttsAddressProblem,
  forceEndLiveSession,
  opsErrorMessage,
  parseLiveSessions,
  passwordProblem,
  readLiveSessions,
} from "../src/features/platform-admin/opsApi.ts";

const token = () =>
  `h.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator",
      exp: Date.now() / 1000 + 600,
    }),
  ).toString("base64url")}.s`;
const source = (name: string) =>
  readFileSync(resolve(process.cwd(), "src/features/platform-admin", name), "utf8");

const tenant = "2734ae9b-656b-4f77-85cc-9839124fc161";
const session = "163a26e8-0000-4000-8000-000000000001";
const row = (patch: Record<string, unknown> = {}) => ({
  id: session,
  tenant_id: tenant,
  title: "Live thử",
  status: "live",
  created_at: "2026-10-27T01:00:00Z",
  updated_at: "2026-10-27T01:05:00Z",
  ...patch,
});

test("live session list parser is strict", () => {
  assert.equal(parseLiveSessions({ sessions: [row()] }).length, 1);
  assert.deepEqual(parseLiveSessions({ sessions: [] }), []);
  for (const bad of [
    null,
    [],
    { sessions: {} },
    { sessions: [], extra: 1 },
    { sessions: [row({ status: "ended" })] },
    { sessions: [row({ id: "nope" })] },
    { sessions: [row({ tenant_id: "nope" })] },
    { sessions: [row({ updated_at: "yesterday" })] },
    { sessions: [row({ extra: 1 })] },
    { sessions: Array.from({ length: 101 }, () => row()) },
  ])
    assert.throws(() => parseLiveSessions(bad), /INVALID_LIVE_SESSIONS/);
});

test("password rules match the server and never accept weak or mismatched input", () => {
  assert.match(passwordProblem("", "a long enough one", "a long enough one"), /hiện tại/);
  assert.match(passwordProblem("old", "short", "short"), /ít nhất 10/);
  assert.match(passwordProblem("old", "x".repeat(73), "x".repeat(73)), /quá dài/);
  assert.match(passwordProblem("same password!", "same password!", "same password!"), /khác/);
  assert.match(passwordProblem("old", "aaaaaaaaaaaa", "aaaaaaaaaaaa"), /lặp/);
  assert.match(passwordProblem("old", "a long enough one", "a long enough two"), /chưa giống/);
  assert.equal(passwordProblem("old", "a long enough one", "a long enough one"), "");
  // 72 bytes is the bcrypt limit: multibyte characters count by bytes.
  assert.match(passwordProblem("old", "ế".repeat(25), "ế".repeat(25)), /quá dài/);
});

test("ops client sends the operator token, bodies only on POST, and never sends secrets in the URL", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  let reply: () => Response = () => Response.json({ sessions: [row()] });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return reply();
  }) as typeof fetch;
  const signal = new AbortController().signal;
  try {
    assert.equal((await readLiveSessions(token(), signal)).length, 1);
    assert.equal(calls[0].init.method, "GET");
    assert.equal(calls[0].init.body, undefined);
    assert.ok(calls[0].url.endsWith("/platform-admin/live-sessions"));
    assert.equal(calls[0].init.credentials, "omit");

    reply = () => Response.json({ id: session, status: "ending" });
    assert.equal(
      await forceEndLiveSession(token(), { id: session, tenant_id: tenant }, "treo", signal),
      "ending",
    );
    assert.ok(
      calls[1].url.endsWith(`/platform-admin/live-sessions/${tenant}/${session}/force-end`),
    );
    assert.deepEqual(JSON.parse(String(calls[1].init.body)), { reason: "treo" });

    reply = () => Response.json({ id: tenant, status: "ending" });
    await assert.rejects(
      forceEndLiveSession(token(), { id: session, tenant_id: tenant }, "treo", signal),
      /MISMATCHED_RESPONSE_SCOPE/,
    );
    await assert.rejects(
      forceEndLiveSession(token(), { id: "nope", tenant_id: tenant }, "treo", signal),
      /INVALID_LIVE_SESSION_ID/,
    );

    reply = () => Response.json({ changed: true });
    await changeAdminPassword(token(), "old password!", "new password!!", signal);
    const sent = calls[calls.length - 1];
    assert.ok(sent.url.endsWith("/platform-admin/password"));
    assert.ok(!sent.url.includes("password="));
    assert.deepEqual(JSON.parse(String(sent.init.body)), {
      current_password: "old password!",
      new_password: "new password!!",
    });
    reply = () => Response.json({ changed: false });
    await assert.rejects(
      changeAdminPassword(token(), "a", "b", signal),
      /MISMATCHED_RESPONSE_SCOPE/,
    );

    const before = calls.length;
    await assert.rejects(
      readLiveSessions("not-a-token", signal),
      (e: unknown) => e instanceof OpsApiError && e.status === 403,
    );
    assert.equal(calls.length, before, "a non-operator token must never reach the network");
  } finally {
    globalThis.fetch = original;
  }
});

test("server errors map to plain Vietnamese and hide raw bodies", async () => {
  const original = globalThis.fetch;
  const signal = new AbortController().signal;
  const failWith = (status: number, code: string) => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: { code, message: "internal detail" } }), {
        status,
      })) as typeof fetch;
  };
  try {
    failWith(403, "PASSWORD_CURRENT_WRONG");
    await assert.rejects(changeAdminPassword(token(), "x", "y", signal), (e: unknown) => {
      assert.match(opsErrorMessage(e), /chưa đúng/);
      assert.ok(!opsErrorMessage(e).includes("internal detail"));
      return true;
    });
    failWith(409, "LIVE_SESSION_ALREADY_ENDED");
    await assert.rejects(
      forceEndLiveSession(token(), { id: session, tenant_id: tenant }, "treo", signal),
      (e: unknown) => /đã kết thúc/.test(opsErrorMessage(e)),
    );
    failWith(409, "LIVE_SESSION_STILL_RUNNING");
    await assert.rejects(
      forceEndLiveSession(token(), { id: session, tenant_id: tenant }, "treo", signal),
      (e: unknown) => /vẫn đang chạy thật/.test(opsErrorMessage(e)),
    );
  } finally {
    globalThis.fetch = original;
  }
  assert.match(opsErrorMessage(new OpsApiError(404)), /chưa được bật/);
  assert.match(opsErrorMessage(new OpsApiError(429)), /một phút/);
  assert.match(opsErrorMessage(new OpsApiError(0)), /mạng/);
  assert.match(opsErrorMessage(new Error("boom")), /mạng/);
});

test("menu lists both new entries once and the views confirm before ending a session", () => {
  const nav = source("AdminNavigation.tsx");
  for (const id of ["live-sessions", "account", "tts-endpoint"]) {
    assert.equal(nav.split(`["${id}", `).length - 1, 1, `${id} must be one menu item`);
    const groups = nav.slice(
      nav.indexOf("export const adminNavigationGroups"),
      nav.indexOf("] as const;", nav.indexOf("export const adminNavigationGroups")),
    );
    assert.equal(groups.split(`"${id}"`).length - 1, 1, `${id} must be in exactly one menu group`);
  }
  const dashboard = source("PlatformAdminDashboard.tsx");
  assert.match(dashboard, /activeView === "live-sessions"/);
  assert.match(dashboard, /activeView === "account"/);
  assert.match(dashboard, /activeView === "tts-endpoint"/);
  const view = source("views/LiveSessionsView.tsx");
  assert.match(view, /role="alertdialog"/);
  assert.match(view, /Xác nhận kết thúc/);
  assert.match(view, /không hoàn tác/);
  const account = source("views/AdminAccountView.tsx");
  assert.match(account, /type="password"/g);
  assert.ok(!/localStorage|sessionStorage/.test(account), "passwords must stay in component state");
});

const tts = (patch: Record<string, unknown> = {}) => ({
  base_url: "http://203.0.113.9:52226",
  source: "override",
  env_base_url: "http://203.0.113.1:1",
  updated_by: "operator",
  updated_at: "2026-10-28T01:00:00+00:00",
  reachable: true,
  ...patch,
});

test("TTS endpoint parser is strict", () => {
  assert.equal(parseTtsEndpoint(tts()).source, "override");
  assert.equal(
    parseTtsEndpoint(tts({ source: "env", updated_by: null, updated_at: null })).source,
    "env",
  );
  for (const bad of [
    null,
    [],
    tts({ extra: 1 }),
    tts({ base_url: "" }),
    tts({ base_url: "x".repeat(201) }),
    tts({ source: "other" }),
    tts({ reachable: "yes" }),
    tts({ updated_at: "yesterday" }),
    tts({ updated_by: 5 }),
  ])
    assert.throws(() => parseTtsEndpoint(bad), /INVALID_TTS_ENDPOINT/);
});

test("TTS address check accepts http(s)://host:port only", () => {
  assert.equal(ttsAddressProblem("http://203.0.113.9:52226"), "");
  assert.equal(ttsAddressProblem(" https://gpu.example.com "), "");
  for (const bad of [
    "",
    "203.0.113.9:1",
    "ftp://x",
    "http://x/path",
    "http://u@x",
    "http://a b",
    `http://${"a".repeat(200)}`,
  ])
    assert.notEqual(ttsAddressProblem(bad), "", bad);
});

test("TTS endpoint client uses GET, PUT with a body and DELETE without one", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return Response.json(tts());
  }) as typeof fetch;
  const signal = new AbortController().signal;
  try {
    assert.equal((await readTtsEndpoint(token(), signal)).reachable, true);
    await changeTtsEndpoint(token(), " http://203.0.113.9:52226 ", signal);
    await clearTtsEndpoint(token(), signal);
  } finally {
    globalThis.fetch = original;
  }
  assert.deepEqual(
    calls.map((c) => c.init.method),
    ["GET", "PUT", "DELETE"],
  );
  assert.ok(calls.every((c) => c.url.endsWith("/platform-admin/tts-endpoint")));
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), {
    base_url: "http://203.0.113.9:52226",
  });
  assert.equal(calls[0].init.body, undefined);
  assert.equal(calls[2].init.body, undefined);
});

test("TTS errors have plain messages and the view confirms before changing", () => {
  assert.match(opsErrorMessage(new OpsApiError(422, "TTS_ENDPOINT_UNREACHABLE")), /không trả lời/);
  assert.match(opsErrorMessage(new OpsApiError(422, "TTS_ENDPOINT_INVALID")), /IP:cổng/);
  assert.match(opsErrorMessage(new OpsApiError(503, "TTS_ENDPOINT_UNAVAILABLE")), /Runtime/);
  const view = source("views/TtsEndpointView.tsx");
  assert.match(view, /role="alertdialog"/);
  assert.match(view, /Xác nhận đổi/);
  assert.match(view, /tabIndex=\{-1\}/);
  assert.match(view, /dialog\.current\?\.focus\(\)/);
  assert.match(view, /opener\.current\.focus\(\)/);
  assert.ok(!/localStorage|sessionStorage/.test(view));
});
