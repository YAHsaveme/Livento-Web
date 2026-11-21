// Browser check for the Admin WorkspacePicker in the manual wallet form. Synthetic API responses only.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = "46231";
const origin = `http://127.0.0.1:${port}`;
const out = process.env.SHOT_DIR || path.join(cwd, ".workspace-picker-shots");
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
let log = "";
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
const roman = "2734ae9b-1111-4222-8333-444455556666";
const jwt = (claims) =>
  `h.${Buffer.from(JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + 900 })).toString("base64url")}.fixture`;
const wallets = {
  minutes: { balance_ms: 600000, granted_ms: 600000, used_ms: 0, outstanding_lease_ms: 0 },
};

(async () => {
  let browser;
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      if (
        await fetch(origin).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await new Promise((r) => setTimeout(r, 200));
    }
    browser = await chromium.launch();
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      const token = jwt({
        sub: roman,
        role: "platform_admin",
        token_type: "platform_admin",
        iss: "livento-platform-admin",
        aud: "livento-platform-admin-api",
      });
      await page.addInitScript(
        (v) => sessionStorage.setItem("livento.platform_admin.access_token", v),
        token,
      );
      const created = "2026-10-01T00:00:00Z";
      await page.route("**/api/v1/platform-admin/**", (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/merchants"))
          return route.fulfill({
            json: {
              items: [
                { id: roman, name: "ROMAN", created_at: created, customers: 3 },
                {
                  id: "aaaaaaaa-1111-4222-8333-444455556666",
                  name: "livento",
                  created_at: created,
                  customers: 5,
                },
                {
                  id: "bbbbbbbb-1111-4222-8333-444455556666",
                  name: "Obama",
                  created_at: created,
                  customers: 1,
                },
              ],
              total: 3,
              limit: 100,
              offset: 0,
            },
          });
        if (url.pathname.endsWith("/credit-summary"))
          return route.fulfill({
            json: { balance_ms: 60000, granted_ms: 60000, used_ms: 0, outstanding_lease_ms: 0 },
          });
        if (url.pathname.endsWith("/wallets")) return route.fulfill({ json: wallets });
        return route.fulfill({ status: 404, json: {} });
      });
      await page.goto(origin + "/tools/fixtures/review-manual-credit.html", {
        waitUntil: "networkidle",
      });
      await page.getByText("Chọn không gian làm việc để bắt đầu").waitFor();
      assert.equal(await page.getByLabel("Số phút live", { exact: true }).isDisabled(), true);
      await page.screenshot({ path: path.join(out, `picker-empty-${width}.png`) });
      const box = page.getByRole("combobox", { name: "Không gian làm việc" });
      await box.fill("ROM");
      await page.getByRole("option", { name: /ROMAN/ }).waitFor();
      assert.equal(await page.getByRole("listbox").getByRole("option").count(), 1);
      await page.screenshot({ path: path.join(out, `picker-list-${width}.png`) });
      await box.press("ArrowDown");
      await box.press("Enter");
      await page.getByText("Đã chọn: ROMAN (2734ae9b…)").waitFor();
      await page.getByLabel("Số phút live", { exact: true }).waitFor();
      await page.waitForFunction(() => !document.querySelector("fieldset")?.disabled);
      await page.screenshot({
        path: path.join(out, `picker-selected-${width}.png`),
        fullPage: true,
      });
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`PASS workspace picker ${width}`);
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  server.kill();
  process.exit(1);
});
