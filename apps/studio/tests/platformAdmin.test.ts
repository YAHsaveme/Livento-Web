import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  hasPlatformClaim,
  isPlatformToken,
  platformSession,
} from "../src/features/platform-admin/session";
import {
  metricValue,
  parseDashboard,
  queryString,
  type CostInput,
  type Dashboard,
  type Metric,
} from "../src/features/platform-admin/contracts";
import {
  PlatformReadError,
  loginPlatformAdmin,
  readDashboard,
} from "../src/features/platform-admin/client";
import { readFileSync } from "node:fs";
import { LiventoApi, api } from "../src/api";
import { customerApi } from "../src/customer/api";
import { executeRuntimeOperation } from "../src/features/runtime-operations/client";

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;
function jwt(claims: Record<string, unknown> = {}) {
  return `header.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 600,
      ...claims,
    }),
  ).toString("base64url")}.signature`;
}
const query = { from: "2026-10-05T00:00:00Z", to: "2026-10-06T00:00:00Z", limit: 25, offset: 0 };
const known: Metric = {
  id: "live_sessions_now",
  category: "operations",
  availability: "available",
  value: 0,
  unit: "count",
  reason: null,
};
const costInputs: CostInput[] = (
  [
    ["lemonslice_over_cap", 0],
    ["llm", 0.02],
    ["gpu", null],
    ["livekit", null],
  ] as const
).map(([provider, value]) => ({
  provider,
  availability: value === null ? "unknown" : "available",
  value,
  unit: "USD/minute",
  provenance: "configured_estimate",
  reason:
    value === null
      ? "cost_input_not_configured"
      : "operator_configured_estimate_not_observed_spend",
}));
const dashboard: Dashboard = {
  generated_at: query.to,
  measurement_scope: "local",
  window: query,
  metrics: [known],
  cost_inputs: costInputs,
  merchants: { items: [], limit: 25, offset: 0, has_more: false },
};
beforeEach(() => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) || null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  globalThis.window = {
    atob: globalThis.atob,
    localStorage: storage,
    sessionStorage: storage,
    location: {
      pathname: "/quan-tri-he-thong",
      search: "",
      hash: "",
      assign: () => assert.fail("must not redirect to merchant login"),
    },
  } as unknown as Window & typeof globalThis;
  platformSession.set("");
});
afterEach(() => {
  globalThis.window = originalWindow;
  globalThis.fetch = originalFetch;
});

