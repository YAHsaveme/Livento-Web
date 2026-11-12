import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ApiTransport } from "../src/api/transport.ts";

const originals = new Map<string, PropertyDescriptor | undefined>();
for (const key of ["window", "fetch"])
  originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
afterEach(() => {
  for (const [key, d] of originals)
    if (d) Object.defineProperty(globalThis, key, d);
    else delete (globalThis as Record<string, unknown>)[key];
});

function transport(status: number) {
  const store = {
    getItem: () => null,
    setItem() {},
    removeItem() {},
  };
  const win = {
    atob: (v: string) => Buffer.from(v, "base64").toString("binary"),
    localStorage: store,
    sessionStorage: store,
    dispatchEvent: () => true,
    location: { search: "", pathname: "/studio", hash: "", assign() {} },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: win });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    writable: true,
    value: () =>
      Promise.resolve(
        new Response(JSON.stringify({ success: false }), {
          status,
          headers: { "content-type": "application/json" },
        }),
      ),
  });
  return new ApiTransport("https://api.livento.test/api/v1");
}

test("a missing (400) or expired (401) refresh cookie means signed out, not an outage", async () => {
  for (const status of [400, 401]) assert.equal(await transport(status).refreshSession(), false);
});

test("a server failure on refresh is still reported as unavailable", async () => {
  await assert.rejects(transport(503).refreshSession(), { code: "SESSION_REFRESH_UNAVAILABLE" });
});
