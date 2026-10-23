const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_SCRIPT_TEST_PORT || "46226";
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
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
(async () => {
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280])
      for (const theme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width, height: 1000 },
          colorScheme: theme,
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.addInitScript(
          (theme) =>
            document.addEventListener("DOMContentLoaded", () =>
              document.documentElement.setAttribute("data-theme", theme),
            ),
          theme,
        );
        await page.goto(`${origin}/tools/fixtures/script-blocks.html`);
        const blocks = page.locator(".merchant-script-part");
        const ai = blocks.first();
        await ai.locator("textarea").waitFor();
        assert.equal(await blocks.count(), 1, "two paragraphs from one AI segment share one block");
        assert.match(await ai.locator("textarea").inputValue(), /Thanh toán khi nhận hàng\./);
        assert.equal(
          await ai.getByRole("button", { name: "Soạn lại phần này", exact: true }).count(),
          1,
        );
        const output = path.join(cwd, "test-results/script-blocks");
        fs.mkdirSync(output, { recursive: true });
        assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
        assert.equal(
          await ai.locator("textarea").evaluate((element) => getComputedStyle(element).fontSize),
          "16px",
        );
        // A taller capture keeps the existing sticky review footer below the entire block.
        await page.setViewportSize({ width, height: 2200 });
        await page
          .locator(".merchant-script-item")
          .screenshot({ path: path.join(output, `layout-${theme}-${width}.png`) });
        await page.setViewportSize({ width, height: 1000 });
        await ai.locator("textarea").fill("Tôi đã sửa.\n\nThanh toán khi nhận hàng.");
        page.once("dialog", async (dialog) => {
          assert.match(dialog.message(), /Thay phần đã sửa bằng bản AI mới/);
          await dialog.dismiss();
        });
        await ai.getByRole("button", { name: "Soạn lại phần này", exact: true }).click();
        assert.equal(await page.getByLabel("Số lần gọi AI").textContent(), "0");
        await page.getByRole("button", { name: "Thêm phần", exact: true }).click();
        const manual = blocks.last();
        await manual.locator("textarea").fill("Phần tôi tự thêm");
        assert.match(await manual.innerText(), /Phần tự thêm/);
        assert.equal(
          await manual.getByRole("button", { name: "Soạn lại phần này", exact: true }).count(),
          0,
        );
        assert.equal(
          await manual.getByRole("button", { name: "Xóa phần", exact: true }).count(),
          1,
        );
        await manual.getByRole("button", { name: "Đưa phần này lên trên", exact: true }).click();
        await page.reload();
        assert.match(await blocks.first().innerText(), /Phần tự thêm/);
        const movedAI = blocks.last();
        page.once("dialog", (dialog) => dialog.accept());
        await movedAI.getByRole("button", { name: "Soạn lại phần này", exact: true }).focus();
        await page.keyboard.press("Enter");
        await page
          .getByRole("status")
          .filter({ hasText: "AI chưa viết lại được phần này" })
          .waitFor();
        assert.equal(await page.getByLabel("Số lần gọi AI").textContent(), "1");
        assert.match(await movedAI.locator("textarea").inputValue(), /Tôi đã sửa/);
        assert.equal(await blocks.first().locator("textarea").inputValue(), "Phần tôi tự thêm");
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        await page.screenshot({ path: path.join(output, `${theme}-${width}.png`), fullPage: true });
        // A successful rewrite keeps the whole segment in one block, preserving manual neighbours.
        await page.goto(`${origin}/tools/fixtures/script-blocks.html?result=success`);
        page.once("dialog", (dialog) => dialog.accept());
        await blocks.last().getByRole("button", { name: "Soạn lại phần này", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "Đã soạn lại phần" }).waitFor();
        assert.equal(await blocks.count(), 2);
        assert.match(await blocks.last().locator("textarea").inputValue(), /Bản AI mới/);
        assert.equal(await blocks.first().locator("textarea").inputValue(), "Phần tôi tự thêm");
        // Rejected promises also retain the editor and show the friendly fallback.
        await page.goto(`${origin}/tools/fixtures/script-blocks.html?result=throw`);
        page.once("dialog", (dialog) => dialog.accept());
        await blocks.last().getByRole("button", { name: "Soạn lại phần này", exact: true }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "AI chưa viết lại được phần này" })
          .waitFor();
        // An older edited draft has no reliable segment identity: retain it and explain manual editing.
        await page.goto(`${origin}/tools/fixtures/script-blocks.html?result=refresh-failure`);
        await blocks
          .first()
          .getByRole("button", { name: "Soạn lại phần này", exact: true })
          .click();
        await page
          .getByRole("status")
          .filter({ hasText: "AI chưa viết lại được phần này" })
          .waitFor();
        assert.match(
          await blocks.first().locator("textarea").inputValue(),
          /Thanh toán khi nhận hàng\./,
        );
        await page.goto(`${origin}/tools/fixtures/script-blocks.html`);
        await page.evaluate(() =>
          sessionStorage.setItem(
            `livento.studio.script-draft.${encodeURIComponent("fixture:blocks:blocks-preparation")}.product`,
            JSON.stringify({
              savedText: "Sản phẩm có thông tin đã duyệt.\n\nThanh toán khi nhận hàng.",
              parts: ["Chữ đã sửa từ bản nháp cũ"],
            }),
          ),
        );
        await page.reload();
        await page
          .getByText("Bản chỉnh sửa đã khôi phục · Sửa tay phần này", { exact: true })
          .waitFor();
        assert.equal(
          await blocks.first().locator("textarea").inputValue(),
          "Chữ đã sửa từ bản nháp cũ",
        );
        assert.equal(
          await blocks.getByRole("button", { name: "Soạn lại phần này", exact: true }).count(),
          0,
        );
        await blocks.first().locator("textarea").fill("Bản nháp cũ vẫn sửa được");
        await page.reload();
        await page
          .getByText("Bản chỉnh sửa đã khôi phục · Sửa tay phần này", { exact: true })
          .waitFor();
        assert.equal(
          await blocks.first().locator("textarea").inputValue(),
          "Bản nháp cũ vẫn sửa được",
        );
        assert.deepEqual(errors, []);
        console.log(
          `PASS script blocks ${theme} ${width}: grouping, confirmation, manual/reorder/reload, failure, success, keyboard, overflow`,
        );
        await page.close();
      }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  console.error(log);
  process.exitCode = 1;
});
