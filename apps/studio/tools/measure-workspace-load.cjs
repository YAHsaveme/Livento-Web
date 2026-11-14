// C4 measurement (read-only evidence, no pass/fail): counts document navigations, timestamps every
// request, sums JS/CSS bytes and records the two loading screens for
//   journey A: /dang-ky -> email verification -> create workspace -> Studio ready
//   journey B: /studio signed out -> /dang-nhap
// Everything runs on the repo's fixture-API pattern (no production calls, no real account).
// Optional extra: `node tools/measure-workspace-load.cjs --tag before --prod` also loads
// https://studio.livento.id.vn/studio once, navigation + page load only (never signs in).
// Artifacts: apps/studio/test-results/c4/journey-<tag>.json + loading-<tag>.png
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_C4_MEASURE_PORT || 46270);
const origin = `http://127.0.0.1:${port}`;
const args = process.argv.slice(2);
const tag = args.includes("--tag") ? args[args.indexOf("--tag") + 1] : "before";
const withProd = args.includes("--prod");
const prodURL = process.env.LIVENTO_C4_PROD_URL || "https://studio.livento.id.vn";
const outDir = path.join(studio, "test-results", "c4");
fs.mkdirSync(outDir, { recursive: true });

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
const fail = (status, code, message = "English server text") => ({
  status,
  json: { success: false, error: { code, message } },
});

function makeRecorder() {
  const t0 = Date.now();
  return {
    t0,
    docs: [], // full document loads (real page loads, excludes pushState)
    frames: [], // every framenavigated of the main frame (includes same-document)
    requests: [],
    labels: {}, // first-seen time of each loading-screen label
    marks: {},
    consoleErrors: [],
    pageErrors: [],
    mark(name) {
      this.marks[name] = Date.now() - t0;
    },
  };
}

async function attach(page, rec) {
  page.on("framenavigated", (frame) => {
    if (frame !== page.mainFrame()) return;
    rec.frames.push({ t: Date.now() - rec.t0, url: frame.url() });
  });
  page.on("request", (req) => {
    if (req.resourceType() === "document") {
      rec.docs.push({ t: Date.now() - rec.t0, url: req.url(), method: req.method() });
    }
    if (req.url().startsWith(origin) || req.url().startsWith(prodURL)) {
      rec.requests.push({
        t: Date.now() - rec.t0,
        method: req.method(),
        url: req.url().replace(origin, ""),
        resourceType: req.resourceType(),
      });
    }
  });
  page.on("response", async (res) => {
    const req = res.request();
    if (req.resourceType() !== "document") return;
    let bytes = 0;
    try {
      bytes = (await res.body()).length;
    } catch {}
    const doc = [...rec.docs].reverse().find((d) => d.url === res.url() && d.bytes === undefined);
    if (doc) doc.bytes = bytes;
  });
  page.on("console", (m) => {
    if (m.type() === "error") rec.consoleErrors.push(m.text().slice(0, 300));
  });
  page.on("pageerror", (e) => rec.pageErrors.push(String(e).slice(0, 300)));
}

async function watchLabels(page, rec, labels) {
  const poll = setInterval(() => {
    void page
      .evaluate(() => document.body?.innerText ?? "")
      .then((text) => {
        for (const label of labels)
          if (text.includes(label) && rec.labels[label] === undefined)
            rec.labels[label] = Date.now() - rec.t0;
      })
      .catch(() => undefined);
  }, 40);
  return () => clearInterval(poll);
}

/** Fixture API: stateful register/verify, then the studio startup reads (unknown reads answer 404). */
async function installFixture(page, state) {
  await page.route("**/healthz", (r) => r.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname.replace(/^\/api\/v1/, "");
    const m = req.method();
    state.calls.push({ t: Date.now() - state.rec.t0, call: `${m} ${p}` });
    let body = {};
    try {
      body = req.postDataJSON() || {};
    } catch {}
    if (p === "/auth/register") {
      state.workspaceName = body.workspace_name || "";
      return route.fulfill(
        ok({ id: "fixture-user", email: body.email, full_name: body.full_name }, 201),
      );
    }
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
        return route.fulfill(fail(400, "INVALID_VERIFICATION_CODE", "Mã không đúng."));
      return route.fulfill(ok({ access_token: jwt(true), expires_in: 900 }));
    }
    if (p === "/tenants/workspaces/") {
      if (m === "POST") {
        state.created += 1;
        return route.fulfill(ok({ id: TENANT, name: body.name, slug: body.slug }, 201));
      }
      return route.fulfill(ok(state.created ? [{ id: TENANT, name: state.workspaceName }] : []));
    }
    if (/\/workspaces\/[^/]+\/members\/$/.test(p))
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
    if (/\/workspaces\/[^/]+\/ai-hosts\/$/.test(p))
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
    // Neutral answers for known optional startup reads. Array-shaped reads answer [], object-shaped
    // reads answer 404 (the app isolates optional failures); a truthy wrong shape would crash a panel.
    if (
      /(invitations|avatar-catalog|studio-media\/library|assets\/$|ai-runtime\/avatars\/$|broadcast-destinations|comment-relay\/grants|livekit\/egress|analytics\/usage$|analytics\/platforms$|facebook\/connections$|streams\/s1\/events$)/.test(
        p,
      )
    )
      return route.fulfill(ok([]));
    if (p.endsWith("/live-avatar/voice-profiles/")) return route.fulfill(ok({ profiles: [] }));
    state.unmatched.push(`${m} ${p}`);
    return route.fulfill(fail(404, "NOT_FOUND"));
  });
}

