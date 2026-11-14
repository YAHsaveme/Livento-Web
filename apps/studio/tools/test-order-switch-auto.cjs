// C2: the order-tracking switch auto-arms on a session's first code, and the off notice becomes
// neutral guidance. Visual + behavior check of the REAL SessionOrderSettings. Pattern follows
// tools/test-viewer-syntax.cjs: a vite dev server (own port, VITE_ORDER_TRACKING_ENABLED=true),
// chromium channel chrome, real asserts; the fixture stubs the API and records PUT bodies on
// window.__orderPuts.
// Run: node tools/test-order-switch-auto.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_ORDER_SWITCH_AUTO_PORT || "46260";
const origin = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    port,
    "--strictPort",
  ],
  {
    cwd,
    // The block renders only when the feature flag is on: the vite process (child) must see it.
    env: { ...process.env, VITE_ORDER_TRACKING_ENABLED: "true" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let log = "",
  browser;
const url = (scenario, compact) =>
  `${origin}/tools/fixtures/order-switch-auto.html` +
  (scenario || compact ? "?" : "") +
  [scenario ? `scenario=${scenario}` : "", compact ? "compact=1" : ""].filter(Boolean).join("&");
const SWITCH = '.order-settings input[role="switch"]';

// The old error tone (#ff9da9) is a strong red surplus over the other channels; the neutral
// guide inherits the panel text color instead, so its computed color must not look red.
const redness = (color) => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  if (!m) return 999;
  const [r, g, b] = [+m[1], +m[2], +m[3]];
  return Math.max(0, r - g) + Math.max(0, r - b);
};

(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const output = path.join(cwd, "test-results/order-switch-auto");
    fs.mkdirSync(output, { recursive: true });

    // The switch state is polled (React commits are not observable): selector goes in as an
    // argument because waitForFunction serializes the function, closures do not travel.
    const checkedIs = (page, want, label) =>
      page
        .waitForFunction(([sel, w]) => document.querySelector(sel)?.checked === w, [SWITCH, want], {
          timeout: 5000,
        })
        .catch(() => assert.fail(`switch never became checked=${want}: ${label}`));

    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 1100 } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
      });
      const label = `${width}`;
      const noOverflow = async (step) =>
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
          `no horizontal scroll: ${step} @${label}`,
        );
      const shot = (name) =>
        page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true });

      // ---- fresh session: never had a saved code, switch off -------------------------------
      await page.goto(url());
      const block = page.locator(".order-settings");
      await block.waitFor();
      assert.equal(await page.locator(SWITCH).isChecked(), false, `switch starts off @${label}`);
      // Typing the FIRST code auto-arms the switch (the copy button proves React saw the draft).
      await block.locator('input[id^="order-code-"]').first().fill("A01");
      await block.getByRole("button", { name: "Sao chép mẫu Chốt A01 1" }).waitFor();
      await checkedIs(page, true, `first code auto-enables @${label}`);
      assert.equal(
        await block.locator('[role="alert"]').count(),
        0,
        `no alert while typing @${label}`,
      );
      // Saving sends enabled=true.
      await block.getByRole("button", { name: "Lưu cài đặt chốt qua comment" }).click();
      await page.waitForFunction(() => (window.__orderPuts ?? []).length > 0, undefined, {
        timeout: 5000,
      });
      const put = await page.evaluate(() => window.__orderPuts.at(-1));
      assert.deepEqual(
        put,
        { enabled: true, codes: [{ session_product_id: "sp-a01", code: "A01", accepting: true }] },
        `PUT body @${label}`,
      );
      // Hand-off, then a second code: the switch stays off (no auto-on again).
      await page.locator(SWITCH).click();
      await checkedIs(page, false, `hand-off @${label}`);
      await block.locator('input[id^="order-code-"]').nth(1).fill("B02");
      await block.getByRole("button", { name: "Sao chép mẫu Chốt B02 1" }).waitFor();
      await page.waitForTimeout(100);
      assert.equal(
        await page.locator(SWITCH).isChecked(),
        false,
        `no auto-on again after hand-off @${label}`,
      );
      await noOverflow("fresh");
      await shot("fresh");

      // ---- saved codes + switch off: neutral guide, no alert, no red -----------------------
      await page.goto(url("saved-off"));
      await block.waitFor();
      const guide = block.locator("small", { hasText: "chưa được đếm" });
      await guide.waitFor();
      const guideText = await guide.innerText();
      assert.doesNotMatch(guideText, /lỗi/i, `no error word in the guide @${label}`);
      assert.doesNotMatch(guideText, /ĐANG TẮT/, `no off-caps in the guide @${label}`);
      assert.match(guideText, /Bật công tắc/, `the guide still says how @${label}`);
      assert.equal(await block.locator('[role="alert"]').count(), 0, `no role=alert @${label}`);
      const color = await guide.evaluate((el) => getComputedStyle(el).color);
      assert.ok(redness(color) < 40, `guide color ${color} is not red @${label}`);
      assert.equal(
        await page.locator(SWITCH).isChecked(),
        false,
        `saved-off switch stays off @${label}`,
      );
      await noOverflow("saved-off");
      await shot("saved-off");

      // ---- compact (live room): neutral summary, guidance no longer forces the box open -----
      await page.goto(url("saved-off", true));
      const details = page.locator("details.order-settings.is-compact");
      await details.waitFor();
      const summary = details.locator("summary");
      const summaryText = (await summary.innerText()).replace(/\s+/g, " ").trim();
      assert.match(summaryText, /· chưa bật$/, `neutral summary @${label}`);
      assert.doesNotMatch(summaryText, /ĐANG TẮT/, `no off-caps in summary @${label}`);
      assert.equal(
        await details.evaluate((el) => el.open),
        false,
        `guidance does not force the box open @${label}`,
      );
      await summary.click(); // a host opens it like any collapsed section
      const compactGuide = details.locator("small", { hasText: "chưa được đếm" });
      await compactGuide.waitFor();
      assert.equal(
        await details.locator('[role="alert"]').count(),
        0,
        `no role=alert in compact @${label}`,
      );
      const compactColor = await compactGuide.evaluate((el) => getComputedStyle(el).color);
      assert.ok(redness(compactColor) < 40, `compact guide color ${compactColor} @${label}`);
      await noOverflow("compact saved-off");
      await shot("compact-saved-off");

      assert.deepEqual(errors, [], `no console errors @${label}`);
      await context.close();
    }
    console.log("order switch auto visual checks passed");
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  console.error("vite log:", log.slice(-2000));
  process.exitCode = 1;
  server.kill();
});
