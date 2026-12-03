// Real flow: pricing/checkout -> PayOS (fixture) -> result page -> "Về Studio" -> Studio with ?workspace=<id>.
// Regression (Anh): after paying, the "Đặt ảnh/video" tab vanished. The tab must show, ?workspace= must be
// cleaned from the address, and a reload must keep the same workspace + tab.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const {
  TENANT,
  ORDER,
  newState,
  installApi,
  startVite,
  wallet,
  ok,
} = require("./fixtures/smoke-api.cjs");

(async () => {
  const vite = await startVite(Number(process.env.SMOKE_PAY_PORT || 46261));
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [390, 1280]) {
      const state = newState({ paid: true });
      const createdAt = "2026-12-01T18:05:06Z";
      const vietnamTime = (value) =>
        new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
      state.extra = (path, method) => {
        if (method !== "GET" || path !== "/workspaces/" + TENANT + "/billing/orders") return null;
        return ok({
          orders: [
            {
              id: ORDER,
              plan: "TEST Combo Shop",
              amount_vnd: 499000,
              status: "paid",
              created_at: createdAt,
              paid_at: createdAt,
              credit_grant_ms: 3300000,
              credit_grant_status: "granted",
              live_minutes: 55,
              photo_units: 20,
              video_units: 2,
            },
          ],
          limit: 25,
          offset: 0,
          has_more: false,
        });
      };
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        timezoneId: "UTC",
      });
      page.setDefaultTimeout(15000);
      const errors = [];
      // A browser-level ViewTransition abort during navigation is harmless (React opts out); anything else fails.
      page.on("pageerror", (e) => !/ViewTransition/.test(e.message) && errors.push(e.message));
      await installApi(page, state);
      await page.addInitScript(() => localStorage.setItem("livento.cookie.consent", "essential"));
      // 1. checkout page for the plan with the workspace hint
      await page.goto(`${vite.origin}/thanh-toan?plan=combo-shop&workspace=${TENANT}`);
      await page.getByText("Shop của Anh", { exact: true }).last().waitFor();
      const pay = page.getByRole("button", { name: /Thanh toán|Tiếp tục/ }).first();
      await pay.click();
      await page.waitForURL("https://pay.payos.vn/**");
      assert.ok(state.calls.some((c) => c.endsWith("/billing/checkout")));
      // 2. PayOS returns the customer to the result page
      state.paid = false;
      await page.goto(`${vite.origin}/thanh-toan/ket-qua?livento_order_id=${ORDER}&status=cancel`);
      const result = page.locator(".payment-result-panel[aria-live='polite']");
      await result.getByText(/chưa nhận được xác nhận/i).waitFor();
      const createCount = () =>
        state.calls.filter((call) => call.endsWith("/billing/checkout")).length;
      const priorCreates = createCount();
      await page.context().setOffline(true);
      await result.getByRole("heading", { name: "Đang ngoại tuyến" }).waitFor();
      assert.match(await result.innerText(), /đừng chuyển lại/);
      const lastCheck = result.locator("time[datetime]");
      assert.ok(await lastCheck.isVisible());
      assert.equal(
        await lastCheck.innerText(),
        vietnamTime(await lastCheck.getAttribute("datetime")),
      );
      state.paid = true;
      await page.context().setOffline(false);
      await page.getByRole("heading", { name: /Đã cộng số dư/ }).waitFor();
      const refresh = result.getByRole("button", { name: "Kiểm tra lại" });
      await refresh.focus();
      await Promise.all([
        page.waitForRequest(
          (request) =>
            request.url().endsWith("/billing/orders/" + ORDER) && request.method() === "GET",
        ),
        page.keyboard.press("Enter"),
      ]);
      await result.getByRole("heading", { name: /Đã cộng số dư/ }).waitFor();
      assert.equal(await refresh.evaluate((button) => button === document.activeElement), true);
      assert.equal(createCount(), priorCreates);
      const studio = page.getByRole("link", { name: "Về Studio", exact: true });
      assert.equal(await studio.getAttribute("href"), `/studio?workspace=${TENANT}`);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );
      // 3. back to Studio: tab present, query spent, survives reload
      await studio.click();
      await page.waitForURL(/\/studio/);
      const tab = page.getByRole("button", { name: "Đặt ảnh/video" });
      await tab.waitFor();
      await page.waitForFunction(() => !location.search.includes("workspace="));
      assert.equal(
        await page.evaluate(() => sessionStorage.getItem("livento.studio.workspace")),
        TENANT,
      );
      await page.reload();
      await page.getByRole("button", { name: "Đặt ảnh/video" }).waitFor();
      assert.ok(state.calls.some((c) => c.includes(`/workspaces/${TENANT}/media-orders/config`)));
      await tab.click();
      await page.getByRole("tab", { name: "Đặt ảnh" }).waitFor();
      await page.goto(
        vite.origin + "/studio?workspace=" + TENANT + "&module=workspace#billing-history",
      );
      const historyRow = page.locator("#billing-history li").filter({ hasText: "TEST Combo Shop" });
      await historyRow.getByText(vietnamTime(createdAt), { exact: false }).waitFor();
      const resultLink = historyRow.getByRole("link", { name: ORDER, exact: true });
      assert.equal(
        await resultLink.getAttribute("href"),
        "/thanh-toan/ket-qua?livento_order_id=" + ORDER,
      );
      await resultLink.focus();
      await page.keyboard.press("Enter");
      await page.waitForURL("**/thanh-toan/ket-qua?livento_order_id=" + ORDER);
      await result.getByRole("heading", { name: /Đã cộng số dư/ }).waitFor();
      assert.equal(createCount(), priorCreates);
      assert.deepEqual(errors, []);
      assert.deepEqual(
        [...new Set(state.unmatched)].filter((c) =>
          /media-orders|\/wallet|billing\/(orders|checkout)/.test(c),
        ),
        [],
      );
      await page.close();
      console.log(
        `PASS payment-return ${width}: checkout -> PayOS -> result -> Studio tab stays, query cleaned, reload ok, Vietnam times and keyboard history link verified`,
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