async function newPage(browser, rec, state) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // Chrome 157 aborts React 19.3's startViewTransition while a cross-document view transition
  // (site CSS `@view-transition { navigation: auto }`) from the location.assign navigation is
  // still active, which crashes the Studio boundary. The measurement neutralises the cross-
  // document opt-in so the flow itself can be timed; the crash is reported separately.
  await page.addInitScript(() => {
    const disable = () => {
      const style = document.createElement("style");
      style.textContent = "@view-transition { navigation: none; }";
      document.documentElement?.appendChild(style);
    };
    if (document.documentElement) disable();
    else document.addEventListener("readystatechange", disable, { once: true });
  });
  await attach(page, rec);
  state.rec = rec;
  await installFixture(page, state);
  const stopLabels = await watchLabels(page, rec, [
    "LIVENTO đang chuẩn bị không gian làm việc",
    "Đang chuẩn bị dữ liệu vận hành",
    "Đang mở Studio LIVENTO",
  ]);
  return { page, stopLabels };
}

async function journeyA(browser) {
  const state = {
    verified: false,
    created: 0,
    workspaceName: "",
    calls: [],
    unmatched: [],
    rec: makeRecorder(),
  };
  const rec = state.rec;
  const { page, stopLabels } = await newPage(browser, rec, state);
  try {
    rec.mark("goto-start");
    await page.goto(`${origin}/dang-ky`, { waitUntil: "domcontentloaded" });
    const cookie = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
    if (await cookie.isVisible().catch(() => false)) await cookie.click();
    await page.getByRole("heading", { name: "Tạo tài khoản LIVENTO", exact: true }).waitFor();
    rec.mark("register-form");
    await page.locator("#register-name").fill("Người Dùng Fixture");
    await page.locator("#register-email").fill("fixture@invalid.test");
    await page.locator("#register-workspace").fill("Cửa hàng Fixture");
    await page.locator("#register-password").fill("Fixture-Pass-2026!");
    await page.locator("#register-confirmation").fill("Fixture-Pass-2026!");
    await page.locator(".auth-terms input").check();
    await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
    await page.getByRole("heading", { name: "Xác minh trước khi bắt đầu", exact: true }).waitFor();
    rec.mark("verification-page");
    await page.getByRole("button", { name: "Nhận mã xác minh / Gửi lại mã", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã yêu cầu gửi mã" }).waitFor();
    await page.locator("#verification-code").fill("123456");
    await page.getByRole("button", { name: "Xác minh email", exact: true }).click();
    await page.getByText("Email đã xác minh.", { exact: true }).waitFor();
    rec.mark("email-verified");
    await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
    rec.mark("continue-clicked");
    try {
      await page.locator('section[data-module="live-studio"]').waitFor({ timeout: 60000 });
    } catch (error) {
      console.error(
        "DEBUG stuck after continue:",
        JSON.stringify(
          {
            url: page.url(),
            body: (
              await page
                .locator("body")
                .innerText()
                .catch(() => "")
            ).slice(0, 800),
            calls: state.calls.slice(-30),
            unmatched: state.unmatched,
            docs: rec.docs,
            pageErrors: rec.pageErrors,
            consoleErrors: rec.consoleErrors.slice(0, 8),
          },
          null,
          2,
        ),
      );
      throw error;
    }
    rec.mark("studio-shell");
    await page
      .getByText("Đang mở Studio LIVENTO", { exact: true })
      .waitFor({ state: "detached", timeout: 60000 })
      .catch(() => (rec.marks["studio-interactive-timeout"] = Date.now() - rec.t0));
    rec.mark("studio-interactive");
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outDir, `loading-${tag}.png`), fullPage: false });
    const perf = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter(
          (e) =>
            /\.(js|css|mjs)(\?|$)/.test(e.name) ||
            e.initiatorType === "script" ||
            e.initiatorType === "link",
        )
        .map((e) => ({
          url: e.name.replace(origin, ""),
          bytes: e.transferSize || e.decodedBodySize || 0,
          duration: Math.round(e.duration),
        })),
    );
    return {
      journey: "register-verify-create-studio",
      marks: rec.marks,
      labels: rec.labels,
      docs: rec.docs,
      frames: rec.frames,
      calls: state.calls,
      jsCssByResource: perf,
      jsCssTotalBytes: perf.reduce((n, e) => n + e.bytes, 0),
      consoleErrors: rec.consoleErrors,
      pageErrors: rec.pageErrors,
      unmatched: state.unmatched.slice(0, 20),
    };
  } finally {
    stopLabels();
    await page.close();
  }
}

