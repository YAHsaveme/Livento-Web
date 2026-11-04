// Real <App/> in demo mode: feedback entry link and session switching (A -> B -> A).
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46212";
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46212",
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
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      // Feedback link from the public Help menu lands on the real dialog.
      await page.goto(origin + "/studio?feedback=1");
      await page.getByRole("dialog").waitFor({ state: "visible" });
      assert.match(await page.getByRole("dialog").innerText(), /LIVENTO có thể làm tốt hơn/);

      // Session switching: toast and activity do not leak between sessions.
      // The customer session launcher lives in the default Studio module...
      await page.goto(origin + "/studio");
      await page.locator(".studio-project-card").first().waitFor();
      assert.doesNotMatch(
        await page.locator(".studio-project-grid").innerText(),
        /TikTok|YouTube|Tiki|Lazada|Shopee/i,
        "Customer demo sessions must reflect the Facebook-first release",
      );
      // ...while session switching is exercised in the advanced live-control module, which lists
      // the same sessions as buttons.
      await page.goto(origin + "/studio?module=stream");
      await page.getByRole("button", { name: /Facebook chăm sóc da buổi tối/ }).waitFor();
      const sessionA = page.getByRole("button", {
        name: /Facebook chăm sóc da buổi tối/,
      });
      const sessionB = page.getByRole("button", { name: /Facebook hỏi đáp sản phẩm/ });
      const toast = page.locator(".action-toast");
      const openActivity = async () => {
        await page.getByRole("button", { name: "Hoạt động phiên" }).click();
        await page.locator("text=Theo dõi cập nhật mới nhất").waitFor();
      };
      const openControl = async () => {
        await page.getByRole("button", { name: "Điều khiển trực tiếp" }).first().click();
      };
      await sessionB.click();
      await page.getByRole("button", { name: "Chuẩn bị phòng phát" }).click();
      await toast.filter({ hasText: "Đã xử lý" }).waitFor();
      await sessionA.click();
      await toast.waitFor({ state: "detached" });
      await openActivity();
      await page.getByText("Điều phối viên tạo phiên trực tiếp").first().waitFor({ timeout: 5000 }); // A's own history
      assert.equal(
        await page.getByText("Đảm bảo phòng LiveKit").count(),
        0,
        "B activity leaked into A",
      );
      await openControl();
      await sessionB.click();
      await openActivity();
      assert.ok(await page.getByText("Đảm bảo phòng LiveKit").count(), "B activity lost after A");
      assert.deepEqual(errors, []);
      await page.close();
      console.log(
        `PASS UX app ${width}: feedback entry opens real dialog; A-B-A toast/activity/history`,
      );
    }
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.kill();
  }
})();
