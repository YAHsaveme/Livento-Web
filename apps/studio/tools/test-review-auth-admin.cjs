// Browser regressions for WEB 1 and WEB 10. Synthetic API responses only.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, ".."),
  origin = "http://127.0.0.1:46216";
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46216",
    "--strictPort",
  ],
  {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      VITE_LIVENTO_WEB_ANALYTICS: "enabled",
      VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
    },
  },
);
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
const tenant = "71000000-0000-4000-8000-000000000001";
const jwt = (claims) =>
  `h.${Buffer.from(JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + 900 })).toString("base64url")}.fixture`;
(async () => {
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      let registerCalls = 0;
      await page.route("**/api/v1/**", (route) => {
        const request = route.request(),
          pathname = new URL(request.url()).pathname;
        if (pathname.endsWith("/auth/register")) {
          assert.equal(request.postDataJSON().password, "ĐẸỖđẹỗ!!!!!!");
          registerCalls++;
          return route.fulfill({ json: { success: true, data: { id: tenant } } });
        }
        return route.fulfill({
          status: 401,
          json: { success: false, error: { code: "UNAUTHORIZED", message: "fixture" } },
        });
      });
      await page.goto(origin + "/dang-ky", { waitUntil: "networkidle" });
      const cookie = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
      if (await cookie.count()) await cookie.click();
      await page.getByLabel("Họ và tên", { exact: true }).fill("Nguyễn Anh");
      await page.getByLabel("Email công việc", { exact: true }).fill("unicode@example.test");
      await page
        .getByLabel("Tên không gian làm việc", { exact: true })
        .fill("Không gian làm việc QA");
      await page.getByLabel("Mật khẩu", { exact: true }).fill("ĐẸỖđẹỗ!!!!!!");
      await page.getByLabel("Xác nhận mật khẩu", { exact: true }).fill("ĐẸỖđẹỗ!!!!!!");
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[role="alert"]'));
      assert.equal(registerCalls, 1, "server-valid Unicode password must reach registration API");

      const adminToken = jwt({
        sub: tenant,
        role: "platform_admin",
        token_type: "platform_admin",
        iss: "livento-platform-admin",
        aud: "livento-platform-admin-api",
      });
      await page.addInitScript(
        (value) => sessionStorage.setItem("livento.platform_admin.access_token", value),
        adminToken,
      );
      await page.unroute("**/api/v1/**");
      let status = "draft",
        writes = 0;
      const command = () => ({
        id: "71000000-0000-4000-8000-000000000002",
        tenant_id: tenant,
        minutes: 5,
        amount_ms: 300000,
        reason: "Điều chỉnh QA",
        status,
        created_at: "2026-10-01T00:00:00Z",
        updated_at: "2026-10-01T00:00:00Z",
      });
      await page.route("**/api/v1/platform-admin/**", (route) => {
        const request = route.request(),
          pathname = new URL(request.url()).pathname;
        if (pathname.endsWith("/credit-summary"))
          return route.fulfill({
            json: { balance_ms: 60000, granted_ms: 60000, used_ms: 0, outstanding_lease_ms: 0 },
          });
        if (request.method() === "POST") {
          writes++;
          if (pathname.endsWith("/dispatch")) status = "granted";
        }
        return route.fulfill({ json: { command: command() } });
      });
      await page.goto(origin + "/tools/fixtures/review-manual-credit.html", {
        waitUntil: "networkidle",
      });
      await page.getByLabel("Mã doanh nghiệp (UUID)", { exact: true }).fill(tenant);
      await page.getByRole("button", { name: "Đọc số dư các ví", exact: true }).click();
      await page.getByLabel("Số phút live", { exact: true }).fill("5");
      await page.getByLabel("Lý do", { exact: true }).fill("Điều chỉnh QA");
      await page.getByRole("button", { name: "Tạo nháp để xem lại", exact: true }).click();
      await page.getByRole("checkbox").check();
      assert.equal(
        await page.getByRole("button", { name: "Tạo lệnh mới", exact: true }).count(),
        0,
      );
      await page.getByRole("button", { name: "Xác nhận thực hiện", exact: true }).click();
      await page.getByRole("button", { name: "Tạo lệnh mới", exact: true }).click();
      assert.equal(writes, 2, "new grant reset sends no write");
      assert.equal(
        await page.getByLabel("Mã doanh nghiệp (UUID)", { exact: true }).isEnabled(),
        true,
      );
      assert.equal(
        await page.getByLabel("Số phút live", { exact: true }).count(),
        0,
        "new grant requires fresh balance lookup",
      );
      await page.getByRole("button", { name: "Đọc số dư các ví", exact: true }).click();
      await page.getByLabel("Số phút live", { exact: true }).waitFor();
      assert.equal(await page.getByLabel("Số phút live", { exact: true }).inputValue(), "");
      assert.equal(await page.getByLabel("Lý do", { exact: true }).inputValue(), "");
      assert.deepEqual(errors, []);
      console.log(
        `PASS review auth/admin ${width}: Unicode registration, terminal grant reset and fresh review`,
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