async function journeyB(browser) {
  const state = {
    verified: false,
    created: 0,
    workspaceName: "",
    signedOut: true,
    calls: [],
    unmatched: [],
    rec: makeRecorder(),
  };
  const rec = state.rec;
  const { page, stopLabels } = await newPage(browser, rec, state);
  try {
    rec.mark("goto-start");
    await page.goto(`${origin}/studio`, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("heading", { name: "Đăng nhập LIVENTO", exact: true })
      .waitFor({ timeout: 60000 });
    rec.mark("login-page");
    const sw = await page.evaluate(async () => ({
      serviceWorkerSupported: "serviceWorker" in navigator,
      registrations: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0,
      controller: Boolean(navigator.serviceWorker?.controller),
    }));
    void sw;
    await page.screenshot({ path: path.join(outDir, `studio-signed-out-${tag}.png`) });
    return {
      journey: "studio-signed-out",
      marks: rec.marks,
      labels: rec.labels,
      docs: rec.docs,
      frames: rec.frames,
      calls: state.calls,
      serviceWorker: sw,
      docBytes: rec.docs.map((d) => ({ url: d.url.replace(origin, ""), bytes: d.bytes })),
      consoleErrors: rec.consoleErrors.slice(0, 10),
      pageErrors: rec.pageErrors.slice(0, 10),
    };
  } finally {
    stopLabels();
    await page.close();
  }
}

/** Production: one navigation + page load of /studio, read-only. No forms, no sign-in. */
async function journeyProd(browser) {
  const rec = makeRecorder();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(60000);
  try {
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) rec.frames.push({ t: Date.now() - rec.t0, url: frame.url() });
    });
    page.on("request", (req) => {
      if (req.resourceType() === "document")
        rec.docs.push({ t: Date.now() - rec.t0, url: req.url(), method: req.method() });
    });
    const stopLabels = await watchLabels(page, rec, [
      "LIVENTO đang chuẩn bị không gian làm việc",
      "Đang chuẩn bị dữ liệu vận hành",
      "Đang mở Studio LIVENTO",
    ]);
    rec.mark("goto-start");
    await page.goto(`${prodURL}/studio`, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("heading", { name: "Đăng nhập LIVENTO", exact: true })
      .waitFor({ timeout: 45000 })
      .catch(() => undefined);
    rec.mark("login-page-or-timeout");
    await page.waitForTimeout(500);
    const perf = await page.evaluate(async () => ({
      navigation: performance
        .getEntriesByType("navigation")
        .map((e) => ({
          type: e.type,
          domContentLoaded: Math.round(e.domContentLoadedEventEnd),
          load: Math.round(e.loadEventEnd),
          transferBytes: e.transferSize,
        })),
      resources: performance
        .getEntriesByType("resource")
        .filter(
          (e) =>
            e.initiatorType === "script" ||
            e.initiatorType === "link" ||
            /\.(js|css)(\?|$)/.test(e.name),
        )
        .map((e) => ({
          url: e.name,
          bytes: e.transferSize || e.decodedBodySize || 0,
          duration: Math.round(e.duration),
        })),
      serviceWorker: {
        supported: "serviceWorker" in navigator,
        registrations: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0,
        controller: Boolean(navigator.serviceWorker?.controller),
      },
    }));
    stopLabels();
    return {
      journey: "production-studio-signed-out-readonly",
      marks: rec.marks,
      labels: rec.labels,
      docs: rec.docs,
      frames: rec.frames,
      perf,
    };
  } finally {
    await page.close();
  }
}

(async () => {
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
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  let browser;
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
    browser = await chromium.launch({
      channel: "chrome",
      headless: !process.env.LIVENTO_C4_HEADED,
    });
    const results = [];
    results.push(await journeyA(browser));
    results.push(await journeyB(browser));
    if (withProd) results.push(await journeyProd(browser));
    const outFile = path.join(outDir, `journey-${tag}.json`);
    fs.writeFileSync(outFile, JSON.stringify({ tag, origin, results }, null, 2));
    console.log(`PASS measured (${tag}): ${results.length} journeys -> ${outFile}`);
    for (const r of results) {
      console.log(
        `\n[${r.journey}] docs=${r.docs.length} frames=${r.frames.length}`,
        JSON.stringify(r.marks),
        JSON.stringify(r.labels),
      );
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
