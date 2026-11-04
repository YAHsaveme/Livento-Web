import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { api } from "../src/api";
import { CustomerApi } from "../src/customer/api";
import { CHECKOUT_KEY_TTL_MS, forgetCheckoutOrder } from "../src/customer/checkoutAttempt";
import {
  isLegacyCapabilitiesError,
  isTrustedLegacyCheckoutSession,
} from "../src/customer/checkoutProvider";

test("new payment frontend with old API uses only 404/405 legacy PayOS checkout", async () => {
  for (const status of [404, 405]) {
    const calls: { url: string; body: unknown }[] = [];
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
      if (String(url).endsWith("/capabilities"))
        return Response.json({ success: false, error: { code: "NOT_FOUND" } }, { status });
      return Response.json({
        provider: "payos",
        order_id: "legacy-order",
        checkout_url: "https://pay.payos.vn/legacy",
      });
    };
    const customer = new CustomerApi();
    let legacy = false;
    try {
      await customer.getPaymentCapabilities();
    } catch (error) {
      legacy = isLegacyCapabilitiesError(error);
    }
    assert.equal(legacy, true);
    assert.equal(
      isTrustedLegacyCheckoutSession(
        await customer.createCheckout("tenant-b", "server-plan", "payos"),
      ),
      true,
    );
    assert.deepEqual(calls[1].body, { plan_code: "server-plan", provider: "payos" });
  }
});

test("5xx, malformed success and explicit disabled capabilities never opt into legacy", async () => {
  const customer = new CustomerApi();
  for (const response of [
    Response.json({}, { status: 503 }),
    Response.json({ success: true, data: {} }),
  ]) {
    globalThis.fetch = async () => response.clone();
    await assert.rejects(
      customer.getPaymentCapabilities(),
      (error) => !isLegacyCapabilitiesError(error),
    );
  }
  globalThis.fetch = async () =>
    Response.json({
      version: 1,
      observed_at: "2026-11-04T00:00:00Z",
      default_provider: null,
      checkout_enabled: false,
      providers: [],
    });
  assert.equal((await customer.getPaymentCapabilities()).checkout_enabled, false);
});

test("PLAN_CHANGED preserves the pending idempotency key for an explicit retry", async () => {
  const keys: string[] = [];
  globalThis.fetch = async (_url, init) => {
    keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
    return keys.length === 1
      ? Response.json({ success: false, error: { code: "PLAN_CHANGED" } }, { status: 409 })
      : Response.json({ provider: "payos", order_id: "pending-order" });
  };
  const customer = new CustomerApi();
  await assert.rejects(customer.createCheckout("tenant-b", "server-plan", "payos"));
  await customer.createCheckout("tenant-b", "server-plan", "payos");
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
});

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;
beforeEach(() => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) || null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    get length() {
      return values.size;
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    names: () => [...values.keys()],
  };
  globalThis.window = {
    localStorage: storage,
    sessionStorage: storage,
    atob: globalThis.atob,
    location: { pathname: "/thanh-toan", origin: "http://web.test", search: "" },
  } as unknown as Window & typeof globalThis;
});
afterEach(() => {
  globalThis.window = originalWindow;
  globalThis.fetch = originalFetch;
});

test("lost checkout response retries the same tenant and pack with the same key across client reloads", async () => {
  const calls: { url: string; key: string | null }[] = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), key: new Headers(init?.headers).get("Idempotency-Key") });
    if (calls.length === 1) throw new TypeError("response lost after order creation");
    return Response.json({
      provider: "payos",
      order_id: "order-1",
      checkout_url: "https://pay.payos.vn/order-1",
    });
  };
  await assert.rejects(
    new CustomerApi().createCheckout("tenant-b", "topup_60", "payos"),
    /response lost/,
  );
  await new CustomerApi().createCheckout("tenant-b", "topup_60", "payos");
  assert.ok(calls.every((call) => call.url.endsWith("/workspaces/tenant-b/billing/checkout")));
  assert.equal(calls[0].key, calls[1].key);
  await new CustomerApi().createCheckout("tenant-a", "topup_60", "payos");
  await new CustomerApi().createCheckout("tenant-b", "topup_120", "payos");
  assert.notEqual(calls[2].key, calls[0].key);
  assert.notEqual(calls[3].key, calls[0].key);
});

