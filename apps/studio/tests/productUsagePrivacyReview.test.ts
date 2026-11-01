import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, test } from "node:test";
import {
  applyStudioAnalyticsPreference as applyPreference,
  type ProductUsageClient,
} from "../src/analytics/productUsage.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const requests: string[] = [];
function client(fail?: number): ProductUsageClient {
  return {
    userID: USER,
    async request(path) {
      requests.push(path);
      if (fail) throw Object.assign(new Error("x"), { status: fail, code: "HTTP_ERROR" });
      return {} as never;
    },
  };
}
const applyStudioAnalyticsPreference = (value: "granted" | "denied", c = client()) =>
  applyPreference(value, c, true);
const prefKey = `livento.studio.analytics.preference.${USER}`;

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
  requests.length = 0;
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
  return { localStorage, requests };
}

test("Studio consent never changes Website analytics preference", async () => {
  const fresh = browser(false);
  assert.equal(await applyStudioAnalyticsPreference("granted"), "granted");
  assert.equal(fresh.localStorage.getItem(prefKey), "granted");
  assert.equal(fresh.localStorage.getItem("livento.analytics.preference"), null);
  assert.equal(fresh.localStorage.getItem("livento.analytics.preference.version"), null);
  assert.deepEqual(fresh.requests, ["/analytics/product-usage/consent"]);

  const marketing = browser(true);
  assert.equal(await applyStudioAnalyticsPreference("denied"), "denied");
  assert.equal(marketing.localStorage.getItem(prefKey), "denied");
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
test("privacy notice discloses Studio product-usage analytics in its own section", async () => {
  const legal = (
    await readFile(new URL("../src/site/pages/LegalPage.tsx", import.meta.url), "utf8")
  ).replace(/\s+/g, " ");
  assert.match(legal, /"Đo lường sử dụng Studio có chấp thuận"/);
  for (const phrase of [
    /đã đăng nhập và chọn Cho phép/,
    /tạo dự án và chuẩn bị phiên live/,
    /loại thiết bị/,
    /thời gian sử dụng đang hoạt động/,
    /khu vực gần đúng \(quốc gia\/tỉnh\)/,
    /không thu nội dung dự án, kịch bản, sản phẩm, bình luận/,
    /không lưu địa chỉ IP thô/,
    /mã người dùng và mã phiên đã được băm/,
    /tối đa 90 ngày/,
    /rút lại chấp thuận bất kỳ lúc nào/,
    /Global Privacy Control hoặc Do Not Track/,
  ])
    assert.match(legal, phrase);
});
test("Studio consent endpoint is proxied to analytics-service in local development", async () => {
  const source = await readFile(new URL("../vite.config.ts", import.meta.url), "utf8");
  assert.match(
    source,
    /"\/api\/v1\/analytics\/product-usage":\s*\{\s*target:\s*"http:\/\/127\.0\.0\.1:8009"\s*\}/,
  );
});

test("failed Studio grant stays unset", async () => {
  const failed = browser(false);
  assert.equal(await applyStudioAnalyticsPreference("granted", client(503)), "unset");
  assert.equal(failed.localStorage.getItem(prefKey), null);
  assert.equal(
    failed.localStorage.getItem(`${prefKey.replace("preference", "preference.version")}`),
    null,
  );
});

test("MerchantApp passes its API client into both Studio consent surfaces", async () => {
  const component = await readFile(
    new URL("../src/components/StudioAnalyticsConsent.tsx", import.meta.url),
    "utf8",
  );
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(component, /client:\s*ProductUsageClient/);
  assert.match(component, /applyStudioAnalyticsPreference\(value,\s*client/);
  assert.equal((app.match(/client=\{api\}/g) ?? []).length, 2);
});
