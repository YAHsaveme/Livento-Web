import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, test } from "node:test";
import { applyStudioAnalyticsPreference as applyPreference } from "../src/analytics/productUsage.ts";

const applyStudioAnalyticsPreference = (value: "granted" | "denied", base?: string) =>
  applyPreference(value, base, true);

class MemoryStorage {
  #values = new Map<string, string>();
  get length() {
    return this.#values.size;
  }
  clear() {
    this.#values.clear();
  }
  getItem(key: string) {
    return this.#values.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.#values.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.#values.delete(key);
  }
  setItem(key: string, value: string) {
    this.#values.set(key, value);
  }
}

const original = new Map<string, PropertyDescriptor | undefined>();
for (const key of ["window", "navigator", "fetch"])
  original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));

afterEach(() => {
  for (const [key, descriptor] of original) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete (globalThis as Record<string, unknown>)[key];
  }
});

function browser(marketingGranted = false) {
  const localStorage = new MemoryStorage();
  if (marketingGranted) {
    localStorage.setItem("livento.analytics.preference", "granted");
    localStorage.setItem("livento.analytics.preference.version", "2");
  }
  const requests: string[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage,
      dispatchEvent() {
        return true;
      },
    },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { doNotTrack: "0", globalPrivacyControl: false },
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: (url: string) => {
      requests.push(url);
      return Promise.resolve(new Response(null, { status: 204 }));
    },
  });
  return { localStorage, requests };
}

test("Studio consent never changes Website analytics preference", async () => {
  const fresh = browser(false);
  assert.equal(await applyStudioAnalyticsPreference("granted"), "granted");
  assert.equal(fresh.localStorage.getItem("livento.studio.analytics.preference"), "granted");
  assert.equal(fresh.localStorage.getItem("livento.analytics.preference"), null);
  assert.equal(fresh.localStorage.getItem("livento.analytics.preference.version"), null);
  assert.deepEqual(fresh.requests, ["/api/v1/analytics/product-usage/consent"]);

  const marketing = browser(true);
  assert.equal(await applyStudioAnalyticsPreference("denied"), "denied");
  assert.equal(marketing.localStorage.getItem("livento.studio.analytics.preference"), "denied");
  assert.equal(marketing.localStorage.getItem("livento.analytics.preference"), "granted");
  assert.equal(marketing.localStorage.getItem("livento.analytics.preference.version"), "2");
});

test("Studio consent text discloses coarse country/province region", async () => {
  const source = await readFile(
    new URL("../src/components/StudioAnalyticsConsent.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /khu vực gần đúng/i);
  assert.match(source, /quốc\s+gia[\s\S]*tỉnh|tỉnh[\s\S]*quốc\s+gia/i);
});
test("Studio consent endpoint is proxied to analytics-service in local development", async () => {
  const source = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.match(
    source,
    /"\/api\/v1\/analytics\/product-usage":\s*\{\s*target:\s*"http:\/\/127\.0\.0\.1:8009"\s*\}/,
  );
});

test("Studio consent uses the configured API base and failed grant stays unset", async () => {
  const crossOrigin = browser(false);
  assert.equal(
    await applyStudioAnalyticsPreference("granted", "https://api.livento.test/api/v1"),
    "granted",
  );
  assert.deepEqual(crossOrigin.requests, [
    "https://api.livento.test/api/v1/analytics/product-usage/consent",
  ]);

  const failed = browser(false);
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: (url: string) => {
      failed.requests.push(url);
      return Promise.resolve(new Response(null, { status: 503 }));
    },
  });
  assert.equal(
    await applyStudioAnalyticsPreference("granted", "https://api.livento.test/api/v1"),
    "unset",
  );
  assert.equal(failed.localStorage.getItem("livento.studio.analytics.preference"), null);
  assert.equal(failed.localStorage.getItem("livento.studio.analytics.preference.version"), null);
});

test("MerchantApp passes its API base into both Studio consent surfaces", async () => {
  const component = await readFile(
    new URL("../src/components/StudioAnalyticsConsent.tsx", import.meta.url),
    "utf8",
  );
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(component, /apiBaseURL:\s*string/);
  assert.match(component, /applyStudioAnalyticsPreference\(value,\s*apiBaseURL\)/);
  assert.equal((app.match(/apiBaseURL=\{api\.baseURL\}/g) ?? []).length, 2);
});
