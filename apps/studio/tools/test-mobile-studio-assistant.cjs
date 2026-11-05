const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46220";
const browserPath =
  process.env.LIVENTO_BROWSER_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find((candidate) => fs.existsSync(candidate));

const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46220",
    "--strictPort",
  ],
  {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      VITE_LIVENTO_ENABLE_DEMO_DATA: "true",
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "true",
    },
  },
);
let log = "";
server.stdout.on("data", (chunk) => (log += chunk));
server.stderr.on("data", (chunk) => (log += chunk));

(async () => {
  let browser;
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true, executablePath: browserPath });
    for (const width of [320, 390, 430]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(origin + "/studio?module=live-studio");
      await page.locator(".topbar").waitFor({ state: "visible" });

      const launcher = page.locator(
        ".studio-workspace-layout > .livento-assistant .assistant-launcher",
      );
      assert.equal(
        await launcher.isVisible(),
        false,
        `${width}px: floating assistant launcher covers Studio`,
      );

      const menu = page.locator(".mobile-topbar-actions > summary");
      await menu.click();
      const support = page.getByRole("button", { name: /Trợ lý AI LIVENTO/ });
      await support.waitFor({ state: "visible" });
      await support.click();

      const panel = page.locator("#studio-assistant-panel");
      await panel.waitFor({ state: "visible" });
      const rect = await panel.evaluate((element) => element.getBoundingClientRect().toJSON());
      assert.ok(
        rect.left >= -1 && rect.right <= width + 1,
        `${width}px: assistant panel clips horizontally`,
      );
      assert.ok(
        rect.top >= -1 && rect.bottom <= 845,
        `${width}px: assistant panel clips vertically`,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );

      await page.keyboard.press("Escape");
      await panel.waitFor({ state: "detached" });
      assert.deepEqual(errors, [], `${width}px: page errors ${JSON.stringify(errors)}`);
      await page.close();
      console.log(`PASS mobile Studio assistant ${width}`);
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
