import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { CustomerApi } from "../src/customer/api";
import { forgetCheckoutOrder } from "../src/customer/checkoutAttempt";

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
    return Response.json({ order_id: "order-1", checkout_url: "https://pay.payos.vn/order-1" });
  };
  await assert.rejects(new CustomerApi().createCheckout("tenant-b", "topup_60"), /response lost/);
  await new CustomerApi().createCheckout("tenant-b", "topup_60");
  assert.ok(calls.every((call) => call.url.endsWith("/workspaces/tenant-b/billing/checkout")));
  assert.equal(calls[0].key, calls[1].key);
  await new CustomerApi().createCheckout("tenant-a", "topup_60");
  await new CustomerApi().createCheckout("tenant-b", "topup_120");
  assert.notEqual(calls[2].key, calls[0].key);
  assert.notEqual(calls[3].key, calls[0].key);
});

test("a dead key (API 400 for failed/expired/cancelled order) rotates once; unknown outcome keeps the key", async () => {
  const keys: string[] = [];
  let mode: "ok" | "dead" | "lost" = "lost";
  globalThis.fetch = async (_url, init) => {
    const key = new Headers(init?.headers).get("Idempotency-Key") || "";
    keys.push(key);
    if (mode === "lost") throw new TypeError("network");
    if (mode === "dead" && keys.filter((k) => k === keys[0]).length > 0 && key === keys[0])
      return Response.json(
        { success: false, error: { code: "BAD_REQUEST", message: "x" } },
        { status: 400 },
      );
    return Response.json({ order_id: "order-1" });
  };
  const customer = new CustomerApi();
  await assert.rejects(customer.createCheckout("tenant-b", "topup_60"));
  await assert.rejects(customer.createCheckout("tenant-b", "topup_60"));
  assert.equal(keys[0], keys[1], "lost response keeps the key (no duplicate order)");
  mode = "dead";
  // A young key answered with 400 may still be creating its link: keep it, never duplicate.
  await assert.rejects(
    customer.createCheckout("tenant-b", "topup_60"),
    (e: { code?: string }) => e.code === "CHECKOUT_IN_PROGRESS",
  );
  assert.equal(keys.at(-1), keys[0]);
  keys.length = 2;
  const realNow = Date.now;
  Date.now = () => realNow() + 100_000;
  try {
    await customer.createCheckout("tenant-b", "topup_60");
  } finally {
    Date.now = realNow;
  }
  assert.equal(keys.length, 4);
  assert.equal(keys[2], keys[0]);
  assert.notEqual(keys[3], keys[0], "a key the API rejected is replaced by a new one, once");
  mode = "ok";
  await customer.createCheckout("tenant-b", "topup_60", undefined, true);
  assert.notEqual(keys[4], keys[3], "explicit fresh purchase uses a new key");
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

test("a second request with the same key while one is in flight is refused, and a final order forgets its key", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await gate;
    return Response.json({ order_id: "order-9" });
  };
  const customer = new CustomerApi();
  const first = customer.createCheckout("tenant-b", "plan_x");
  await assert.rejects(
    customer.createCheckout("tenant-b", "plan_x"),
    (e: { code?: string }) => e.code === "CHECKOUT_IN_PROGRESS",
  );
  release();
  await first;
  assert.equal(calls, 1);
  const storage = window.sessionStorage as Storage;
  const names = (storage as unknown as { names: () => string[] }).names();
  assert.equal(names.length, 1);
  forgetCheckoutOrder(storage, "order-9");
  assert.equal((storage as unknown as { names: () => string[] }).names().length, 0);
});