test("platform gate cannot be inferred from any merchant role and checks token type, audience, issuer and expiry", () => {
  assert.equal(hasPlatformClaim(jwt()), true);
  // golang-jwt/v5 ClaimStrings emits an array for the real operator CLI token.
  assert.equal(hasPlatformClaim(jwt({ aud: ["livento-platform-admin-api"] })), true);
  assert.equal(hasPlatformClaim(jwt({ aud: ["livento-api"] })), false);
  assert.equal(hasPlatformClaim(jwt({ aud: ["livento-platform-admin-api", 42] })), false);
  for (const role of ["owner", "admin", "content", "operator", "moderator", "viewer", "member"])
    assert.equal(hasPlatformClaim(jwt({ role, token_type: "access" })), false);
  for (const claims of [
    { token_type: "access" },
    { role: "owner" },
    { aud: "livento-api" },
    { iss: "livento" },
    { sub: "" },
    { exp: 0 },
  ])
    assert.equal(hasPlatformClaim(jwt(claims)), false);
  assert.equal(hasPlatformClaim("bad"), false);
  assert.equal(isPlatformToken(jwt({ role: "owner" })), true);
});
test("operator identity observable is stored apart from merchant credentials and clears on logout", () => {
  let changes = 0;
  const unsubscribe = platformSession.subscribe(() => changes++);
  platformSession.set(jwt());
  assert.equal(
    platformSession.read(),
    window.sessionStorage.getItem("livento.platform_admin.access_token"),
  );
  assert.equal(window.sessionStorage.getItem("livento.access_token"), null);
  platformSession.set("");
  assert.equal(platformSession.read(), "");
  assert.equal(window.sessionStorage.getItem("livento.platform_admin.access_token"), null);
  assert.equal(changes, 2);
  unsubscribe();
});
test("unknown and unsupported cannot become a zero while measured zero remains visible", () => {
  assert.equal(metricValue(known), "0");
  assert.equal(metricValue({ ...known, availability: "unknown", value: null }), "Chưa có dữ liệu");
  assert.equal(metricValue({ ...known, availability: "unsupported", value: null }), "Chưa có dữ liệu");
  assert.equal(parseDashboard(dashboard).metrics[0].value, 0);
  for (const metric of [
    { ...known, availability: "unknown", value: 0 },
    { ...known, availability: "available", value: null },
    { ...known, value: Infinity },
    { ...known, value: -1 },
    { ...known, value: 0.5 },
  ])
    assert.throws(() => parseDashboard({ ...dashboard, metrics: [metric] }));
  assert.throws(() => parseDashboard({ ...dashboard, measurement_scope: "assumed_real" }));
  assert.equal(
    parseDashboard({
      ...dashboard,
      metrics: [
        {
          ...known,
          id: "live_credit_minutes_used",
          category: "money",
          unit: "minutes",
          value: -0.5,
        },
      ],
    }).metrics[0].value,
    -0.5,
  );
});
test("time windows and pagination stay bounded before any network call", () => {
  assert.match(queryString(query), /limit=25&offset=0/);
  for (const change of [
    { limit: 0 },
    { limit: 101 },
    { limit: 1.5 },
    { offset: -1 },
    { offset: 10001 },
    { from: query.to },
    { from: "bad" },
    { from: "2026-08-01T00:00:00Z" },
  ])
    assert.throws(() => queryString({ ...query, ...change }));
});
test("admin reads use frozen separate bearer, no cookies, no demo fallback, and propagate cancellation", async () => {
  const token = jwt();
  const controller = new AbortController();
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), /^\/api\/v1\/platform-admin\/dashboard\?/);
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}`);
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.cache, "no-store");
    assert.equal(options?.signal, controller.signal);
    return Response.json(dashboard);
  };
  assert.deepEqual(await readDashboard(token, query, controller.signal), dashboard);
  globalThis.fetch = async () =>
    Response.json({ ...dashboard, merchants: { ...dashboard.merchants, offset: 25 } });
  await assert.rejects(readDashboard(token, query, controller.signal), /MISMATCHED_RESPONSE_SCOPE/);
  globalThis.fetch = async () =>
    Response.json({ error: { message: "private secret" } }, { status: 403 });
  await assert.rejects(
    readDashboard(token, query, controller.signal),
    (error) =>
      error instanceof PlatformReadError &&
      error.status === 403 &&
      !error.message.includes("secret"),
  );
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new DOMException("aborted", "AbortError");
  };
  await assert.rejects(readDashboard(jwt({ role: "owner" }), query, controller.signal));
  assert.equal(calls, 0);
  await assert.rejects(readDashboard(token, query, controller.signal), { name: "AbortError" });
});
test("misplaced platform token has no merchant read or write path", async () => {
  const client = new LiventoApi();
  client.setTokens({ access_token: jwt(), refresh_token: "", expires_in: 600 });
  globalThis.fetch = async () => assert.fail("admin must never query or write merchant APIs");
  await assert.rejects(client.request("/tenants/workspaces", {}), { status: 403 });
  await assert.rejects(client.request("/workspaces/a/streams", { method: "POST", body: {} }), {
    status: 403,
  });
  client.clearTokens();
});
test("cost inputs are exactly four configured estimates; zero is configured, unknown stays null", () => {
  const parsed = parseDashboard(dashboard);
  assert.equal(parsed.cost_inputs[0].value, 0);
  assert.equal(parsed.cost_inputs[0].availability, "available");
  assert.equal(parsed.cost_inputs[2].value, null);
  const bad = (items: unknown[]) =>
    assert.throws(() => parseDashboard({ ...dashboard, cost_inputs: items }));
  bad(costInputs.slice(0, 3));
  bad([...costInputs, costInputs[0]]);
  bad([costInputs[0], costInputs[0], costInputs[1], costInputs[2]]);
  bad([{ ...costInputs[0], value: -1 }, ...costInputs.slice(1)]);
  bad([{ ...costInputs[0], value: Infinity }, ...costInputs.slice(1)]);
  bad([{ ...costInputs[0], value: null }, ...costInputs.slice(1)]);
  bad([{ ...costInputs[2], value: 0 }, ...costInputs.slice(0, 2), costInputs[3]]);
  bad([{ ...costInputs[0], unit: "USD" }, ...costInputs.slice(1)]);
  bad([{ ...costInputs[0], provenance: "observed" }, ...costInputs.slice(1)]);
  bad([{ ...costInputs[0], reason: "cost_input_not_configured" }, ...costInputs.slice(1)]);
  bad([{ ...costInputs[0], provider: "other" }, ...costInputs.slice(1)]);
  assert.throws(() => parseDashboard({ ...dashboard, cost_inputs: undefined }));
});

// Real authenticated API outputs, emitted by PostgreSQL tests in docs/testdata; never hand-edited.
const golden = (name: string): unknown =>
  JSON.parse(
    readFileSync(`${process.cwd()}/tests/fixtures/platform-admin-${name}.golden.json`, "utf8"),
  );
test("real API dashboard fixture parses unchanged, including configured cost estimates", () => {
  const raw = golden("dashboard") as Dashboard;
  const parsed = parseDashboard(raw);
  assert.deepEqual(parsed, raw);
  assert.deepEqual(
    parsed.cost_inputs.map((item) => [item.provider, item.availability, item.value]),
    [
      ["lemonslice_over_cap", "available", 0],
      ["llm", "available", 0.0125],
      ["gpu", "unknown", null],
      ["livekit", "unknown", null],
    ],
  );
  assert.equal(parsed.metrics.find((item) => item.id === "margin")?.availability, "unknown");
  assert.equal(
    queryString({
      ...parsed.window,
      limit: parsed.merchants.limit,
      offset: parsed.merchants.offset,
    }).includes("limit=1"),
    true,
  );
});
test("decoded real issuer claims are accepted by the presentation gate and nothing weaker is", () => {
  const claims = golden("claims") as Record<string, unknown> & { nbf: number; exp: number };
  const token = `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.signature`;
  assert.equal(hasPlatformClaim(token, claims.nbf * 1000 + 1000), true);
  assert.equal(hasPlatformClaim(token, claims.exp * 1000), false);
  for (const change of [
    { token_type: "access" },
    { role: "owner" },
    { iss: "livento-api" },
    { aud: ["livento-api"] },
  ]) {
    const bad = `h.${Buffer.from(JSON.stringify({ ...claims, ...change })).toString("base64url")}.s`;
    assert.equal(hasPlatformClaim(bad, claims.nbf * 1000 + 1000), false);
  }
});

test("business real-handler fixture preserves configuration estimates and all-merchant top five", () => {
  const raw = golden("business") as Dashboard;
  const parsed = parseDashboard(raw);
  assert.deepEqual(parsed, raw);
  assert.equal(parsed.metrics.find((item) => item.id === "estimated_margin")?.value, 186);
  assert.equal(parsed.metrics.find((item) => item.id === "low_balance_merchant_share")?.value, 50);
  assert.equal(parsed.metrics.find((item) => item.id === "orders")?.availability, "unsupported");
  assert.equal(parsed.business_top_merchants?.length, 5);
  assert.equal(parsed.business_top_merchants?.[0].minutes, 60);
  assert.equal(parsed.business_top_merchants?.[4].minutes, 20);
  for (const id of ["estimated_margin", "credit_adjusted_minutes"]) {
    const negative = {
      ...known,
      id,
      category: "business",
      unit: id === "estimated_margin" ? "USD" : "minutes",
      value: -2,
    };
    assert.equal(parseDashboard({ ...raw, metrics: [negative] }).metrics[0].value, -2);
    assert.throws(() => parseDashboard({ ...raw, metrics: [{ ...negative, value: Infinity }] }));
  }
  const unset = {
    ...known,
    id: "estimated_margin",
    category: "business",
    unit: "USD",
    availability: "unknown",
    value: null,
  };
  assert.equal(
    metricValue(parseDashboard({ ...raw, metrics: [unset] }).metrics[0]),
    "Chưa có dữ liệu",
  );
  assert.throws(() => parseDashboard({ ...raw, metrics: [{ ...unset, value: 0 }] }));
  const leaders = raw.business_top_merchants!;
  for (const bad of [
    null,
    [...leaders, leaders[0]],
    [leaders[0], leaders[0]],
    [{ ...leaders[0], minutes: -1 }],
    [{ ...leaders[0], minutes: Infinity }],
    [{ ...leaders[0], merchant_id: "private-name" }],
  ]) {
    assert.throws(() => parseDashboard({ ...raw, business_top_merchants: bad }));
  }
  // Additive API field: an older payload without business metrics remains valid.
  assert.deepEqual(parseDashboard(dashboard), dashboard);
});

test("platform credential misplaced via api.setTokens is never forwarded by any merchant fetch path", async () => {
  const token = jwt();
  api.setTokens({ access_token: token, refresh_token: "", expires_in: 600 });
  const seen: string[] = [];
  globalThis.fetch = (async (url: unknown, options?: RequestInit) => {
    seen.push(`${new Headers(options?.headers).get("Authorization") || ""}|${String(url)}`);
    return Response.json({ error: { message: "x" } }, { status: 401 });
  }) as typeof fetch;
  assert.equal(api.token, "");
  assert.equal(api.userID, "");
  await customerApi.createCheckout("workspace-a", "plan").catch(() => undefined);
  await executeRuntimeOperation({} as never, new AbortController().signal).catch(() => undefined);
  await api.request("/tenants/workspaces", {}).catch(() => undefined);
  assert.equal(
    seen.some((entry) => entry.includes(token) || entry.startsWith("Bearer header.")),
    false,
    seen.join(" ; "),
  );
  api.clearTokens();
});

test("operator login posts email/password without cookies and only accepts an operator token", async () => {
  const token = jwt();
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "/api/v1/platform-admin/login");
    assert.equal(options?.method, "POST");
    assert.equal(options?.credentials, "omit");
    assert.deepEqual(JSON.parse(String(options?.body)), { email: "a@b.c", password: "pw" });
    return Response.json({ access_token: token });
  };
  assert.equal(await loginPlatformAdmin("a@b.c", "pw"), token);
  globalThis.fetch = async () => Response.json({ access_token: jwt({ role: "owner" }) });
  await assert.rejects(
    loginPlatformAdmin("a@b.c", "pw"),
    (e) => e instanceof PlatformReadError && e.status === 502,
  );
  globalThis.fetch = async () => Response.json({ error: {} }, { status: 401 });
  await assert.rejects(
    loginPlatformAdmin("a@b.c", "bad"),
    (e) => e instanceof PlatformReadError && e.status === 401,
  );
});
