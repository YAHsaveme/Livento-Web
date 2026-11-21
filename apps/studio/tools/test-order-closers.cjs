// A9 "Ai đã chốt": visual + behavior check of the REAL OrderTrackingBlock / OrderClosersList with a
// stubbed API (tools/fixtures/order-closers.tsx). Pattern follows tools/test-order-switch-auto.cjs:
// own vite dev server with VITE_ORDER_TRACKING_ENABLED=true, chromium channel chrome, real asserts.
// Run: node tools/test-order-closers.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_ORDER_CLOSERS_PORT || "46270";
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
    env: { ...process.env, VITE_ORDER_TRACKING_ENABLED: "true" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let log = "",
  browser;
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));
const url = (scenario, role) =>
  `${origin}/tools/fixtures/order-closers.html?scenario=${scenario}&role=${role}`;
const ROW = ".order-closers-list li";

(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const output = path.join(cwd, "test-results/order-closers");
    fs.mkdirSync(output, { recursive: true });

    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 1100 } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(`console: ${m.text()}`);
      });
      const label = String(width);
      const noOverflow = async (step) =>
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
          `no horizontal scroll: ${step} @${label}`,
        );
      const shot = (name) =>
        page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true });
      const block = page.locator('[data-testid="order-closers"]');

      // ---- owner: table, hidden commenter, link attributes, delete confirm flow -------------
      await page.goto(url("default", "owner"));
      await page.locator(ROW).first().waitFor();
      assert.equal(await page.locator(ROW).count(), 4, `4 rows @${label}`);
      const text = await block.innerText();
      assert.match(text, /4 dòng · 3\+ người · 10 sản phẩm · 25% ẩn danh/, `summary @${label}`);
      assert.match(text, /Tên và liên kết tự xóa sau 90 ngày; chỉ chủ shop và đội xem được/);
      const hiddenRow = page.locator(`${ROW}[data-hidden="true"]`);
      assert.equal(await hiddenRow.count(), 1, `one hidden row @${label}`);
      assert.match(await hiddenRow.innerText(), /Ẩn danh/);
      assert.equal(
        await hiddenRow.getByText("Thử mở trang cá nhân").count(),
        0,
        "hidden: no profile",
      );
      assert.equal(
        await hiddenRow.getByRole("button", { name: "Xóa dữ liệu người này" }).count(),
        0,
        "hidden: nothing to erase by id",
      );
      assert.equal(
        await page.getByText("Thử mở trang cá nhân").count(),
        2,
        "profile only when sent",
      );
      for (const name of ["Mở bình luận", "Thử mở trang cá nhân"]) {
        const a = page.getByRole("link", { name }).first();
        assert.equal(await a.getAttribute("target"), "_blank", `${name} target @${label}`);
        assert.equal(await a.getAttribute("rel"), "noopener noreferrer", `${name} rel @${label}`);
        assert.match(await a.getAttribute("href"), /^https:\/\/www\.facebook\.com\//);
      }
      assert.equal(
        await page.getByText("Trong video 0:24", { exact: true }).count(),
        1,
        "only the row with a video time shows it",
      );
      await noOverflow("table");
      await shot("default");

      // delete one person: confirm dialog, cancel keeps data, confirm calls DELETE with author_id
      const eraseOne = page.getByRole("button", { name: "Xóa dữ liệu người này" }).first();
      await eraseOne.click();
      await page.getByRole("alertdialog").waitFor();
      await page.getByRole("button", { name: "Hủy" }).click();
      assert.deepEqual(
        await page.evaluate(() => window.__deletes),
        [],
        `cancel deletes nothing @${label}`,
      );
      await eraseOne.click();
      await page.getByRole("button", { name: "Xóa", exact: true }).click();
      await page.waitForFunction(() => window.__deletes.length === 1);
      assert.deepEqual(await page.evaluate(() => window.__deletes), ["1001"]);
      await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 3, ROW);
      // erase all
      await page.getByRole("button", { name: "Xóa toàn bộ danh sách" }).click();
      await page.getByRole("alertdialog").waitFor();
      await shot("confirm-all");
      await page.getByRole("button", { name: "Xóa", exact: true }).click();
      await page.getByText("Chưa có ai chốt").waitFor();
      assert.deepEqual(await page.evaluate(() => window.__deletes), ["1001", "*"]);
      await noOverflow("after delete");

      // ---- operator: sees the list, nothing destructive ------------------------------------
      await page.goto(url("default", "operator"));
      await page.locator(ROW).first().waitFor();
      assert.equal(
        await page.getByRole("button", { name: /Xóa/ }).count(),
        0,
        `no delete @${label}`,
      );

      // ---- empty -----------------------------------------------------------------------------
      await page.goto(url("empty", "owner"));
      await page.getByText("Chưa có ai chốt").waitFor();
      assert.equal(await page.getByRole("button", { name: /Xóa/ }).count(), 0, "nothing to erase");
      await shot("empty");

      // ---- error with retry ----------------------------------------------------------------
      await page.goto(url("error-then-ok", "owner"));
      await page
        .getByRole("alert")
        .filter({ hasText: "Chưa tải được danh sách người chốt" })
        .waitFor();
      await shot("error");
      await block.getByRole("button", { name: "Thử lại" }).click();
      await page.locator(ROW).first().waitFor();
      assert.equal(await page.locator(ROW).count(), 4, `retry loads @${label}`);

      // ---- truncated ---------------------------------------------------------------------------
      await page.goto(url("truncated", "operator"));
      await page.getByText("Chỉ hiện 5 người gần nhất").waitFor();
      await noOverflow("truncated");

      // ---- a failed refresh keeps the last list (desktop only: waits one poll tick) ----------
      if (width === 1440) {
        await page.goto(url("error-stale", "operator"));
        await page.locator(ROW).first().waitFor();
        await page.getByText("Chưa cập nhật được danh sách").waitFor({ timeout: 15000 });
        assert.equal(await page.locator(ROW).count(), 4, "stale list stays");
      }

      assert.deepEqual(errors, [], `no page errors @${label}`);
      await context.close();
    }
    console.log("order closers visual test passed");
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
