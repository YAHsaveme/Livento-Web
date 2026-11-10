// Real <App/> (fixture API): wallet + photo/video orders under slow and failing networks.
// - config 429 right after the PayOS redirect: the "Đặt ảnh/video" tab still appears (retry)
// - wallet: slow -> loading, 503 / 429 -> "not known" + retry (never a silent 0), lots, expiry banner
// - orders: slow list -> loading, 503 -> Vietnamese error + retry, then the list; wallet failure does not break the form
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const {
  TENANT,
  newState,
  installApi,
  startVite,
  ok,
  fail,
  wallet,
} = require("./fixtures/smoke-api.cjs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const order = {
  id: "o-1",
  code: "AB12CD34",
  order_type: "photo",
  quantity: 2,
  units_charged: 2,
  unit_kind: "photo",
  status: "delivered",
  form: {},
  fix_deadline: new Date(Date.now() + 5 * 86400000).toISOString(),
  files_expire_at: new Date(Date.now() + 25 * 86400000).toISOString(),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  files: [],
  history: [],
};
const list = (orders) => ok({ orders, limit: 25, offset: 0, has_more: false });

(async () => {
  const vite = await startVite(Number(process.env.SMOKE_WALLET_PORT || 46263));
  const browser = await chromium.launch({ headless: true });
  const open = async (width, state, url) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (e) => !/ViewTransition/.test(e.message) && errors.push(e.message));
    await installApi(page, state);
    await page.addInitScript(() => localStorage.setItem("livento.cookie.consent", "essential"));
    await page.goto(vite.origin + url);
    return { page, errors };
  };
  const clean = async (page, errors, what) => {
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `${what}: horizontal overflow`,
    );
    const text = await page.locator("body").innerText();
    assert.ok(
      !/English server text|credit/i.test(text),
      `${what}: raw server text or "credit" shown`,
    );
    assert.deepEqual(errors, [], what);
  };
  try {
    for (const width of [390, 1280]) {
      // 1. config rate-limited once (right after PayOS): the tab shows up after the retry
      {
        let configCalls = 0;
        const state = newState({
          mediaConfig: () =>
            ++configCalls === 1
              ? fail(429, "RATE_LIMITED")
              : ok(require("./fixtures/smoke-api.cjs").mediaCfg),
        });
        const { page, errors } = await open(width, state, `/studio?workspace=${TENANT}`);
        await page.getByRole("button", { name: "Đặt ảnh/video" }).waitFor({ timeout: 15000 });
        assert.ok(configCalls >= 2);
        await clean(page, errors, "config retry");
        await page.close();
      }
      // 2. wallet: slow, then 503, then healthy; 429 reads the same as 503
      for (const [label, failure] of [
        ["503", fail(503, "WALLET_UNAVAILABLE")],
        ["429", fail(429, "RATE_LIMITED")],
      ]) {
        let mode = "slow";
        const state = newState({
          wallet: async () => {
            if (mode === "slow") await sleep(1500);
            return mode === "ok" ? ok(wallet(55, 3, 1, 2)) : failure;
          },
        });
        const { page, errors } = await open(width, state, "/studio?module=usage");
        await page.getByText("Đang tải số dư…").first().waitFor();
        const alert = page.getByRole("alert").filter({ hasText: "Chưa xem được số dư" });
        await alert.waitFor();
        mode = "fail";
        assert.equal(
          await page.locator(".wallet__kind").count(),
          0,
          "unknown balance is never shown as 0",
        );
        await alert.getByRole("button", { name: "Thử lại" }).click();
        await alert.waitFor(); // second failure still reads as unknown
        mode = "ok";
        await alert.getByRole("button", { name: "Thử lại" }).click();
        await page.locator(".wallet__kind").first().waitFor();
        assert.equal(await page.locator(".wallet__kind").count(), 3);
        const text = await page.locator(".wallet").innerText();
        assert.match(text, /55 phút/);
        assert.match(text, /3 lượt ảnh/);
        assert.match(text, /1 lượt video/);
        await page.locator(".wallet__lots summary").first().click();
        assert.match(
          await page.locator(".wallet__lots").first().innerText(),
          /hết hạn ngày \d\d\/\d\d/,
        );
        await page.getByRole("status").filter({ hasText: "Sắp hết hạn" }).waitFor(); // lots expire in 2 days
        await clean(page, errors, `wallet ${label}`);
        await page.close();
      }
      // 3. orders: slow list, 503 then list; wallet failure leaves the form usable
      {
        let listMode = "slow";
        const state = newState({
          wallet: () => fail(503, "WALLET_UNAVAILABLE"),
          orders: [order],
          orderList: async () => {
            if (listMode === "slow") await sleep(1500);
            return listMode === "ok" ? list([order]) : fail(503, "INTERNAL_ERROR");
          },
        });
        const { page, errors } = await open(width, state, "/studio?module=media-orders");
        await page.getByRole("tab", { name: "Đơn của tôi" }).click();
        await page.getByText("Đang tải danh sách đơn…").waitFor();
        const alert = page.getByRole("alert");
        await alert.waitFor();
        assert.equal(await page.getByText("English server text").count(), 0);
        listMode = "ok";
        await alert.getByRole("button", { name: "Thử lại" }).click();
        await page.getByRole("button", { name: /AB12CD34/ }).waitFor();
        // the order form still opens without a readable wallet
        await page.getByRole("tab", { name: "Đặt ảnh" }).click();
        await page.getByLabel("Tên sản phẩm").waitFor();
        await clean(page, errors, "orders list");
        await page.close();
      }
      console.log(
        `PASS wallet-orders ${width}: config 429 retry, wallet slow/503/429/expiry, orders slow/503 retry`,
      );
    }
  } finally {
    await browser.close();
    vite.stop();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