test("a dead key (API 400) rotates immediately, once; unknown outcome keeps the key; fresh starts a new intention", async () => {
  const keys: string[] = [];
  let mode: "ok" | "dead" | "lost" = "lost";
  globalThis.fetch = async (_url, init) => {
    const key = new Headers(init?.headers).get("Idempotency-Key") || "";
    keys.push(key);
    if (mode === "lost") throw new TypeError("network");
    if (mode === "dead" && key === keys[0])
      return Response.json({ success: false, error: { code: "BAD_REQUEST" } }, { status: 400 });
    return Response.json({ provider: "payos", order_id: "order-1" });
  };
  const customer = new CustomerApi();
  await assert.rejects(customer.createCheckout("tenant-b", "topup_60", "payos"));
  await assert.rejects(customer.createCheckout("tenant-b", "topup_60", "payos"));
  assert.equal(keys[0], keys[1], "lost response keeps the key (no duplicate order)");
  mode = "dead";
  await customer.createCheckout("tenant-b", "topup_60", "payos");
  assert.equal(keys.length, 4);
  assert.equal(keys[2], keys[0]);
  assert.notEqual(keys[3], keys[0], "the key the API rejected is replaced at once, one retry");
  mode = "ok";
  await customer.createCheckout("tenant-b", "topup_60", "payos", true);
  assert.notEqual(keys[4], keys[3], "an entry point starts a new purchase intention");
});

test("a key past the 10 minute TTL, or an attempt without createdAt, is never reused", async () => {
  const keys: string[] = [];
  globalThis.fetch = async (_url, init) => {
    keys.push(new Headers(init?.headers).get("Idempotency-Key") || "");
    return Response.json({ provider: "payos", order_id: "order-1" });
  };
  const customer = new CustomerApi();
  await customer.createCheckout("tenant-b", "topup_60", "payos");
  await customer.createCheckout("tenant-b", "topup_60", "payos");
  assert.equal(keys[0], keys[1]);
  const realNow = Date.now;
  Date.now = () => realNow() + CHECKOUT_KEY_TTL_MS + 1;
  try {
    await customer.createCheckout("tenant-b", "topup_60", "payos");
  } finally {
    Date.now = realNow;
  }
  assert.notEqual(keys[2], keys[0]);
  const storage = window.sessionStorage as unknown as { names: () => string[] } & Storage;
  const name = storage.names()[0];
  storage.setItem(name, JSON.stringify({ key: "checkout-legacy" }));
  await customer.createCheckout("tenant-b", "topup_60", "payos");
  assert.notEqual(keys[3], "checkout-legacy");
});

test("a hung checkout request is aborted after the timeout and releases the in-flight lock, keeping the key", async () => {
  const keys: string[] = [];
  let hang = true;
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: () => void, ms?: number) =>
    realSetTimeout(fn, ms === 30_000 ? 5 : ms)) as typeof setTimeout;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    keys.push(new Headers(init?.headers).get("Idempotency-Key") || "");
    if (!hang) return Response.json({ provider: "payos", order_id: "order-1" });
    return new Promise((_resolve, reject) =>
      init?.signal?.addEventListener("abort", () =>
        reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
      ),
    );
  }) as typeof fetch;
  try {
    const customer = new CustomerApi();
    await assert.rejects(customer.createCheckout("tenant-b", "topup_60", "payos"), {
      name: "AbortError",
    });
    hang = false;
    await customer.createCheckout("tenant-b", "topup_60", "payos");
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1], "lock released and key kept for a safe retry");
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
});

test("topups are loaded from the separate public catalog", async () => {
  let requested = "";
  globalThis.fetch = async (url) => {
    requested = String(url);
    return Response.json([
      { code: "topup_60", product_kind: "topup", checkout_enabled: true, live_credit_minutes: 60 },
    ]);
  };
  assert.equal((await new CustomerApi().listTopups())[0].live_credit_minutes, 60);
  assert.ok(requested.endsWith("/customer/topups"));
});

