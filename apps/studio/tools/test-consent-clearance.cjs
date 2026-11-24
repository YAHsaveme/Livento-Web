// Real App on the public auth pages with website analytics switched on (so the consent banner is
// shown): nothing the visitor needs may stay under the banner once the page is scrolled to its end,
// and the banner itself must keep both choices equally reachable (privacy is not reduced to fix the
// layout). The API is stubbed to 404; no real backend, no analytics call is made.
// Run: node tools/test-consent-clearance.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_CONSENT_CLEARANCE_PORT || "46272";
const origin = `http://127.0.0.1:${port}`;
let server;
let browser;
let log = "";

before(async () => {
  server = spawn(
    process.execPath,
    [
      path.join(studio, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
    ],
    {
      cwd: studio,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, VITE_LIVENTO_WEB_ANALYTICS: "enabled" },
    },
  );
  server.stdout.on("data", (x) => (log += x));
  server.stderr.on("data", (x) => (log += x));
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) throw Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

const VIEWS = [
  [375, 812],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];

for (const route of ["/dang-nhap", "/dang-ky"])
  for (const [width, height] of VIEWS)
    test(`${route} at ${width}px: nothing stays under the consent banner at the end of the page`, async () => {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      await context.route(
        (url) => url.pathname.startsWith("/api/"),
        (r) => r.fulfill({ status: 404, contentType: "application/json", body: "{}" }),
      );
      await page.goto(origin + route);
      const banner = page.locator(".analytics-consent");
      await banner.waitFor();
      // The form is lazy: scroll only once the page has its final height.
      await page.locator(".auth-footer").first().waitFor();
      await page.waitForLoadState("networkidle");
      await page.evaluate(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
      );
      await page.waitForTimeout(300);
      const seen = await page.evaluate(() => {
        const box = document.querySelector(".analytics-consent").getBoundingClientRect();
        const shown = (el) => el.checkVisibility({ visibilityProperty: true });
        const under = [
          ...document.querySelectorAll("button, a[href], input, select, textarea, label"),
        ]
          .filter((el) => shown(el) && !el.closest(".analytics-consent"))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.bottom > box.top + 1 &&
              r.top < box.bottom &&
              r.right > box.left &&
              r.left < box.right
            );
          })
          .map((el) =>
            (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40),
          );
        return { under, overflow: document.documentElement.scrollWidth - innerWidth };
      });
      assert.deepEqual(seen.under, [], `${route} ${width}px: controls under the banner`);
      assert.ok(seen.overflow <= 1, `horizontal overflow ${seen.overflow}px`);
      // Both choices stay, are real buttons and are at least as large as a thumb.
      for (const name of ["Chỉ cookie cần thiết", "Cho phép đo lường"]) {
        const choice = banner.getByRole("button", { name });
        assert.equal(await choice.isVisible(), true, name);
        assert.ok((await choice.boundingBox()).height >= 44, `${name} is a 44px target`);
      }
      await context.close();
    });
