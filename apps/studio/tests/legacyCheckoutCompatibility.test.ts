import assert from "node:assert/strict";
import { test } from "node:test";
import { CustomerApi } from "../src/customer/api";

test("legacy PayOS wire request accepts old raw and new enveloped API responses", async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const values = new Map<string, string>();
  globalThis.window = {
    sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  } as unknown as Window & typeof globalThis;
  try {
    for (const enveloped of [false, true]) {
      const calls: { url: string; body: unknown; key: string | null }[] = [];
      const session = {
        provider: "payos",
        order_id: "server-order",
        checkout_url: "https://pay.payos.vn/server-order",
      };
      globalThis.fetch = async (url, init) => {
        calls.push({
          url: String(url),
          body: JSON.parse(String(init?.body)),
          key: new Headers(init?.headers).get("Idempotency-Key"),
        });
        return Response.json(enveloped ? { success: true, data: session } : session);
      };
      const customer = new CustomerApi();
      assert.deepEqual(await customer.createCheckout("tenant", "server-plan", "payos"), session);
      assert.deepEqual(await customer.createCheckout("tenant", "server-plan", "payos"), session);
      assert.ok(calls.every((call) => call.url.endsWith("/workspaces/tenant/billing/checkout")));
      assert.deepEqual(calls[0].body, { plan_code: "server-plan", provider: "payos" });
      assert.ok(calls[0].key);
      assert.equal(calls[0].key, calls[1].key);
    }
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});