test("concurrent calls with one key share a single request, and a final order forgets its key", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await gate;
    return Response.json({ provider: "payos", order_id: "order-9" });
  };
  const customer = new CustomerApi();
  const first = customer.createCheckout("tenant-b", "plan_x", "payos");
  const second = customer.createCheckout("tenant-b", "plan_x", "payos");
  release();
  assert.equal((await first).order_id, (await second).order_id);
  assert.equal(calls, 1);
  const storage = window.sessionStorage as Storage;
  const names = (storage as unknown as { names: () => string[] }).names();
  assert.equal(names.length, 1);
  forgetCheckoutOrder(storage, "order-9");
  assert.equal((storage as unknown as { names: () => string[] }).names().length, 0);
});

test("a hung sign-in refresh cannot keep checkout busy: the deadline rejects and frees the lock", async () => {
  const realSetTimeout = globalThis.setTimeout;
  const realRefresh = api.refreshSession;
  globalThis.setTimeout = ((fn: () => void, ms?: number) =>
    realSetTimeout(fn, ms === 30_000 ? 5 : ms)) as typeof setTimeout;
  let refresh = 0;
  let unauthorized = true;
  api.refreshSession = () => {
    refresh++;
    return new Promise<boolean>(() => {});
  };
  const sent: string[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push(new Headers(init?.headers).get("Idempotency-Key") || "");
    return unauthorized
      ? Response.json({ success: false, error: { code: "UNAUTHORIZED" } }, { status: 401 })
      : Response.json({ provider: "payos", order_id: "order-1" });
  }) as typeof fetch;
  try {
    const customer = new CustomerApi();
    await assert.rejects(customer.createCheckout("tenant-b", "topup_60", "payos"), {
      name: "AbortError",
    });
    assert.equal(refresh, 1);
    unauthorized = false;
    await customer.createCheckout("tenant-b", "topup_60", "payos");
    assert.equal(sent.length, 2);
    assert.equal(sent[0], sent[1], "key kept for a safe retry");
  } finally {
    globalThis.setTimeout = realSetTimeout;
    api.refreshSession = realRefresh;
  }
});

test("two concurrent callers on a dead key rotate once: at most two requests and two keys", async () => {
  const seen: string[] = [];
  let dead = "";
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const key = new Headers(init?.headers).get("Idempotency-Key") || "";
    seen.push(key);
    await new Promise((resolve) => setTimeout(resolve, 5));
    return key === dead
      ? Response.json({ success: false, error: { code: "BAD_REQUEST" } }, { status: 400 })
      : Response.json({ provider: "payos", order_id: "order-1" });
  }) as typeof fetch;
  const customer = new CustomerApi();
  await customer.createCheckout("tenant-b", "topup_60", "payos");
  dead = seen[0];
  seen.length = 0;
  const [first, second] = await Promise.all([
    customer.createCheckout("tenant-b", "topup_60", "payos"),
    customer.createCheckout("tenant-b", "topup_60", "payos"),
  ]);
  assert.equal(first.order_id, second.order_id);
  assert.equal(seen.length, 2);
  assert.equal(seen[0], dead);
  assert.notEqual(seen[1], dead);
});

test("capabilities use the public typed endpoint and preserve arbitrary provider identity", async () => {
  const capabilities = {
    version: 1,
    observed_at: "2026-10-30T00:00:00Z",
    checkout_enabled: true,
    default_provider: null,
    providers: [],
  };
  let requested = "";
  globalThis.fetch = async (url) => {
    requested = String(url);
    return Response.json({ success: true, data: capabilities });
  };
  assert.deepEqual(await new CustomerApi().getPaymentCapabilities(), capabilities);
  assert.ok(requested.endsWith("/customer/payments/capabilities"));
});

test("provider changes rotate purchase identity and explicit provider is sent", async () => {
  const calls: { key: string; provider: string }[] = [];
  globalThis.fetch = async (_url, init) => {
    calls.push({
      key: new Headers(init?.headers).get("Idempotency-Key") || "",
      provider: JSON.parse(String(init?.body)).provider,
    });
    return Response.json({
      provider: JSON.parse(String(init?.body)).provider,
      order_id: "order-1",
    });
  };
  const customer = new CustomerApi();
  await customer.createCheckout("tenant-b", "topup_60", "fixture-gateway");
  await customer.createCheckout("tenant-b", "topup_60", "another-gateway");
  assert.notEqual(calls[0].key, calls[1].key);
  assert.deepEqual(
    calls.map((c) => c.provider),
    ["fixture-gateway", "another-gateway"],
  );
});

