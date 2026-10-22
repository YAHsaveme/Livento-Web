const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, ".."),
  origin = "http://127.0.0.1:46206";
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46206",
    "--strictPort",
  ],
  {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      VITE_SESSION_HISTORY_ENABLED: "true",
      VITE_NOTIFICATION_INBOX_ENABLED: "true",
    },
  },
);
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
const jwt = () =>
  `h.${Buffer.from(JSON.stringify({ user_id: "owner-test", email_verified: true, legal_version: "2026-10-21", exp: Math.floor(Date.now() / 1000) + 900 })).toString("base64url")}.fixture`;
(async () => {
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      // Vite fixtures attach styles after document navigation; disable only native
      // cross-document animation in this harness, keeping all app errors fatal.
      await page.route("**/src/site/site.scss", async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          body: (await response.text()).replaceAll("navigation: auto", "navigation: none"),
        });
      });
      let resetCalls = 0,
        sendCalls = 0,
        logoutFails = true,
        refreshFails = false,
        refresh401 = false,
        resetDown = false,
        resetStatus = 0,
        logoutAborts = true,
        workspacesDown = false,
        logoutOk = 0;
      const clientHeaders = [];
      const plan = {
        id: "qa",
        code: "qa",
        name: "Gói giả",
        amount_vnd: 10000,
        original_amount_vnd: 10000,
        billing_period_unit: "month",
        billing_period_count: 1,
        features: [],
        checkout_enabled: true,
      };
      await page.route("**/healthz**", (route) => route.fulfill({ json: { status: "ok" } }));
      await page.route("**/api/v1/**", (route) => {
        const req = route.request(),
          p = new URL(req.url()).pathname;
        const ok = (data) => route.fulfill({ json: { success: true, data } });
        if (p.endsWith("/auth/forgot-password")) {
          sendCalls++;
          return ok({ sent: true });
        }
        if (p.endsWith("/auth/reset-password")) {
          if (resetDown || resetStatus)
            return route.fulfill({
              status: resetStatus || 503,
              json: { success: false, error: { code: "UNAVAILABLE", message: "temporary" } },
            });
          resetCalls++;
          const body = req.postDataJSON();
          assert.equal(body.email, "fixture@invalid.test");
          assert.equal(body.new_password, "New-Password-2026!");
          return body.otp === "123456"
            ? ok({ message: "reset" })
            : route.fulfill({
                status: 401,
                json: { success: false, error: { code: "UNAUTHORIZED", message: "invalid otp" } },
              });
        }
        if (p.endsWith("/auth/refresh") || p.endsWith("/auth/logout"))
          clientHeaders.push(req.headers()["x-livento-client"]);
        if (p.endsWith("/auth/refresh") && refresh401)
          return route.fulfill({
            status: 401,
            json: { success: false, error: { code: "UNAUTHORIZED", message: "expired" } },
          });
        if (p.endsWith("/auth/refresh"))
          return refreshFails
            ? route.fulfill({
                status: 503,
                json: { success: false, error: { code: "UNAVAILABLE", message: "temporary" } },
              })
            : ok({ access_token: jwt(), expires_in: 900 });
        if (p.endsWith("/auth/logout") && logoutAborts) return route.abort("failed");
        if (p.endsWith("/auth/logout"))
          return logoutFails
            ? route.fulfill({
                status: 503,
                json: { success: false, error: { code: "UNAVAILABLE", message: "temporary" } },
              })
            : (logoutOk++, ok({ message: "logged out" }));
        if (p.endsWith("/customer/plans")) return ok([plan]);
        if (p.endsWith("/customer/topups")) return ok([]);
        if (p.endsWith("/tenants/workspaces/") && workspacesDown)
          return route.fulfill({
            status: 503,
            json: { success: false, error: { code: "UNAVAILABLE", message: "temporary" } },
          });
        if (p.endsWith("/tenants/workspaces/"))
          return ok([{ id: "tenant-fixture", name: "Workspace fixture" }]);
        if (p.includes("/billing/orders")) return ok({ orders: [], has_more: false });
        if (p.includes("/notifications/"))
          return ok({ items: [], next_cursor: "", unread_count: 0 });
        return ok([]);
      });
      await page.goto(origin + "/quen-mat-khau", { waitUntil: "networkidle" });
      const cookie = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
      if (await cookie.count()) await cookie.click();
      await page.getByLabel("Email tài khoản", { exact: true }).fill("fixture@invalid.test");
      await page.getByRole("button", { name: "Gửi hướng dẫn", exact: true }).click();
      await page.getByLabel("Mã xác nhận", { exact: true }).fill("000000");
      await page.locator("#reset-password").fill("New-Password-2026!");
      await page.locator("#reset-confirmation").fill("different");
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "chưa khớp" }).waitFor();
      assert.equal(resetCalls, 0);
      await page.locator("#reset-confirmation").fill("New-Password-2026!");
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "Mã không đúng" }).waitFor();
      // Weak password: client blocks it (no request), message is about the password rule.
      await page.locator("#reset-password").fill("alllowercase12");
      await page.locator("#reset-confirmation").fill("alllowercase12");
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "ba nhóm" }).waitFor();
      assert.equal(resetCalls, 1);
      await page.locator("#reset-password").fill("New-Password-2026!");
      await page.locator("#reset-confirmation").fill("New-Password-2026!");
      // Server 400 must not be shown as a wrong code; 429 keeps the entered data.
      resetStatus = 400;
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "ba nhóm" }).waitFor();
      assert.doesNotMatch(await page.getByRole("alert").innerText(), /Mã không đúng/);
      resetStatus = 429;
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "đợi một phút" }).waitFor();
      assert.equal(await page.locator("#reset-password").inputValue(), "New-Password-2026!");
      resetStatus = 0;
      resetDown = true;
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("alert").waitFor();
      assert.doesNotMatch(await page.getByRole("alert").innerText(), /Mã không đúng/);
      assert.equal(await page.getByLabel("Mã xác nhận", { exact: true }).inputValue(), "000000");
      resetDown = false;
      await page.getByRole("button", { name: "Gửi lại mã", exact: true }).click();
      assert.equal(sendCalls, 2);
      await page.getByLabel("Mã xác nhận", { exact: true }).fill("123456");
      await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
      await page.getByRole("heading", { name: "Đã đặt lại mật khẩu" }).waitFor();
      assert.equal(resetCalls, 2);
      // API redirects failed Google callbacks to /dang-nhap?error=oauth_failed.
      await page.goto(origin + "/dang-nhap?error=oauth_failed&returnTo=%2Fstudio", {
        waitUntil: "networkidle",
      });
      await page
        .getByRole("alert")
        .filter({ hasText: "Đăng nhập Google chưa thành công" })
        .waitFor();
      assert.equal(new URL(page.url()).searchParams.get("error"), null);
      assert.equal(new URL(page.url()).searchParams.get("returnTo"), "/studio");
      // Successful OAuth browser landing refreshes cookies and preserves invitation return path.
      await page.goto(
        origin +
          "/dang-nhap?oauth=complete&returnTo=" +
          encodeURIComponent("/tham-gia?token=fixture"),
        { waitUntil: "networkidle" },
      );
      await page.getByRole("heading", { name: "Xác nhận tham gia", exact: true }).waitFor();
      await page.goto(origin + "/tham-gia", { waitUntil: "networkidle" });
      await page.getByRole("alert").waitFor();
      assert.equal(await page.getByRole("button", { name: "Thử lại lời mời" }).count(), 0);
      refreshFails = true;
      await page.goto(origin + "/tham-gia?token=fixture", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Thử lại lời mời", exact: true }).waitFor();
      refreshFails = false;
      await page.getByRole("button", { name: "Thử lại lời mời", exact: true }).click();
      await page.getByRole("heading", { name: "Xác nhận tham gia", exact: true }).waitFor();
      refreshFails = true;
      await page.goto(origin + "/thanh-toan?plan=qa", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Thử tải lại thanh toán", exact: true }).waitFor();
      refreshFails = false;
      refresh401 = true;
      await page.getByRole("button", { name: "Thử tải lại thanh toán", exact: true }).click();
      await page.getByText("Đăng nhập để tiếp tục").waitFor();
      refresh401 = false;
      refreshFails = true;
      await page.goto(origin + "/thanh-toan?plan=qa", { waitUntil: "networkidle" });
      refreshFails = false;
      await page.getByRole("button", { name: "Thử tải lại thanh toán", exact: true }).click();
      await page.getByRole("button", { name: /Thanh toán.*qua PayOS/ }).waitFor();
      // Workspace list 503 after a valid session: retry only, no create-business form.
      workspacesDown = true;
      await page.goto(origin + "/thanh-toan?plan=qa", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Thử tải lại thanh toán", exact: true }).waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Tạo doanh nghiệp và tiếp tục" }).count(),
        0,
      );
      workspacesDown = false;
      await page.getByRole("button", { name: "Thử tải lại thanh toán", exact: true }).click();
      await page.getByLabel("Doanh nghiệp thanh toán").waitFor();
      await page.route(origin + "/studio**", async (route) =>
        route.fulfill({
          response: await route.fetch({ url: origin + "/tools/fixtures/qa-journeys.html" }),
        }),
      );
      await page.goto(origin + "/studio?empty=1", { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Tạo workspace đầu tiên" }).waitFor();
      await page.getByLabel("Tên doanh nghiệp", { exact: true }).fill("Workspace mới");
      await page.evaluate(() => sessionStorage.removeItem("qa-create-calls"));
      await page.getByRole("button", { name: "Tạo workspace và tiếp tục", exact: true }).dblclick();
      await page.getByLabel("Workspace đang sử dụng", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => sessionStorage.getItem("qa-create-calls")), "1");
      assert.match(
        await page.evaluate(() => sessionStorage.getItem("qa-create-key")),
        /^web-workspace-/,
      );
      await page
        .getByLabel("Workspace đang sử dụng", { exact: true })
        .selectOption("tenant-fashion-002");
      await page.waitForURL("**workspace=tenant-fashion-002");
      await page.getByLabel("Workspace đang sử dụng", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("Workspace đang sử dụng", { exact: true }).inputValue(),
        "tenant-fashion-002",
      );
      await page.goto(origin + "/studio", { waitUntil: "networkidle" });
      assert.equal(
        await page.getByLabel("Workspace đang sử dụng", { exact: true }).inputValue(),
        "tenant-fashion-002",
      );
      await page.goto(origin + "/studio?active=1", { waitUntil: "networkidle" });
      assert.equal(
        await page.getByLabel("Workspace đang sử dụng", { exact: true }).isDisabled(),
        true,
      );
      await page.goto(origin + "/studio", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "Chưa thể đăng xuất" }).waitFor();
      assert.ok(new URL(page.url()).pathname === "/studio");
      logoutAborts = false;
      await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "Chưa thể đăng xuất" }).waitFor();
      logoutFails = false;
      await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
      await page.waitForURL("**/dang-nhap");
      assert.equal(logoutOk, 1);
      assert.ok(clientHeaders.length >= 2);
      assert.ok(clientHeaders.every((h) => h === "web"));
      assert.equal(
        await page.evaluate(() => sessionStorage.getItem("livento.studio.workspace")),
        null,
      );
      assert.deepEqual(errors, []);
      fs.mkdirSync(path.join(cwd, "test-results/qa-journeys"), { recursive: true });
      await page.screenshot({
        path: path.join(cwd, `test-results/qa-journeys/login-${width}.png`),
      });
      console.log(
        `PASS QA journeys ${width}: reset OTP/mismatch/retry, Google return, invitation503, checkout503, empty workspace, switch/reload, live guard, logout503/success`,
      );
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  console.error(log);
  process.exitCode = 1;
});
