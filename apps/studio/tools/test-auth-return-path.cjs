// Regression: real LoginPage submission stays local; API responses are fixtures.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_AUTH_TEST_PORT || 46190);
const origin = `http://127.0.0.1:${port}`;
let browser;
const server = spawn(
  process.execPath,
  [
    path.join(studio, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "--strictPort",
  ],
  {
    cwd: studio,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, VITE_LIVENTO_WEB_ANALYTICS: "enabled" },
  },
);
let output = "";
server.stdout.on("data", (chunk) => {
  output += chunk;
});
server.stderr.on("data", (chunk) => {
  output += chunk;
});

(async () => {
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error(`Vite failed: ${output}`);
      try {
        if ((await fetch(origin)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, output);
    browser = await chromium.launch({ headless: true });
    for (const [requested, expected] of [
      ["/\\foreign.invalid", "/studio"],
      ["/.//foreign.invalid", "/studio"],
      ["/studio?project=abc#live", "/studio?project=abc#live"],
    ]) {
      const page = await browser.newPage();
      const external = [];
      let logins = 0;
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) {
          external.push(url.href);
          return route.abort();
        }
        if (url.pathname === "/studio") {
          return route.fulfill({ contentType: "text/html", body: "<p>Local destination</p>" });
        }
        if (url.pathname === "/api/v1/auth/login") {
          logins++;
          return route.fulfill({
            json: {
              access_token: "fixture-access-token",
              refresh_token: "fixture-refresh-token",
              expires_in: 900,
            },
          });
        }
        if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: {} });
        return route.continue();
      });
      await page.goto(`${origin}/dang-nhap?returnTo=${encodeURIComponent(requested)}`);
      await page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true }).click();
      assert.equal(
        await page.getByRole("link", { name: "Tạo tài khoản" }).getAttribute("href"),
        `/dang-ky?returnTo=${encodeURIComponent(expected)}`,
      );
      await page.locator("#login-email").fill("fixture@example.invalid");
      await page.locator("#login-password").fill("fixture-password");
      await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
      await page.waitForURL(origin + expected);
      assert.equal(page.url(), origin + expected);
      assert.equal(logins, 1);
      assert.deepEqual(external, []);
      await page.close();
    }
    console.log(
      "PASS: Studio login rejects normalized external redirects, preserves local handoff, and passes a safe return path to registration (fixture API).",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