test("checkout API has no implicit provider", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/customer/api.ts", "utf8");
  assert.match(source, /provider: PaymentProvider,/);
  assert.doesNotMatch(source, /CHECKOUT_PROVIDER/);
});

test("a mismatched returned provider cannot persist the returned order", async () => {
  let before: string[] = [];
  const snapshot = () =>
    Array.from({ length: window.sessionStorage.length }, (_, i) =>
      window.sessionStorage.getItem(window.sessionStorage.key(i)!),
    );
  globalThis.fetch = async () => {
    before = snapshot();
    return Response.json({ provider: "wrong-gateway", order_id: "unsafe-order" });
  };
  await assert.rejects(
    new CustomerApi().createCheckout("tenant-b", "topup_60", "fixture-gateway"),
    /khớp/,
  );
  assert.deepEqual(snapshot(), before);
});

test("disabled MoMo with an empty label leaves the payment button ready for PayOS checkout", async () => {
  const checkout = await import("../src/customer/checkoutProvider");
  const payload = {
    version: 1,
    observed_at: "2026-11-05T00:00:00Z",
    checkout_enabled: true,
    default_provider: "payos",
    providers: [
      {
        id: "payos",
        enabled: true,
        checkout_available: true,
        display_label: "PayOS",
        checkout_host_suffixes: ["payos.vn"],
      },
      {
        id: "momo",
        enabled: false,
        checkout_available: false,
        display_label: "",
        checkout_host_suffixes: [],
      },
    ],
  };
  const calls: { url: string; body: unknown }[] = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(
      String(url).endsWith("/capabilities")
        ? { success: true, data: payload }
        : {
            provider: "payos",
            order_id: "payos-ready-order",
            checkout_url: "https://pay.payos.vn/order",
          },
    );
  };
  const customer = new CustomerApi();
  const capabilities = await customer.getPaymentCapabilities();
  assert.deepEqual(checkout.availableCheckoutProviders(capabilities), [payload.providers[0]]);
  const selectedProvider = checkout.defaultCheckoutProvider(capabilities);
  assert.equal(selectedProvider, "payos");
  const state = {
    submitting: false,
    tenantID: "tenant-b",
    selectedProvider,
    legacyPayOS: false,
    capabilities,
  };
  assert.equal(
    checkout.isCheckoutReady(state),
    true,
    "actual button and initiation guard share this predicate",
  );
  for (const patch of [
    { submitting: true },
    { tenantID: "" },
    { selectedProvider: "" },
    { selectedProvider: "momo" },
    { capabilities: null },
    { capabilities: { ...capabilities, checkout_enabled: false } },
  ])
    assert.equal(checkout.isCheckoutReady({ ...state, ...patch }), false);
  const session = await customer.createCheckout(state.tenantID, "server-plan", selectedProvider);
  assert.ok(calls[1].url.endsWith("/workspaces/tenant-b/billing/checkout"));
  assert.deepEqual(calls[1].body, { plan_code: "server-plan", provider: "payos" });
  assert.equal(checkout.isTrustedCheckoutSession(session, capabilities), true);
  for (const checkout_url of [
    "http://pay.payos.vn/order",
    "https://evilpayos.vn/order",
    "https://payos.vn.evil.com/order",
    "https://evil.com/order",
  ])
    assert.equal(
      checkout.isTrustedCheckoutSession({ ...session, checkout_url }, capabilities),
      false,
    );
  const { readFileSync } = await import("node:fs");
  const source = readFileSync("src/site/billing/CheckoutPage.tsx", "utf8");
  assert.match(source, /const checkoutReady = isCheckoutReady\(/);
  assert.match(source, /disabled=\{!checkoutReady\}/);
  assert.match(source, /if \(!plan \|\| !checkoutReady\) return;/);
});
