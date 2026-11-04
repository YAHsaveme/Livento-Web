import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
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
  const browserPath =
    process.env.LIVENTO_BROWSER_PATH ||
    [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].find((candidate) => existsSync(candidate));
  browser = await chromium.launch({ headless: true, executablePath: browserPath });
  mkdirSync(output, { recursive: true });
  for (const width of [320, 360, 390, 430, 1280])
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
      if (width <= 430) await page.getByRole("button", { name: "Mở menu", exact: true }).click();
      const header =
        width <= 430 ? page.locator("#mobile-menu") : page.locator(".site-header-actions");
      if (loggedIn) await header.getByRole("link", { name: "Vào Studio", exact: true }).waitFor();
      else {
        const login = header.getByRole("link", { name: "Đăng nhập", exact: true });
        await login.waitFor();
        assert.equal(
          new URL(await login.getAttribute("href"), origin).searchParams.get("returnTo"),
          "/studio",
        );
      }
      if (width <= 430) await page.getByRole("button", { name: "Đóng menu", exact: true }).click();
      const assistant = page.locator(".assistant-launcher");
      await assistant.click();
      await page.locator(".assistant-panel").waitFor({ state: "visible" });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      await page.screenshot({
        path: path.join(output, `${width}-${loggedIn ? "session" : "guest"}.png`),
        fullPage: true,
      });
      await page.keyboard.press("Escape");
      await page.locator(".assistant-panel").waitFor({ state: "detached" });
      assert.equal(await assistant.getAttribute("aria-expanded"), "false");
      assert.equal(await assistant.evaluate((el) => el === document.activeElement), true);

      await page.goto(origin + "/studio");
      const launcherNav = page.getByRole("navigation", { name: "Điều hướng Studio" });
      const launcherHome = launcherNav.getByRole("link", { name: "Trang chủ", exact: true });
      const launcherEmail = launcherNav.getByRole("link", { name: /Gửi email đến/ });
      const launcherPhone = launcherNav.getByRole("link", { name: /Gọi Hotline/ });
      assert.equal(await launcherHome.isVisible(), true, `${width}px: Studio launcher home hidden`);
      assert.equal(
        await launcherEmail.isVisible(),
        true,
        `${width}px: Studio launcher email hidden`,
      );
      assert.equal(
        await launcherPhone.isVisible(),
        true,
        `${width}px: Studio launcher phone hidden`,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `${width}px: Studio launcher overflows`,
      );
      await page.close();
      console.log(`PASS Next navigation ${width} session=${loggedIn}`);
    }
} finally {
  await browser?.close();
  server.kill();
}
