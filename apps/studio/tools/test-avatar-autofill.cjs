// Avatar connection form must not be a password-manager login form: the key input is
// autoComplete="new-password" (Chrome ignores "off" on password fields) and the field before it
// cannot pass for a username. Synthetic values only; network stubbed; no production calls.
// Run: node tools/test-avatar-autofill.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_AVATAR_AUTOFILL_PORT || "46290";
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
    env: { ...process.env, VITE_BYOK_AVATAR_ENABLED: "true" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let log = "",
  browser;
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

const list = {
  max_connections: 3,
  byok_allowed: true,
  providers: [
    {
      provider: "lemonslice",
      name: "Nhà cung cấp thử",
      available: true,
      avatar_id_label: "Mã avatar",
      avatar_id_pattern: ".*",
      help_url: "https://example.invalid/help",
      secret_label: "Khóa",
      avatar_params: [],
    },
  ],
  connections: [],
};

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
    const context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
    const page = await context.newPage();
    // The panel reads two endpoints at once; both must be stubbed or it shows "unavailable".
    await page.route("**/ai-runtime/avatar-connections", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(list) }),
    );
    await page.route("**/ai-runtime/byok-avatars", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ avatars: [] }),
      }),
    );
    await page.goto(`${origin}/tools/fixtures/avatar-connections-autofill.html`, {
      waitUntil: "networkidle",
    });
    const key = page.locator('input[type="password"]').first();
    await key.waitFor({ timeout: 10000 });
    assert.equal(
      await key.getAttribute("autocomplete"),
      "new-password",
      "key input must be new-password so saved logins are never filled into it",
    );
    // Every text-like input in the connection form must opt out of credential autofill.
    const bad = await page.$$eval("input:not([type=checkbox]):not([type=password])", (els) =>
      els
        .filter((e) => !["off", "new-password"].includes(e.getAttribute("autocomplete") || ""))
        .map((e) => e.outerHTML),
    );
    assert.deepEqual(bad, [], "text inputs must not be left to browser autofill heuristics");
    const label = page.locator('input[type="text"]').first();
    const hint =
      `${await label.getAttribute("name")}|${await label.getAttribute("id")}`.toLowerCase();
    assert.ok(!/user|email|login/.test(hint), "label field must not look like a username");
    console.log("avatar autofill: PASS");
  } catch (e) {
    console.error("avatar autofill: FAIL\n" + (e && e.message));
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.kill();
  }
})();
