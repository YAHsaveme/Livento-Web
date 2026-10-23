import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ApiTransport } from "../src/api/transport.ts";
import {
  applyStudioAnalyticsPreference,
  syncStudioAnalyticsConsent,
} from "../src/analytics/productUsage.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const jwt = `h.${Buffer.from(JSON.stringify({ user_id: USER, exp: Date.now() / 1000 + 3600 })).toString("base64url")}.s`;
const originals = new Map<string, PropertyDescriptor | undefined>();
for (const key of ["window", "navigator", "fetch"])
  originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
afterEach(() => {
  for (const [key, d] of originals)
    if (d) Object.defineProperty(globalThis, key, d);
    else delete (globalThis as Record<string, unknown>)[key];
});

function setup(respond: (url: string, init: RequestInit) => Response) {
  const store = new Map<string, string>();
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const win = {
    atob: (v: string) => Buffer.from(v, "base64").toString("binary"),
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    dispatchEvent: () => true,
    location: { search: "", pathname: "/studio", hash: "", assign() {} },
  };
  for (const [k, v] of [
    ["window", win],
    ["navigator", { doNotTrack: "0", globalPrivacyControl: false }],
    [
      "fetch",
      (url: string, init: RequestInit) => {
        requests.push({ url, init });
        return Promise.resolve(respond(url, init));
      },
    ],
  ] as const)
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: v });
  const api = new ApiTransport("https://api.livento.test/api/v1");
  api.setTokens({ access_token: jwt, refresh_token: "", expires_in: 900 });
  return { api, requests, store };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("consent GET/POST carry the Bearer JWT and the contract body", async () => {
  const { api, requests, store } = setup((_u, init) =>
    json({ success: true, data: { status: init.method === "POST" ? "granted" : "unset" } }),
  );
  assert.equal(await syncStudioAnalyticsConsent(api, true), "on");
  assert.equal(await applyStudioAnalyticsPreference("granted", api, true), "granted");
  assert.equal(requests.length, 2);
  for (const { url, init } of requests) {
    assert.equal(url, "https://api.livento.test/api/v1/analytics/product-usage/consent");
    assert.equal((init.headers as Record<string, string>).Authorization, `Bearer ${jwt}`);
  }
  assert.deepEqual(JSON.parse(String(requests[1]!.init.body)), {
    status: "granted",
    policy_version: "1",
  });
  assert.equal(store.get(`livento.studio.analytics.preference.${USER}`), "granted");
});

test("503 PRODUCT_USAGE_DISABLED turns the gate off after one request", async () => {
  const { api, requests } = setup(() =>
    json({ success: false, error: { code: "PRODUCT_USAGE_DISABLED", message: "off" } }, 503),
  );
  assert.equal(await syncStudioAnalyticsConsent(api, true), "off");
  assert.equal(requests.length, 1);
});
