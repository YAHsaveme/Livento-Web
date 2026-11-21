// Visual check of the "Cú pháp cho người xem" block in SessionOrderSettings (A0.1).
// Pattern follows tools/test-live-follow.cjs + tools/check-checkbox-hit-areas.cjs: a vite dev
// server (own port, VITE_ORDER_TRACKING_ENABLED=true), chromium channel chrome, real asserts.
// Run: node tools/test-viewer-syntax.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_VIEWER_SYNTAX_PORT || "46255";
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
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
const url = (mode) =>
  `${origin}/tools/fixtures/viewer-syntax.html${mode === "compact" ? "?compact=1" : ""}`;

// The fixture's server answer (tools/fixtures/viewer-syntax.tsx), so the expected copy text
// follows the same adapter rules the app uses (viewerSyntaxCopyText in features/order-tracking).
const RULE = "Chốt <mã> <số lượng>";
const EXPECTED_CLIP = `Muốn chốt: bình luận “${RULE}”. A01: Serum dưỡng ẩm. B02: Kem chống nắng.`;
const CODELESS_NAME = "Mặt nạ giấy"; // the one product without a saved code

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
    const output = path.join(cwd, "test-results/viewer-syntax");
    fs.mkdirSync(output, { recursive: true });

    for (const width of [390, 1280])
      for (const mode of ["normal", "compact"]) {
        const context = await browser.newContext({
          viewport: { width, height: 1100 },
          permissions: ["clipboard-read", "clipboard-write"],
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (msg) => {
          if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
        });
        const noOverflow = async (label) =>
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
            `no horizontal scroll: ${label} ${width}`,
          );

        await page.goto(url(mode));
        // Compact mode renders a collapsed <details>; open it like a host would.
        if (mode === "compact") await page.locator(".order-settings.is-compact > summary").click();
        const block = page.locator(".order-settings-viewer-syntax");
        await block.waitFor();

        // 1. Exactly the two SAVED codes, in saved order; the codeless product has no line here.
        const examples = await block.locator("code.order-tracking-code").allInnerTexts();
        assert.deepEqual(
          examples.map((t) => t.replace(/\s+/g, " ").trim()),
          ["Chốt A01 1", "Chốt B02 1"],
          `viewer syntax examples @${width} ${mode}`,
        );
        const blockText = (await block.innerText()).replace(/\s+/g, " ");
        assert.match(blockText, /Serum dưỡng ẩm/);
        assert.match(blockText, /Kem chống nắng/);
        assert.doesNotMatch(
          blockText,
          new RegExp(CODELESS_NAME),
          `codeless product in block @${width} ${mode}`,
        );

        // 2. The whole paragraph lands on the clipboard, then "Đã sao chép" shows and clears ~3s.
        const copy = block.getByRole("button", { name: "Sao chép", exact: true });
        const box = await copy.boundingBox();
        assert.ok(box, `copy button visible @${width} ${mode}`);
        assert.ok(box.height >= 44, `copy button tap area ${box?.height}px @${width} ${mode}`);
        await copy.click();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), EXPECTED_CLIP);
        const copied = block.locator("small[role=status]", { hasText: "Đã sao chép" });
        const shownAt = Date.now();
        await copied.waitFor();
        await page.waitForFunction(
          () => !document.querySelector(".order-settings-viewer-syntax small[role=status]"),
          undefined,
          { timeout: 6000 },
        );
        const shownMs = Date.now() - shownAt;
        assert.ok(
          shownMs >= 2000 && shownMs <= 6000,
          `"Đã sao chép" clears after ~3s (took ${shownMs}ms) @${width} ${mode}`,
        );

        // 3. Real layout stays inside the viewport, console stays clean.
        await noOverflow(`${mode}`);
        await page.screenshot({ path: path.join(output, `${mode}-${width}.png`), fullPage: true });
        assert.deepEqual(errors, [], `no console errors @${width} ${mode}`);
        await context.close();
      }
    console.log("viewer syntax visual checks passed");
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
