// WEB 4/8: real balance and payment-history components against synthetic API responses.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46218";
const tenantID = "72000000-0000-4000-8000-000000000002";
const serverPackName = "Ảnh 10";
const planAccessibleName = `Chọn gói ${serverPackName}`;
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46218",
    "--strictPort",
  ],
  {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
    },
  },
);
let log = "",
  browser;
server.stdout.on("data", (value) => {
  log += value;
});
server.stderr.on("data", (value) => {
  log += value;
});
(async () => {
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });
    await fs.mkdir(path.join(cwd, "artifacts/review-billing"), { recursive: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      let historyReads = 0;
      await page.route("**/api/v1/**", (route) => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname.endsWith("/customer/plans"))
          return route.fulfill({
            json: [
              {
                id: "plan-img10",
                code: "img10",
                name: serverPackName,
                description: "Gói tạo ảnh",
                product_kind: "plan",
                checkout_enabled: true,
                live_minutes: 0,
                photo_units: 10,
                video_units: 0,
                amount_vnd: 50000,
                credit_validity_seconds: 2592000,
              },
            ],
          });
        // The wallet route answers 503: the page must say so instead of showing zeros.
        if (pathname === `/api/v1/workspaces/${tenantID}/wallet`)
          return route.fulfill({ status: 503, json: { error: { code: "WALLET_UNAVAILABLE" } } });
        if (pathname === `/api/v1/workspaces/${tenantID}/billing/orders`) {
          historyReads++;
          return route.fulfill({
            json: {
              orders: ["pending", "failed", "granted"].map((status, index) => ({
                id: `order-${status}`,
                plan: "Nạp 60 phút",
                amount_vnd: 100000,
                status: "paid",
                credit_grant_status: status,
                credit_grant_ms: 3600000,
                created_at: "2026-10-01T00:00:00Z",
                paid_at: "2026-10-01T00:00:01Z",
              })),
              has_more: false,
            },
          });
        }
        return route.fulfill({ status: 404, json: { error: "unexpected fixture route" } });
      });
      await page.goto(origin + "/tools/fixtures/review-billing.html", { waitUntil: "networkidle" });
      const buy = page
        .locator("#nap-them-credit")
        .getByRole("link", { name: planAccessibleName, exact: true });
      await buy.waitFor();
      assert.equal(await buy.count(), 1);
      assert.equal(await buy.innerText(), "Chọn gói");
      assert.equal(await buy.getAttribute("href"), `/thanh-toan?plan=img10&workspace=${tenantID}`);
      await page.getByText("Chưa xem được số dư lúc này", { exact: false }).waitFor();
      const history = page.locator("#billing-history");
      await history.getByText("Đang chờ cộng 60 phút.", { exact: false }).waitFor();
      await history.getByText("Chưa cộng được 60 phút.", { exact: false }).waitFor();
      await history.getByText("Đã cộng 60 phút.", { exact: true }).waitFor();
      assert.equal(await history.getByRole("link", { name: "Liên hệ hỗ trợ đối soát" }).count(), 2);
      assert.equal(await history.getByText(/Không thanh toán lại/).count(), 2);
      const initialHistoryReads = historyReads;
      await history.getByRole("button", { name: "Kiểm tra lại giao dịch", exact: true }).click();
      await page.waitForFunction(
        () =>
          !document.querySelector('[role="status"]')?.textContent?.includes("Đang tải giao dịch"),
      );
      await history.getByText("Đã cộng 60 phút.", { exact: true }).waitFor();
      assert.equal(historyReads, initialHistoryReads + 1);
      assert.deepEqual(errors, []);
      await page.screenshot({
        path: path.join(cwd, `artifacts/review-billing/billing-${width}.png`),
        fullPage: true,
      });
      console.log(
        `PASS review billing ${width}: plan CTA "${planAccessibleName}" preserves checkout plan and workspace; paid history distinguishes pending, failed and granted; manual refresh`,
      );
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
