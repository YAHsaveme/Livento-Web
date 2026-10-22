import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { CustomerApi } from "../src/customer/api";

const originalWindow = globalThis.window;
const originalFetch = globalThis.fetch;
beforeEach(() => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) || null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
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

test("a confirmed terminal order starts a new purchase, unknown status preserves the existing attempt", async () => {
  const keys: string[] = [];
  let status = "pending";
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/orders/")) return Response.json({ status });
    keys.push(new Headers(init?.headers).get("Idempotency-Key") || "");
    return Response.json({ order_id: "order-1" });
  };
  const customer = new CustomerApi();
  await customer.createCheckout("tenant-b", "topup_60");
  await customer.createCheckout("tenant-b", "topup_60");
  assert.equal(keys[0], keys[1]);
  status = "paid";
  await customer.createCheckout("tenant-b", "topup_60");
  assert.notEqual(keys[0], keys[2]);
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
