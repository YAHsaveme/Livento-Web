// Real registration -> restricted account -> verification -> first workspace.
// All APIs/SMTP are fixtures; no provider request or real email/payment is made.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_COMPLETION_WEB_PORT || 46194);
const origin = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      VITE_LIVENTO_WEB_ANALYTICS: "enabled",
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
      VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
    },
  },
);
let log = "",
  browser;
server.stdout.on("data", (s) => (log += s));
server.stderr.on("data", (s) => (log += s));
function jwt(verified, legalVersion) {
  return `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ user_id: "10000000-0000-4000-8000-000000000001", email_verified: verified, legal_version: legalVersion, exp: Math.floor(Date.now() / 1000) + 900 })).toString("base64url")}.fixture`;
}
(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      let verified = false,
        legal = "2026-10-21",
        created = 0,
        createdName = "",
        serverWorkspaceName = "",
        sends = 0;
      const pair = () => ({ access_token: jwt(verified, legal), expires_in: 900 });
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.route("**/api/v1/**", async (route) => {
        const req = route.request(),
          u = new URL(req.url()),
          p = u.pathname;
        let body = {};
        try {
          body = req.postDataJSON() || {};
        } catch {}
        const ok = (data, status = 200) => route.fulfill({ status, json: { success: true, data } });
        if (p === "/api/v1/auth/register") {
          assert.equal(body.legal_version, legal);
          assert.equal(body.workspace_name, "Test business");
          serverWorkspaceName = body.workspace_name;
          return ok({ id: "fixture-user", email: body.email }, 201);
        }
        if (p === "/api/v1/auth/login" || p === "/api/v1/auth/refresh") return ok(pair());
        if (p === "/api/v1/auth/me")
          return ok({
            email: "fixture@invalid.test",
            email_verified: verified,
            legal_version: legal,
            required_legal_version: "2026-10-21",
            pending_workspace_name: serverWorkspaceName,
          });
        if (p === "/api/v1/auth/me/verification") {
          sends++;
          return ok({ status: "accepted" }, 202);
        }
        if (p === "/api/v1/auth/me/verify-email") {
          if (body.code !== "123456")
            return route.fulfill({
              status: 400,
              json: {
                success: false,
                error: {
                  code: "INVALID_VERIFICATION_CODE",
                  message: "Mã không đúng hoặc đã hết hạn.",
                },
              },
            });
          verified = true;
          return ok(pair());
        }
        if (p === "/api/v1/tenants/workspaces/") {
          assert.equal(
            verified,
            true,
            "workspace endpoints must not be called before verification",
          );
          if (req.method() === "POST") {
            created++;
            createdName = body.name;
            return ok({ id: "workspace", name: body.name, slug: body.slug }, 201);
          }
          return ok(created ? [{ id: "workspace", name: "Test business" }] : []);
        }
        return ok([]);
      });
      await page.route("**/healthz", (route) => route.fulfill({ json: { status: "ok" } }));
      await page.goto(origin + "/dang-ky");
      await page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true }).click();
      await page.locator("#register-name").fill("Test Person");
      await page.locator("#register-email").fill("fixture@invalid.test");
      await page.locator("#register-workspace").fill("Test business");
      await page.locator("#register-password").fill("Fixture-Pass-2026!");
      await page.locator("#register-confirmation").fill("Fixture-Pass-2026!");
      await page.locator(".auth-terms input").check();
      await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
      await page
        .getByRole("heading", { name: "Xác minh trước khi bắt đầu", exact: true })
        .waitFor();
      assert.equal(created, 0);
      await page
        .getByRole("button", { name: "Nhận mã xác minh / Gửi lại mã", exact: true })
        .click();
      await page.getByRole("status").filter({ hasText: "Đã yêu cầu gửi mã" }).waitFor();
      assert.equal(sends, 1);
      await page.locator("#verification-code").fill("000000");
      await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "Mã không đúng" }).waitFor();
      assert.equal(created, 0);
      await page.locator("#verification-code").fill("123456");
      await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
      await page.getByText("Email đã xác minh.", { exact: true }).waitFor();
      // Simulate verifying in another browser: the tab's own copy of the name is gone, the API still has it.
      await page.evaluate(() => sessionStorage.removeItem("livento.pending_workspace_name"));
      await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
      await page.waitForURL(origin + "/studio");
      assert.equal(created, 1);
      assert.equal(createdName, "Test business");
      await page.close();
      console.log(
        `PASS ${width}: registration, consent, required verification, invalid code, resend and first workspace`,
      );
    }
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    const fs = require("node:fs");
    page.on("pageerror", (e) => console.error("BILLING_FIXTURE_PAGE_ERROR", e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.error("BILLING_FIXTURE_CONSOLE", m.text());
    });
    let productPages = 0;
    await page.route("**/api/v1/**", async (route) => {
      const url = new URL(route.request().url()),
        p = url.pathname;
      const ok = (data) => route.fulfill({ json: { success: true, data } });
      if (p.endsWith("/receipt"))
        return route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><title>Fixture receipt</title><p>Không phải hóa đơn VAT</p>",
        });
      if (p === "/api/v1/auth/me/export")
        return route.fulfill({
          json: {
            scope: "account_profile_and_memberships",
            account: { email: "fixture@invalid.test" },
          },
        });
      if (p.endsWith("/data-export")) {
        const resource = url.searchParams.get("resource");
        if (resource === "products") productPages++;
        return ok({
          resource,
          records: [{ id: url.searchParams.has("after") ? "second" : "first" }],
          next_cursor: resource === "products" && !url.searchParams.has("after") ? "next-page" : "",
        });
      }
      return ok({
        orders: [
          {
            id: "fixture-order",
            plan_code: "=SUM(1,2)",
            amount_vnd: 49000,
            status: "paid",
            created_at: "2026-10-21T00:00:00Z",
            paid_at: "2026-10-21T00:01:00Z",
            credit_grant_ms: 300000,
            credit_grant_status: "granted",
          },
        ],
        has_more: false,
      });
    });
    await page.goto(origin + "/tools/fixtures/billing-completion.html");
    try {
      await page.getByRole("button", { name: "Tải biên nhận", exact: true }).waitFor();
    } catch (error) {
      console.error("BILLING_FIXTURE_BODY", await page.locator("body").innerText());
      console.error("BILLING_FIXTURE_HTML", (await page.content()).slice(0, 700));
      throw error;
    }
    let next = page.waitForEvent("download");
    await page.getByRole("button", { name: "Tải biên nhận", exact: true }).click();
    let downloaded = await next;
    assert.equal(downloaded.suggestedFilename(), "livento-receipt-fixture-order.html");
    assert.match(fs.readFileSync(await downloaded.path(), "utf8"), /Không phải hóa đơn VAT/);
    next = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất lịch sử thanh toán CSV", exact: true }).click();
    downloaded = await next;
    assert.match(fs.readFileSync(await downloaded.path(), "utf8"), /"'=SUM\(1,2\)"/);
    next = page.waitForEvent("download");
    await page.getByRole("button", { name: "Xuất dữ liệu tài khoản", exact: true }).click();
    downloaded = await next;
    assert.equal(
      JSON.parse(fs.readFileSync(await downloaded.path(), "utf8")).scope,
      "account_profile_and_memberships",
    );
    next = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Xuất dữ liệu không gian làm việc", exact: true })
      .click();
    downloaded = await next;
    const exported = JSON.parse(fs.readFileSync(await downloaded.path(), "utf8"));
    assert.equal(exported.products.length, 2);
    assert.equal(productPages, 2);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      "billing mobile overflow",
    );
    await page.close();
    console.log(
      "PASS billing: receipt, formula-safe CSV, account export and multi-page owner export at390px",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
