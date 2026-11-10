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

const text = async (path: string) =>
  (await readFile(new URL(path, import.meta.url), "utf8")).replace(/\s+/g, " ");

// analytics-service stores no geography for Studio or website events, so no surface may claim it.
test("no consent or privacy surface claims approximate location", async () => {
  for (const path of [
    "../src/components/StudioAnalyticsConsent.tsx",
    "../src/site/privacy/WebAnalyticsConsent.tsx",
    "../../site/components/WebAnalyticsConsent.tsx",
    "../src/site/pages/LegalPage.tsx",
    "../public/legal/privacy.html",
  ]) {
    const source = await text(path);
    assert.doesNotMatch(source, /khu vực gần đúng|quốc gia\/tỉnh|tỉnh\/thành phố/i, path);
    assert.match(source, /Không ghi nhận vị trí/i, path);
  }
});

test("privacy notice discloses Studio product-usage analytics in its own section", async () => {
  const legal = await text("../src/site/pages/LegalPage.tsx");
  assert.match(legal, /"Đo lường sử dụng Studio có chấp thuận"/);
  for (const phrase of [
    /đã đăng nhập và chọn Cho phép/,
    /bắt đầu phiên, đang hoạt động, xem màn hình, dùng tính năng/,
    /loại thiết bị \(điện thoại, máy tính bảng hoặc máy tính\)/,
    /không thu nội dung dự án, kịch bản, sản phẩm, bình luận/,
    /rút lại chấp thuận bất kỳ lúc nào/,
    /Global Privacy Control hoặc Do Not Track/,
  ])
    assert.match(legal, phrase);
  assert.doesNotMatch(legal, /tối đa 90 ngày|không lưu mã người dùng gốc|địa chỉ IP thô/);
});

// Both privacy pages must state the same identifier and retention facts as analytics-service.
test("LegalPage and public privacy.html carry the same identifier and retention facts", async () => {
  const legal = await text("../src/site/pages/LegalPage.tsx");
  const html = await text("../public/legal/privacy.html");
  for (const fact of [
    "mã sự kiện ngẫu nhiên",
    "tính năng đã dùng (tạo dự án, chuẩn bị phiên live)",
    "mã không gian làm việc, thời điểm xảy ra và thời điểm hệ thống nhận",
    "Mã người dùng và mã phiên trong sự kiện được băm bằng HMAC-SHA256 trước khi lưu",
    "không lưu địa chỉ IP vào dữ liệu đo lường",
    "bản ghi chấp thuận lưu mã tài khoản (không băm) cùng trạng thái cho phép hoặc không cho phép, phiên bản chính sách và thời điểm cập nhật",
    "Dữ liệu sự kiện được giữ 90 ngày kể từ khi ghi nhận, sau đó hệ thống tự động xóa",
    "việc xóa chạy định kỳ nên có thể diễn ra muộn hơn mốc này một thời gian ngắn",
    "Bản ghi chấp thuận được giữ trong thời gian tài khoản còn tồn tại và được cập nhật mỗi khi bạn đổi lựa chọn",
    // Website dataset (web_traffic_events): page_view/click only, exact stored fields.
    "lượt xem trang và lượt bấm liên kết trên website",
    "loại sự kiện (xem trang hoặc bấm liên kết), đường dẫn trang không kèm chuỗi truy vấn và nội dung sau dấu #",
    "mã của liên kết hoặc nút được bấm (đường dẫn nội bộ, tên miền bên ngoài hoặc loại liên hệ, không gồm số điện thoại hay email)",
    "tên miền của trang dẫn bạn tới (nguồn truy cập)",
    "mã phiên ngẫu nhiên của trình duyệt (không băm), thời điểm xảy ra và thời điểm hệ thống nhận",
    "cookie HttpOnly hết hạn sau 90 ngày kể từ khi được tạo và được băm bằng HMAC-SHA256 trước khi lưu",
    "không fingerprint thiết bị và không lưu địa chỉ IP vào dữ liệu đo lường",
    "Giống mọi máy chủ web, nhật ký vận hành và cơ chế giới hạn tần suất truy cập có xử lý tạm thời địa chỉ IP; khóa giới hạn tần suất được băm",
  ]) {
    assert.ok(legal.includes(fact), `LegalPage thiếu: ${fact}`);
    assert.ok(html.includes(fact), `privacy.html thiếu: ${fact}`);
  }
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
