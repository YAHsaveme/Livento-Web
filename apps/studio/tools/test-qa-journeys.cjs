const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, ".."),
  origin = `http://127.0.0.1:${process.env.LIVENTO_QA_PORT || 46206}`;
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(process.env.LIVENTO_QA_PORT || 46206),
    "--strictPort",
  ],
  {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      VITE_LIVENTO_WEB_ANALYTICS: "enabled",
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
      const checkoutKeys = [];
      const tenantB = "22222222-2222-4222-8222-222222222222";
      const orderID = "33333333-3333-4333-8333-333333333333";
      let grantStatus = "pending";
      let staleCheckout = false;
      let staleStatus = "pending";
      const staleID = "72000000-0000-4000-8000-0000000000aa";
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
        if (p.endsWith("/customer/topups"))
          return ok([
            {
              ...plan,
              code: "topup-qa",
              name: "Nạp 60 phút",
              product_kind: "topup",
              live_credit_minutes: 60,
            },
          ]);
        if (p.endsWith("/invitations/accept"))
          return ok({ tenant_id: tenantB, user_id: "owner-test", role: "operator" });
        if (p.endsWith("/tenants/workspaces/") && workspacesDown)
          return route.fulfill({
            status: 503,
            json: { success: false, error: { code: "UNAVAILABLE", message: "temporary" } },
          });
        if (p.endsWith("/tenants/workspaces/"))
          return ok([
            { id: "tenant-fixture", name: "Workspace fixture" },
            { id: tenantB, name: "Không gian làm việc B" },
          ]);
        if (p.endsWith("/billing/checkout")) {
          assert.ok(p.includes(tenantB), "checkout must purchase for selected workspace B");
          assert.equal(req.postDataJSON().plan_code, "topup-qa");
          checkoutKeys.push(req.headers()["idempotency-key"]);
          if (staleCheckout)
            return ok({
              order_id: staleID,
              provider: "payos",
              checkout_url: "https://pay.payos.vn/web/stale",
              amount_vnd: 1,
              currency: "VND",
              expires_at: "2099-01-01T00:00:00Z",
            });
          return route.abort("failed");
        }
        if (p.endsWith(`/billing/orders/${staleID}`))
          return ok({
            id: staleID,
            tenant_id: tenantB,
            plan_code: "topup-qa",
            status: staleStatus,
            amount_vnd: 1,
            credit_grant_ms: 60000,
            credit_grant_status: "pending",
          });
        if (p.endsWith(`/billing/orders/${orderID}`))
          return ok({
            id: orderID,
            tenant_id: tenantB,
            plan_code: "topup-qa",
            status: "paid",
            amount_vnd: 10000,
            credit_grant_ms: 3600000,
            credit_grant_status: grantStatus,
          });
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
      await page.getByRole("button", { name: "Chấp nhận lời mời", exact: true }).click();
      await page.getByRole("heading", { name: "Đã tham gia thành công" }).waitFor();
      assert.equal(
        await page.getByRole("link", { name: "Mở Studio" }).getAttribute("href"),
        `/studio?workspace=${tenantB}`,
      );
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
        await page.getByRole("button", { name: "Tạo không gian làm việc và tiếp tục" }).count(),
        0,
      );
      workspacesDown = false;
      await page.getByRole("button", { name: "Thử tải lại thanh toán", exact: true }).click();
      await page.getByLabel("Không gian làm việc thanh toán").waitFor();
      // Retry after a lost checkout response keeps the same attempt and workspace.
      await page.goto(origin + `/thanh-toan?plan=topup-qa&workspace=${tenantB}`, {
        waitUntil: "networkidle",
      });
      await page.getByRole("heading", { name: "Xác nhận mua thêm phút" }).waitFor();
      assert.equal(await page.getByLabel("Không gian làm việc thanh toán").inputValue(), tenantB);
      await page.getByRole("button", { name: /Thanh toán.*qua PayOS/ }).click();
      await page.getByRole("alert").waitFor();
      await page.getByRole("button", { name: /Thanh toán.*qua PayOS/ }).click();
      await page.getByRole("alert").waitFor();
      assert.equal(checkoutKeys.length, 2);
      assert.ok(checkoutKeys[0]);
      assert.equal(checkoutKeys[0], checkoutKeys[1]);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Thanh toán.*qua PayOS/ }).click();
      await page.getByRole("alert").waitFor();
      assert.equal(checkoutKeys[0], checkoutKeys[1], "retry inside one page-open keeps the key");
      assert.notEqual(
        checkoutKeys[0],
        checkoutKeys[2],
        "a reopened page is a new purchase intention",
      );
      // A reused pending order with a frozen, different price must not jump to the gateway.
      staleCheckout = true;
      await page.getByRole("button", { name: /Thanh toán.*qua PayOS/ }).click();
      await page.getByText("Đơn đã tạo:", { exact: false }).waitFor();
      await page.getByRole("button", { name: "Thanh toán theo đơn cũ", exact: true }).waitFor();
      await page
        .getByRole("button", { name: "Tạo đơn mới theo giá hiện tại", exact: true })
        .waitFor();
      assert.match(page.url(), /thanh-toan/, "no redirect before the customer confirms");
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
        true,
        "stale-order notice must not overflow horizontally",
      );
      // The warning is bound to workspace A/plan: switching workspace discards it.
      await page.getByLabel("Không gian làm việc thanh toán").selectOption("tenant-fixture");
      await page.getByText("Đơn đã tạo:", { exact: false }).waitFor({ state: "detached" });
      staleCheckout = false;
      // Result page: ?status=cancel with a still-pending order keeps the key; a paid order frees it.
      const keyed = () =>
        page.evaluate((id) => {
          let n = 0;
          for (let i = 0; i < sessionStorage.length; i++) {
            const name = sessionStorage.key(i);
            if (name?.startsWith("livento.checkout.") && sessionStorage.getItem(name)?.includes(id))
              n++;
          }
          return n;
        }, staleID);
      assert.equal(await keyed(), 1, "attempt stored with its order");
      await page.goto(
        origin +
          `/thanh-toan/ket-qua?livento_order_id=${staleID}&status=cancel&workspace=${tenantB}`,
        { waitUntil: "networkidle" },
      );
      assert.equal(await keyed(), 1, "cancel return with a pending order must not forget the key");
      staleStatus = "paid";
      await page.reload({ waitUntil: "networkidle" });
      assert.equal(await keyed(), 0, "a paid order frees its key");
      // Paid orders leave the bounded wait, expose reconciliation routes, and can recover.
      await page.clock.install();
      await page.goto(
        origin + `/thanh-toan/ket-qua?livento_order_id=${orderID}&workspace=${tenantB}`,
        { waitUntil: "networkidle" },
      );
      await page.getByRole("heading", { name: /Đã nhận thanh toán · Đang cộng số dư/ }).waitFor();
      await page.clock.setSystemTime(Date.now() + 190000);
      await page.clock.runFor(3100);
      await page
        .getByRole("heading", { name: "Đã nhận thanh toán, đang đối soát chậm", exact: true })
        .waitFor();
      await page.getByText(`Mã đơn: ${orderID}`, { exact: true }).waitFor();
      assert.match(
        await page
          .getByRole("link", { name: "Lịch sử thanh toán", exact: true })
          .getAttribute("href"),
        new RegExp(`workspace=${tenantB}`),
      );
      await page.getByRole("link", { name: "Liên hệ hỗ trợ", exact: true }).waitFor();
      grantStatus = "granted";
      await page.getByRole("button", { name: "Kiểm tra lại", exact: true }).click();
      await page.getByRole("heading", { name: /Đã cộng số dư vào/ }).waitFor();
      assert.equal(
        await page.getByRole("link", { name: "Về Studio", exact: true }).getAttribute("href"),
        `/studio?workspace=${tenantB}`,
      );
      await page.clock.resume();
      await page.route(origin + "/studio**", async (route) =>
        route.fulfill({
          response: await route.fetch({ url: origin + "/tools/fixtures/qa-journeys.html" }),
        }),
      );
      await page.goto(origin + "/studio?empty=1", { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Tạo không gian làm việc đầu tiên" }).waitFor();
      await page.getByLabel("Tên không gian làm việc", { exact: true }).fill("Workspace mới");
      await page.evaluate(() => sessionStorage.removeItem("qa-create-calls"));
      await Promise.all([
        page.getByRole("heading", { name: "Đang chuẩn bị không gian làm việc của bạn…" }).waitFor(),
        page
          .getByRole("button", { name: "Tạo không gian làm việc và tiếp tục", exact: true })
          .dblclick(),
      ]);
      assert.equal(await page.getByLabel("Tên người dẫn AI", { exact: true }).count(), 0);
      await page.getByRole("heading", { name: "Các nền tảng livestream" }).waitFor();
      const setupCount = (name) =>
        page.evaluate((key) => Number(sessionStorage.getItem("qa-setup-" + key) || 0), name);
      assert.equal(await setupCount("host"), 1);
      assert.equal(await setupCount("config"), 1);
      assert.equal(await setupCount("stream"), 1);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Các nền tảng livestream" }).waitFor();
      assert.equal(await setupCount("host"), 1, "ready workspace never creates a duplicate");
      await page.getByLabel("Không gian làm việc đang sử dụng", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => sessionStorage.getItem("qa-create-calls")), "1");
      assert.match(
        await page.evaluate(() => sessionStorage.getItem("qa-create-key")),
        /^web-workspace-/,
      );
      const clearSetup = () =>
        page.evaluate(() => {
          for (const key of Object.keys(sessionStorage))
            if (key.startsWith("qa-setup-")) sessionStorage.removeItem(key);
        });
      await clearSetup();
      await page.goto(origin + "/studio?setup=retry", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Thử lại", exact: true }).waitFor();
      assert.match(await page.getByRole("alert").innerText(), /Phần đã chuẩn bị sẽ được giữ lại/);
      await page.waitForTimeout(700);
      assert.equal(await setupCount("config"), 1, "failure must not retry automatically");
      await page.getByRole("button", { name: "Thử lại", exact: true }).dblclick();
      await page.getByRole("heading", { name: "Các nền tảng livestream" }).waitFor();
      assert.equal(await setupCount("host"), 1, "retry reuses partial host");
      assert.equal(await setupCount("config"), 2);
      assert.equal(await setupCount("stream"), 1);
      await clearSetup();
      await page.goto(origin + "/studio?setup=member", { waitUntil: "networkidle" });
      await page
        .getByText("Không gian làm việc này chưa có người dẫn AI.", { exact: false })
        .waitFor();
      assert.equal(await setupCount("host"), 0);
      assert.equal(await page.getByRole("button", { name: "Thử lại", exact: true }).count(), 0);
      await page.goto(origin + "/studio?setup=admin", { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: "Các nền tảng livestream" }).waitFor();
      assert.equal(await setupCount("host"), 1, "admin can prepare an older empty workspace");
      await page
        .getByLabel("Không gian làm việc đang sử dụng", { exact: true })
        .selectOption("tenant-fashion-002");
      await page.waitForURL("**workspace=tenant-fashion-002");
      await page.getByLabel("Không gian làm việc đang sử dụng", { exact: true }).waitFor();
      assert.equal(
        await page.getByLabel("Không gian làm việc đang sử dụng", { exact: true }).inputValue(),
        "tenant-fashion-002",
      );
      await page.goto(origin + "/studio", { waitUntil: "networkidle" });
      assert.equal(
        await page.getByLabel("Không gian làm việc đang sử dụng", { exact: true }).inputValue(),
        "tenant-fashion-002",
      );
      await page.goto(origin + "/studio?active=1", { waitUntil: "networkidle" });
      assert.equal(
        await page.getByLabel("Không gian làm việc đang sử dụng", { exact: true }).isDisabled(),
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
