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
            if (view === "users" && theme === "light") {
              const b = page
                .locator("#admin-content")
                .getByRole("button", { name: /Xem|Chi tiết|hồ sơ/ })
                .first();
              if (await b.count()) {
                await b.click();
                await page.waitForTimeout(900);
                await page.screenshot({
                  path: path.join(out, `admin-users-detail-${tag}.png`),
                  fullPage: true,
                });
              }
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
