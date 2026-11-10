const assert = require("node:assert/strict");
const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46198";
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46198",
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (data) => (log += data));
server.stderr.on("data", (data) => (log += data));
const item = (title, read = false) => ({
  id: "00000000-0000-4000-8000-000000000001",
  kind: "credit_granted",
  title,
  plain_text: "Số dư đã được ghi nhận cho không gian làm việc.",
  severity: "info",
  created_at: "2026-10-22T00:00:00Z",
  expires_at: "2027-01-20T00:00:00Z",
  read_at: read ? "2026-10-22T00:01:00Z" : null,
  action: { kind: "usage", resource_id: null },
  data_origin: "operational",
  outcome: "",
});
(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      let read = false,
        puts = 0,
        deny = false,
        denyRead = false,
        held = 0,
        fail = false,
        slow = false,
        release;
      let pending = new Promise((r) => (release = r));
      let releaseDeniedRead;
      const deniedRead = new Promise((r) => (releaseDeniedRead = r));
      await page.route("**/api/v1/**", async (route) => {
        const request = route.request(),
          url = new URL(request.url());
        const isB = url.pathname.includes("workspace-b");
        const data = {
          items: [item(isB ? "Thông báo B" : "Thông báo A", read)],
          next_cursor: "",
          unread_count: read ? 0 : 1,
        };
        if (request.method() === "PUT") {
          puts++;
          assert.equal(request.postData(), null);
          if (denyRead) {
            await deniedRead;
            await route.fulfill({
              status: 403,
              json: { success: false, error: { code: "FORBIDDEN", message: "denied" } },
            });
            return;
          }
          read = true;
          await route.fulfill({
            json: {
              success: true,
              data: { id: data.items[0].id, read_at: "2026-10-22T00:01:00Z", unread_count: 0 },
            },
          });
          return;
        }
        if (slow && !isB) {
          held++;
          await pending;
        }
        try {
          await route.fulfill(
            deny || fail
              ? {
                  status: deny ? 403 : 500,
                  json: {
                    success: false,
                    error: {
                      code: deny ? "FORBIDDEN" : "INTERNAL",
                      message: "private-server-detail",
                    },
                  },
                }
              : { json: { success: true, data } },
          );
        } catch {}
      });
      await page.goto(origin + "/tools/fixtures/notification-inbox.html", {
        waitUntil: "networkidle",
      });
      const bell = page.getByRole("button", { name: "Thông báo, 1 chưa đọc", exact: true });
      await bell.click();
      await page.getByRole("heading", { name: "Thông báo không gian làm việc" }).waitFor();
      assert.equal(puts, 0);
      await page.getByText("Thông báo A", { exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await bell.waitFor();
      assert.equal(await bell.evaluate((el) => document.activeElement === el), true);
      await bell.click();
      await page.getByRole("button", { name: "Đánh dấu đã đọc: Thông báo A" }).click();
      await page.getByRole("button", { name: "Thông báo, 0 chưa đọc", exact: true }).waitFor();
      assert.equal(puts, 1);
      assert.equal(await page.getByText("Chưa đọc", { exact: true }).count(), 0);
      await page.getByRole("button", { name: "Xem số dư", exact: true }).click();
      await page.getByText("Đi tới usage", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Thông báo, 0 chưa đọc", exact: true }).click();
      fail = true;
      await page.getByRole("button", { name: "Làm mới từ trang đầu" }).click();
      await page.getByRole("alert").waitFor();
      assert.ok((await page.locator(".notification-dialog").innerText()).includes("Thông báo A"));
      assert.ok(!(await page.locator("body").innerText()).includes("private-server-detail"));
      fail = false;
      slow = true;
      await page.getByRole("button", { name: "Thử tải lại thông báo" }).click();
      await page.getByRole("button", { name: "Chuyển workspace B" }).click();
      await page.getByRole("button", { name: "Thông báo, 0 chưa đọc", exact: true }).click();
      await page.getByText("Thông báo B", { exact: true }).waitFor();
      release();
      await page.waitForTimeout(150);
      assert.ok(!(await page.locator(".notification-dialog").innerText()).includes("Thông báo A"));
      mkdirSync(path.join(cwd, "test-results/inbox"), { recursive: true });
      await page.screenshot({
        path: path.join(cwd, `test-results/inbox/${width}.png`),
        fullPage: true,
      });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      deny = true;
      await page.getByRole("button", { name: "Làm mới từ trang đầu" }).click();
      await page
        .getByText("Bạn không còn quyền xem thông báo trong không gian làm việc này.")
        .waitFor();
      assert.equal(await page.getByText("Thông báo B", { exact: true }).count(), 0);
      await page
        .getByRole("button", { name: "Thông báo, chưa tải được số chưa đọc", exact: true })
        .waitFor();
      await page.getByRole("button", { name: "Chuyển người dùng" }).click();
      assert.equal(await page.locator(".notification-dialog").count(), 0);
      deny = false;
      read = false;
      slow = false;
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Thông báo, 1 chưa đọc", exact: true }).click();
      await page.getByText("Thông báo A", { exact: true }).waitFor();
      pending = new Promise((r) => (release = r));
      held = 0;
      slow = true;
      denyRead = true;
      await page.getByRole("button", { name: "Đánh dấu đã đọc: Thông báo A" }).click();
      await page.getByRole("button", { name: "Làm mới từ trang đầu" }).click();
      for (let i = 0; i < 100 && held === 0; i++) await page.waitForTimeout(20);
      assert.ok(held > 0, "deferred list request must be in flight before read denial");
      releaseDeniedRead();
      await page
        .getByText("Bạn không còn quyền xem thông báo trong không gian làm việc này.")
        .waitFor();
      release();
      await page.waitForTimeout(150);
      assert.equal(
        await page.getByText("Thông báo A", { exact: true }).count(),
        0,
        "old list must not restore denied private data",
      );
      await page
        .getByRole("button", { name: "Thông báo, chưa tải được số chưa đọc", exact: true })
        .waitFor();
      await page.close();
      console.log(
        `PASS inbox ${width}: explicit read, finite action, retry, tenant race, revoked permission, identity reset, focus and overflow`,
      );
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  console.error(log);
  process.exitCode = 1;
});
