// Synthetic production-shell acceptance; no account or backend dataset required.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const studio = path.resolve(__dirname, "..");
const output = path.resolve(studio, "../../output/playwright/028-platform-admin");
fs.mkdirSync(output, { recursive: true });
const base = "http://127.0.0.1:4194";
const server = spawn(
  process.execPath,
  [
    path.join(studio, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "4194",
    "--strictPort",
  ],
  {
    cwd: studio,
    windowsHide: true,
    stdio: "ignore",
    env: {
      ...process.env,
      VITE_P0_PLATFORM_ADMIN_ENABLED: "true",
      VITE_P0_PLATFORM_ADMIN_MOCK: "false",
      VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
    },
  },
);
async function ready() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Local attachment server failed");
    try {
      if ((await fetch(base)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Local attachment server timed out");
}
(async () => {
  let browser;
  try {
    await ready();
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280, 1440, 1920]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await page.addInitScript(() => {
        const claims = {
          sub: "synthetic-attachment",
          role: "platform_admin",
          token_type: "platform_admin",
          iss: "livento-platform-admin",
          aud: ["livento-platform-admin-api"],
          exp: Math.floor(Date.now() / 1000) + 600,
        };
        sessionStorage.setItem(
          "livento.platform_admin.access_token",
          "header." + btoa(JSON.stringify(claims)) + ".signature",
        );
      });
      const requests = [];
      page.on("request", (request) => {
        if (["fetch", "xhr"].includes(request.resourceType())) requests.push(request.url());
      });
      await page.goto(base + "/quan-tri-he-thong");
      await page.locator(".platform-admin__body").waitFor();
      // A synthetic spacer exercises attachment without enabling any data route.
      await page.evaluate(
        () => (document.querySelector(".platform-admin__body").style.minHeight = "1800px"),
      );
      const header = page.locator(".platform-admin__bar");
      if (width >= 1024) {
        assert.equal(await header.evaluate((el) => getComputedStyle(el).position), "sticky");
        await page.evaluate(() => scrollTo(0, 600));
        assert.ok(Math.abs((await header.boundingBox()).y) <= 1);
        const rail = await page.locator(".platform-admin__sidebar").boundingBox();
        assert.ok(rail.x + rail.width <= (await header.boundingBox()).x);
      }
      await page.evaluate(() => scrollTo(0, 0));
      await page.locator(".platform-admin__skip-link").focus();
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(() => {
        const el = document.activeElement;
        const box = el.getBoundingClientRect();
        return {
          top: box.top,
          bottom: box.bottom,
          height: innerHeight,
          outline: getComputedStyle(el).outlineStyle,
        };
      });
      assert.ok(focus.top >= 0 && focus.bottom <= focus.height);
      assert.notEqual(focus.outline, "none");
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      assert.deepEqual(
        requests.filter((url) => !url.includes("/healthz?connectivity=")),
        [],
      );
      await page.screenshot({ path: path.join(output, "attachment-" + width + ".png") });
      await page.close();
    }
    console.log(
      "PASS: production header attachment/non-overlap, visible keyboard focus and zero Admin data requests at390/1280/1440/1920.",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
