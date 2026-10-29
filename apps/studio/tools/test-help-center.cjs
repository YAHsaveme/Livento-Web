const assert = require("node:assert/strict");
const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = 46196;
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
    env: { ...process.env, VITE_LIVENTO_WEB_ANALYTICS: "enabled" },
  },
);
let log = "",
  browser;
server.stdout.on("data", (data) => (log += data));
server.stderr.on("data", (data) => (log += data));
(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const failures = [];
      page.on("pageerror", (error) => failures.push(error.message));
      await page.route("**/api/v1/**", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: '{"success":true,"data":[]}',
        }),
      );
      await page.goto(origin + "/tro-giup", { waitUntil: "networkidle" });
      await page
        .getByRole("heading", { name: "Trung tâm trợ giúp", exact: true })
        .waitFor()
        .catch(async (error) => {
          console.error({
            failures,
            body: (await page.locator("body").innerText()).slice(0, 1500),
            server: log.slice(-2500),
          });
          throw error;
        });
      const necessaryCookies = page.getByRole("button", {
        name: "Chỉ cookie cần thiết",
        exact: true,
      });
      if (await necessaryCookies.isVisible()) await necessaryCookies.click();
      const search = page.getByRole("searchbox", { name: "Bạn cần hỗ trợ việc gì?" });
      await search.fill("xuat du lieu");
      const exportArticle = page.locator("#xuat-du-lieu");
      await exportArticle.locator("summary").click();
      await exportArticle.getByText("File media", { exact: false }).waitFor();
      assert.ok((await exportArticle.getAttribute("open")) !== null);
      await search.fill("khongcobaivietnay");
      await page.getByRole("heading", { name: "Chưa tìm thấy hướng dẫn phù hợp" }).waitFor();
      await page.getByRole("button", { name: "Xem tất cả hướng dẫn" }).click();
      await page.getByRole("button", { name: "Thanh toán", exact: true }).click();
      assert.equal(await page.locator(".help-articles details").count(), 3);
      await page.getByRole("button", { name: "Tất cả", exact: true }).click();
      await page.goto(origin + "/tro-giup#xac-minh-email", { waitUntil: "networkidle" });
      await page.locator("#xac-minh-email[open]").waitFor();
      const summary = page.locator("#xac-minh-email summary");
      await summary.focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => !document.querySelector("#xac-minh-email").open);
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.querySelector("#xac-minh-email").open);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      assert.deepEqual(failures, []);
      mkdirSync(path.join(cwd, "test-results/help"), { recursive: true });
      await page.screenshot({
        path: path.join(cwd, `test-results/help/help-${width}.png`),
        fullPage: true,
      });
      await page.close();
      console.log(`PASS help center ${width}px: search/filter/empty/anchor/keyboard/no-overflow`);
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
