// Shared fixture API for the browser smoke checks: routes /healthz and /api/v1/** of a real <App/> (non-demo
// mode) to a small in-memory server. Unknown calls are logged in state.unmatched and answered 404.
const path = require("node:path");
const { spawn } = require("node:child_process");
const cwd = path.resolve(__dirname, "../..");
const TENANT = "72000000-0000-4000-8000-000000000002";
const ORDER = "73000000-0000-4000-8000-000000000003";
const jwt = () =>
  `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ user_id: "10000000-0000-4000-8000-000000000001", email_verified: true, legal_version: "2026-10-21", exp: Math.floor(Date.now() / 1000) + 900 })).toString("base64url")}.fixture`;
const ok = (data, status = 200) => ({ status, json: { success: true, data } });
const fail = (status, code, message = "English server text") => ({
  status,
  json: { success: false, error: { code, message } },
});
const kind = (n, days) => ({
  remaining: n,
  nearest_expires_at: n ? new Date(Date.now() + days * 86400000).toISOString() : null,
  lots: n
    ? [{ id: "l1", remaining: n, expires_at: new Date(Date.now() + days * 86400000).toISOString() }]
    : [],
});
const wallet = (live, photo, video, days = 20) => ({
  live_minutes: kind(live, days),
  photo_units: kind(photo, days),
  video_units: kind(video, days),
});
const plan = (code, name, amount, live, photo, video) => ({
  id: code,
  code,
  name,
  description: "",
  amount_vnd: amount,
  original_amount_vnd: amount,
  discount_amount_vnd: 0,
  discount_percent: 0,
  billing_period_unit: "day",
  billing_period_count: 30,
  credit_validity_seconds: 2592000,
  checkout_enabled: true,
  features: [],
  benefit_groups: [],
  entitlements: {},
  value_note: "",
  badge: "",
  cta_label: "Mua gói",
  featured: false,
  live_minutes: live,
  photo_units: photo,
  video_units: video,
  product_kind: "plan",
});
const mediaCfg = {
  form_version: 2,
  enabled: true,
  max_photo_quantity: 50,
  max_video_quantity: 50,
  max_photo_inputs: 10,
  max_video_inputs: 5,
  max_input_bytes: 10485760,
  input_content_types: ["image/jpeg", "image/png", "image/webp"],
  fix_window_days: 7,
  retention_days: 30,
};
const newState = (over = {}) => ({
  calls: [],
  unmatched: [],
  wallet: () => ok(wallet(0, 3, 1)),
  mediaConfig: () => ok(mediaCfg),
  orders: [],
  orderList: null,
  extra: () => null,
  tenants: [{ id: TENANT, name: "Shop của Anh", slug: "shop" }],
  paid: false,
  ...over,
});

/** Route every API call of `page` to `state`; `state.extra(path, method, request)` may answer first (return null to fall through). */
async function installApi(page, state) {
  await page.route("**/healthz", (r) => r.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname.replace(/^\/api\/v1/, "");
    const m = req.method();
    state.calls.push(`${m} ${p}`);
    const mine = state.extra(p, m, req);
    if (mine) return route.fulfill(await mine);
    if (p === "/auth/refresh" || p === "/auth/login")
      return route.fulfill(ok({ access_token: jwt(), expires_in: 900 }));
    if (p === "/auth/me")
      return route.fulfill(
        ok({
          email: "fixture@invalid.test",
          email_verified: true,
          legal_version: "2026-10-21",
          required_legal_version: "2026-10-21",
        }),
      );
    if (p === "/tenants/workspaces/") return route.fulfill(ok(state.tenants));
    if (p === "/customer/plans")
      return route.fulfill(
        ok([
          plan("img10", "Ảnh 10", 50000, 0, 10, 0),
          plan("combo-shop", "Combo Shop", 499000, 55, 20, 2),
        ]),
      );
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
    if (p.endsWith("/ai-hosts/"))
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
    if (p.endsWith("/ai-hosts/h1/configs"))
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
    if (p.endsWith("/streams/"))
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
    if (/\/(invitations|moderation\/queue|studio-media\/library|assets)\/?$/.test(p))
      return route.fulfill(ok([]));
    if (p.endsWith("/voice-profiles/")) return route.fulfill(ok({ profiles: [] }));
    if (p.endsWith("/analytics/web-traffic")) return route.fulfill(fail(404, "NOT_FOUND"));
    if (p === "/customer/topups") return route.fulfill(ok([]));
    if (p.endsWith("/wallet")) return route.fulfill(await state.wallet());
    if (p.endsWith("/media-orders/config")) return route.fulfill(await state.mediaConfig());
    if (p.endsWith("/media-orders") && m === "GET")
      return route.fulfill(
        state.orderList
          ? await state.orderList()
          : ok({ orders: state.orders, limit: 25, offset: 0, has_more: false }),
      );
    if (p.endsWith("/billing/checkout"))
      return route.fulfill(
        ok(
          {
            order_id: ORDER,
            provider: "payos",
            checkout_url: "https://pay.payos.vn/web/fixture",
            amount_vnd: 499000,
            currency: "VND",
            expires_at: new Date(Date.now() + 900000).toISOString(),
          },
          201,
        ),
      );
    if (p.endsWith(`/billing/orders/${ORDER}`))
      return route.fulfill(
        ok({
          id: ORDER,
          tenant_id: TENANT,
          plan_code: "combo-shop",
          provider: "payos",
          amount_vnd: 499000,
          currency: "VND",
          status: state.paid ? "paid" : "pending",
          created_at: new Date().toISOString(),
          credit_grant_ms: 55 * 60000,
          photo_units: 20,
          video_units: 2,
          credit_grant_status: state.paid ? "granted" : "pending",
        }),
      );
    state.unmatched.push(`${m} ${p}`);
    // A route this smoke does not model answers like an API that does not have it; Studio isolates optional reads.
    return route.fulfill(fail(404, "NOT_FOUND"));
  });
  await page.route("https://pay.payos.vn/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>PayOS fixture</p>" }),
  );
}

/** Start vite (real, non-demo build) on `port`; returns {origin, stop, log}. */
async function startVite(port, env = {}) {
  const server = spawn(
    process.execPath,
    [
      path.join(cwd, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    {
      cwd,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
        VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
        ...env,
      },
    },
  );
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) throw new Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  return { origin, stop: () => server.kill(), log: () => log };
}
module.exports = { TENANT, ORDER, ok, fail, wallet, newState, installApi, startVite, mediaCfg };
