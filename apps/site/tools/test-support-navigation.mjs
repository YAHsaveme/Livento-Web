import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const cwd = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const origin = "http://127.0.0.1:4194";
const output = path.resolve(cwd, "../../output/playwright/ux-next-navigation");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "4194"],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (chunk) => {
  log += chunk;
});
server.stderr.on("data", (chunk) => {
  log += chunk;
});
try {
  for (let i = 0; i < 180; i++) {
    if (server.exitCode !== null) throw new Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  browser = await chromium.launch({ headless: true });
  mkdirSync(output, { recursive: true });
  for (const width of [390, 1280])
    for (const loggedIn of [true, false]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.route("**/api/v1/auth/refresh", (route) =>
        route.fulfill({
          status: loggedIn ? 200 : 401,
          json: {
            success: loggedIn,
            data: loggedIn ? { access_token: "fixture", expires_in: 900 } : null,
          },
        }),
      );
      await page.goto(origin + "/tro-giup");
      const cookies = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
      if (await cookies.isVisible()) await cookies.click();
      if (width === 390) await page.getByRole("button", { name: "Mở menu", exact: true }).click();
      const header =
        width === 390 ? page.locator("#mobile-menu") : page.locator(".site-header-actions");
      if (loggedIn) await header.getByRole("link", { name: "Vào Studio", exact: true }).waitFor();
      else {
        const login = header.getByRole("link", { name: "Đăng nhập", exact: true });
        await login.waitFor();
        assert.equal(
          new URL(await login.getAttribute("href"), origin).searchParams.get("returnTo"),
          "/studio",
        );
      }
      if (width === 390) await page.getByRole("button", { name: "Đóng menu", exact: true }).click();
      const help = page.getByRole("button", { name: "Trợ giúp", exact: true });
      await help.click();
      assert.equal(
        await page.getByRole("link", { name: "Email", exact: true }).getAttribute("href"),
        "mailto:support@livento.id.vn",
      );
      const feedback = page.getByRole("link", { name: "Góp ý", exact: true });
      assert.equal(await feedback.count(), loggedIn ? 1 : 0);
      if (loggedIn) {
        const url = new URL(await feedback.getAttribute("href"));
        assert.equal(url.pathname, "/studio");
        assert.equal(url.searchParams.get("feedback"), "1");
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      await page.screenshot({
        path: path.join(output, `${width}-${loggedIn ? "session" : "guest"}.png`),
        fullPage: true,
      });
      await page.keyboard.press("Escape");
      assert.equal(await help.getAttribute("aria-expanded"), "false");
      assert.equal(await help.evaluate((el) => el === document.activeElement), true);
      await page.close();
      console.log(`PASS Next navigation ${width} session=${loggedIn}`);
    }
} finally {
  await browser?.close();
  server.kill();
}
