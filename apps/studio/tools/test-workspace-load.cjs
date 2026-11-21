// Regression: creating the first workspace must hand off to Studio inside the same document
// (<= 1 document load after "Tiếp tục", measured), the signed-out /studio entry must redirect to
// /dang-nhap exactly once (no reload loops, e.g. from the service worker), and the whole flow has
// to stay fast. All APIs are fixtures; no production call and no real account is made.
// Screenshots and timings: test-results/c4/workspace-load.png (+ console output).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_WORKSPACE_LOAD_PORT || 46270);
const origin = `http://127.0.0.1:${port}`;
const shots = path.join(studio, "test-results", "c4");
fs.mkdirSync(shots, { recursive: true });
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
    env: {
      ...process.env,
      VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
      VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
    },
  },
);
let log = "",
  browser;
server.stdout.on("data", (s) => (log += s));
server.stderr.on("data", (s) => (log += s));
const TENANT = "72000000-0000-4000-8000-000000000002";
const jwt = (verified) =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(
    JSON.stringify({
      user_id: "10000000-0000-4000-8000-000000000001",
      email_verified: verified,
      legal_version: "2026-10-21",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  ).toString("base64url")}.fixture`;
const ok = (data, status = 200) => ({ status, json: { success: true, data } });

/** Fixture API with stateful verification + workspace creation; unknown reads answer 404 like a missing API. */
async function installFixture(page, state) {
  await page.route("**/healthz", (r) => r.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname.replace(/^\/api\/v1/, "");
    const m = req.method();
    let body = {};
    try {
      body = req.postDataJSON() || {};
    } catch {}
    if (p === "/auth/register")
      return route.fulfill(
        ok({ id: "fixture-user", email: body.email, full_name: body.full_name }, 201),
      );
    if (p === "/auth/login" || p === "/auth/refresh") {
      if (state.signedOut)
        return route.fulfill({
          status: 400,
          json: { success: false, error: { code: "NO_SESSION", message: "no refresh cookie" } },
        });
      return route.fulfill(ok({ access_token: jwt(state.verified), expires_in: 900 }));
    }
    if (p === "/auth/me")
      return route.fulfill(
        ok({
          email: "fixture@invalid.test",
          email_verified: state.verified,
          legal_version: "2026-10-21",
          required_legal_version: "2026-10-21",
          pending_workspace_name: state.workspaceName,
        }),
      );
    if (p === "/auth/me/verification") return route.fulfill(ok({ status: "accepted" }, 202));
    if (p === "/auth/me/verify-email") {
      state.verified = body.code === "123456";
      if (!state.verified)
        return route.fulfill({
          status: 400,
          json: {
            success: false,
            error: { code: "INVALID_VERIFICATION_CODE", message: "Mã không đúng." },
          },
        });
      return route.fulfill(ok({ access_token: jwt(true), expires_in: 900 }));
    }
    if (p === "/tenants/workspaces/") {
      if (m === "POST") {
        state.created += 1;
        return route.fulfill(ok({ id: TENANT, name: body.name, slug: body.slug }, 201));
      }
      return route.fulfill(ok(state.created ? [{ id: TENANT, name: state.workspaceName }] : []));
    }
    if (/\/tenants\/workspaces\/[^/]+\/members\/$/.test(p))
      return route.fulfill(
        ok([
          {
            id: "m1",
            tenant_id: TENANT,
            user_id: "10000000-0000-4000-8000-000000000001",
            email: "fixture@invalid.test",
            full_name: "Chủ shop",
            is_active: true,
            role: "owner",
            joined_at: "2026-07-01T09:00:00Z",
          },
        ]),
      );
    if (/\/ai-hosts\/$/.test(p))
      return route.fulfill(
        ok([
          {
            id: "h1",
            tenant_id: TENANT,
            name: "Trúc Ly",
            description: "",
            created_at: "2026-07-02T09:00:00Z",
          },
        ]),
      );
    if (/\/ai-hosts\/h1\/configs$/.test(p))
      return route.fulfill(
        ok([
          {
            id: "c1",
            ai_host_id: "h1",
            tenant_id: TENANT,
            version: 1,
            status: "active",
            media_profile: {
              style_preset: "demo",
              resolution: "1080p",
              frame_count: 240,
              voice_provider: "openai",
              voice_id: "v",
              audio_settings: { background_music: false, volume_level: 70 },
            },
            prompt_config: { system_prompt: "x", max_duration_sec: 180, banned_keywords: [] },
            created_by: "u",
            created_at: "2026-07-09T18:00:00Z",
          },
        ]),
      );
    if (/\/streams\/$/.test(p))
      return route.fulfill(
        ok([
          {
            id: "s1",
            tenant_id: TENANT,
            ai_host_id: "h1",
            ai_host_config_id: "c1",
            title: "Phiên thử",
            platform: "facebook",
            platform_account_id: "p",
            status: "draft",
            auto_start: false,
            priority: 50,
          },
        ]),
      );
    if (p.endsWith("/billing/entitlements"))
      return route.fulfill(
        ok({
          plan_code: "free",
          status: "active",
          live_minutes: { remaining: 0, nearest_expires_at: null, lots: [] },
          photo_units: { remaining: 3, nearest_expires_at: null, lots: [] },
          video_units: { remaining: 1, nearest_expires_at: null, lots: [] },
        }),
      );
    // Array-shaped optional reads answer []; object-shaped reads answer 404 (the app isolates them).
    if (
      /(invitations|avatar-catalog|studio-media\/library|assets\/$|ai-runtime\/avatars\/$|broadcast-destinations|comment-relay\/grants|livekit\/egress|analytics\/usage$|analytics\/platforms$|facebook\/connections$|streams\/s1\/events$)/.test(
        p,
      )
    )
      return route.fulfill(ok([]));
    if (p.endsWith("/live-avatar/voice-profiles/")) return route.fulfill(ok({ profiles: [] }));
    return route.fulfill({
      status: 404,
      json: { success: false, error: { code: "NOT_FOUND", message: "fixture has no such API" } },
    });
  });
}

/** Counts same-origin document requests between arm() and disarm(); document loads are full page loads. */
function documentLoadCounter(page) {
  let counting = false;
  const urls = [];
  const listener = (req) => {
    if (counting && req.resourceType() === "document" && req.url().startsWith(origin))
      urls.push(req.url());
  };
  page.on("request", listener);
  return {
    arm: () => ((counting = true), (urls.length = 0)),
    disarm: () => (counting = false),
    count: () => urls.length,
    urls,
  };
}

(async () => {
  try {
    let ready = false;
    for (let i = 0; i < 200; i++) {
      if (server.exitCode !== null) throw new Error(`Vite failed: ${log}`);
      try {
        if ((await fetch(origin)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, log);
    browser = await chromium.launch({ channel: "chrome", headless: true });

    // Journey: register -> verify -> create the first workspace -> Studio.
    const state = { verified: false, created: 0, workspaceName: "", calls: [] };
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await installFixture(page, state);
    const docs = documentLoadCounter(page);
    await page.goto(`${origin}/dang-ky`, { waitUntil: "domcontentloaded" });
    const cookie = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
    if (await cookie.isVisible().catch(() => false)) await cookie.click();
    await page.getByRole("heading", { name: "Tạo tài khoản LIVENTO", exact: true }).waitFor();
    await page.locator("#register-name").fill("Người Dùng Fixture");
    await page.locator("#register-email").fill("fixture@invalid.test");
    await page.locator("#register-workspace").fill("Cửa hàng Fixture");
    await page.locator("#register-password").fill("Fixture-Pass-2026!");
    await page.locator("#register-confirmation").fill("Fixture-Pass-2026!");
    await page.locator(".auth-terms input").check();
    await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
    await page.getByRole("heading", { name: "Xác minh trước khi bắt đầu", exact: true }).waitFor();
    await page.getByRole("button", { name: "Nhận mã xác minh / Gửi lại mã", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã yêu cầu gửi mã" }).waitFor();
    await page.locator("#verification-code").fill("123456");
    await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
    await page.getByText("Email đã xác minh.", { exact: true }).waitFor();
    docs.arm();
    const started = Date.now();
    await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
    await page.waitForURL(`${origin}/studio`);
    await page.locator('section[data-module="live-studio"]').waitFor({ timeout: 60000 });
    await page
      .getByText("Đang mở Studio LIVENTO", { exact: true })
      .waitFor({ state: "detached", timeout: 60000 });
    const elapsed = Date.now() - started;
    docs.disarm();
    assert.ok(state.created === 1, `workspace must be created exactly once, got ${state.created}`);
    assert.ok(
      docs.count() <= 1,
      `at most 1 document load after creating the workspace, got ${docs.count()}: ${docs.urls.join(", ")}`,
    );
    await page.screenshot({ path: path.join(shots, "workspace-load.png") });
    console.log(
      `PASS workspace-load: Studio opened in ${elapsed} ms after "Tiếp tục", document loads after create = ${docs.count()} (limit 1), workspace created once.`,
    );

    // History parity with the old full navigation: Back returns to the verification page, Forward
    // returns to Studio — without any document reload in either direction.
    docs.arm();
    await page.goBack();
    await page
      .getByRole("heading", { name: "Xác minh trước khi bắt đầu", exact: true })
      .waitFor({ timeout: 30000 });
    await page.goForward();
    await page.locator('section[data-module="live-studio"]').waitFor({ timeout: 30000 });
    docs.disarm();
    assert.equal(docs.count(), 0, `Back/Forward must not reload the document, got ${docs.count()}`);
    console.log(
      "PASS history: Back returns to verification and Forward reopens Studio, no reload.",
    );

    // Signed-out /studio must redirect to /dang-nhap exactly once — no reload loop, no SW navigation.
    const signedOut = { verified: false, created: 0, workspaceName: "", signedOut: true };
    const pageB = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await installFixture(pageB, signedOut);
    const docsB = documentLoadCounter(pageB);
    docsB.arm();
    await pageB.goto(`${origin}/studio`, { waitUntil: "domcontentloaded" });
    await pageB
      .getByRole("heading", { name: "Đăng nhập LIVENTO", exact: true })
      .waitFor({ timeout: 60000 });
    docsB.disarm();
    assert.equal(
      docsB.count(),
      2,
      `signed-out /studio must load exactly 2 documents (/studio then /dang-nhap), got ${docsB.count()}`,
    );
    const sw = await pageB.evaluate(async () => ({
      registrations: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0,
    }));
    assert.ok(sw.registrations === 0, "no service worker should hijack the fixture navigation");
    await pageB.screenshot({ path: path.join(shots, "studio-signed-out.png") });
    console.log(
      "PASS signed-out studio: exactly one client redirect to /dang-nhap, no reload loop.",
    );
    await page.close();
    await pageB.close();
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
