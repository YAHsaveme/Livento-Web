// UI alignment audit: screenshots admin views (fixture API, no live traffic) at 390 and 1280, light+dark.
// Usage: node tools/ui-audit-admin.cjs <outDir> [suffix]
const { chromium } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { fixtureResponse, endpoints } = require("./fixtures/platform-admin-v2.cjs");
const studio = path.resolve(__dirname, "..");
const out = process.argv[2] || path.resolve(studio, "artifacts/ui-audit");
const suffix = process.argv[3] || "";
const port = 4291;
const token =
  "header." +
  Buffer.from(
    JSON.stringify({
      sub: "operator-a",
      user_id: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 3600,
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: ["livento-platform-admin-api"],
    }),
  ).toString("base64url") +
  ".synthetic-signature";
const views = (
  process.env.VIEWS ||
  "overview,users,plans,cost-tenants,credit-costs,audit-security,audit-rows,media-orders,notifications,revenue,customer-care,account"
).split(",");
const at = "2026-11-09T02:00:00Z";
const side = (unit, balance, lots = []) => ({
  unit,
  balance,
  nearest_expires_at: balance ? "2026-12-01T00:00:00Z" : null,
  lots_truncated: false,
  lots,
  ledger: [],
});
const lot = (n, remaining) => ({
  id: `7c000000-0000-4000-8000-00000000000${n}`,
  source: { type: "order", ref: "x" },
  granted: 20,
  remaining,
  available_at: at,
  expires_at: "2026-12-01T00:00:00Z",
  status: "active",
});
const walletsFor = (tenant_id) => ({
  tenant_id,
  observed_at: at,
  minutes: side("ms", 90 * 60000, [lot(1, 60 * 60000), lot(2, 30 * 60000)]),
  photo_units: side("units", 12, [lot(3, 12)]),
  video_units: side("units", 0),
});
const customerFor = (cid) => ({
  customer: {
    id: cid,
    name: "Nguyễn Thị Ánh Hồng",
    email_masked: "a***@e***.test",
    active: true,
    signup_at: at,
    phone_masked: "+84***67",
    phone_verified_at: null,
    email_consent: "opted_in",
    phone_consent: "unknown",
    consent_updated_at: null,
    last_paid_at: at,
    workspaces: [
      {
        id: "71000000-0000-4000-8000-000000000001",
        name: "Cửa hàng bán lẻ miền Trung",
        role: "owner",
        joined_at: at,
        subscriptions: [
          {
            tenant_id: "71000000-0000-4000-8000-000000000001",
            plan_id: cid,
            plan_code: "pro",
            plan_name: "Pro",
            status: "active",
            current_period_start: at,
            current_period_end: null,
          },
        ],
      },
    ],
    workspaces_has_more: false,
    subscriptions_has_more: false,
    last_activity: {
      availability: "unknown",
      value: null,
      reason: "verified_product_activity_unavailable",
    },
    auth_provider: { availability: "unknown", reason: "unavailable" },
  },
  population: "registered_person",
  account_state_updated_at: at,
  payments: {
    availability: "available",
    population: "paying_account_livento_orders_lifetime",
    transactions: 3,
    paid_orders: 2,
    paid_revenue_vnd: { availability: "available", reason: "recorded_source_value", value: 998000 },
  },
  livestreams: [
    {
      tenant_id: "71000000-0000-4000-8000-000000000001",
      availability: "available",
      started_sessions: 4,
      last_started_at: at,
    },
  ],
  usage: {
    availability: "unknown",
    reason: "verified_product_activity_unavailable",
    active_in_window: null,
    window: { from: at, to: "2026-11-10T00:00:00Z" },
  },
  support: {
    availability: "available",
    inquiries: 1,
    conversations: 2,
    feedback: 3,
    cases: { availability: "unknown", reason: "support_case_workflow_not_available" },
  },
});
const orderFor = (oid) => ({
  success: true,
  data: {
    id: oid,
    code: "AB12CD34",
    order_type: "photo",
    quantity: 3,
    units_charged: 3,
    unit_kind: "photo",
    status: "new",
    tenant_id: "71000000-0000-4000-8000-000000000001",
    created_by: "71000000-0000-4000-8000-000000000001",
    form: { product_name: "Kem dưỡng da", reference_urls: ["https://a.example"] },
    created_at: at,
    updated_at: at,
    files: [
      {
        id: "7c000000-0000-4000-8000-000000000001",
        role: "input",
        file_name: "a.jpg",
        content_type: "image/jpeg",
        size_bytes: 10,
        status: "ready",
        created_at: at,
      },
    ],
    history: [{ type: "created", created_at: at, actor_kind: "customer", actor_id: "x" }],
  },
});
const extra = (ep) => {
  let m;
  if ((m = /^tenants\/([0-9a-f-]{36})\/wallets$/.exec(ep))) return walletsFor(m[1]);
  if ((m = /^customers\/([0-9a-f-]{36})$/.exec(ep))) return customerFor(m[1]);
  if ((m = /^media-orders\/([0-9a-f-]{36})$/.exec(ep))) return orderFor(m[1]);
  return null;
};
const notMocked = JSON.stringify({ error: { code: "NOT_MOCKED" } });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = spawn(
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
      stdio: "ignore",
      env: {
        ...process.env,
        VITE_P0_PLATFORM_ADMIN_ENABLED: "true",
        VITE_LIVENTO_ENABLE_DEMO_DATA: "true",
        VITE_LIVENTO_ENABLE_DEMO_AUTH: "true",
      },
    },
  );
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const browser = await chromium.launch({ headless: true });
  try {
    for (const theme of ["light", "dark"])
      for (const width of [390, 1280]) {
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          serviceWorkers: "block",
        });
        await page.addInitScript(
          ({ t, th }) => {
            sessionStorage.setItem("livento.platform_admin.access_token", t);
            localStorage.setItem("livento.platform_admin.theme", th);
          },
          { t: token, th: theme },
        );
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== base) return route.abort();
          if (!url.pathname.startsWith("/api/v1")) return route.continue();
          const ep = url.pathname.replace(/^\/api\/v1\/platform-admin\//, "");
          const ex = route.request().method() === "GET" ? extra(ep) : null;
          if (ex)
            return route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(ex),
            });
          if (route.request().method() !== "GET" || !endpoints.includes(ep))
            return route.fulfill({ status: 500, contentType: "application/json", body: notMocked });
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(fixtureResponse(route.request().url(), "measured")),
          });
        });
        await page.goto(`${base}/quan-tri-he-thong`);
        await page.locator("#admin-content").waitFor();
        for (const view of views) {
          try {
            if (width >= 1024) await page.locator(`[data-admin-view="${view}"]`).click();
            else
              await page
                .getByRole("combobox", { name: "Khu vực quản trị", exact: true })
                .selectOption(view);
            await page.waitForTimeout(900);
            const tag = `${width}${theme === "dark" ? "-dark" : ""}${suffix}`;
            await page.screenshot({
              path: path.join(out, `admin-${view}-${tag}.png`),
              fullPage: true,
            });
            const shot = (name) =>
              page.screenshot({ path: path.join(out, `admin-${name}-${tag}.png`), fullPage: true });
            if (view === "users") {
              await page.locator("#admin-content .platform-admin__link-button").first().click();
              await page.waitForTimeout(1200);
              await shot("users-detail");
            }
            if (view === "media-orders") {
              await page
                .locator("#admin-content")
                .getByRole("button", { name: /Mở đơn/ })
                .first()
                .click();
              await page.waitForTimeout(1200);
              await shot("media-order-detail");
            }
            if (view === "credit-costs") {
              await page
                .getByLabel("Không gian làm việc", { exact: true })
                .fill("71000000-0000-4000-8000-000000000001");
              await page.getByRole("button", { name: /Đọc số dư/ }).click();
              await page.waitForTimeout(1200);
              await shot("wallet-read");
            }
          } catch (e) {
            console.log("skip", view, width, theme, String(e).slice(0, 80));
          }
        }
        await page.close();
      }
  } finally {
    await browser.close();
    srv.kill();
  }
})();
