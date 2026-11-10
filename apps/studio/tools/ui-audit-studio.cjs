// UI alignment audit: wallet/pricing fixture + public auth/checkout pages at 390 and 1280 (synthetic API).
// Usage: node tools/ui-audit-studio.cjs <outDir> [suffix]
const { chromium } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const studio = path.resolve(__dirname, "..");
const out = process.argv[2] || path.resolve(studio, "artifacts/ui-audit");
const suffix = process.argv[3] || "";
const port = 4292;
const base = `http://127.0.0.1:${port}`;
const tenantID = "72000000-0000-4000-8000-000000000002";
const future = (d) => new Date(Date.now() + d * 86400000).toISOString();
const plan = (code, name, amount, photo, video, minutes, kind = "plan") => ({
  id: "plan-" + code,
  code,
  name,
  description: "Gói " + name,
  product_kind: kind,
  checkout_enabled: true,
  live_minutes: minutes,
  photo_units: photo,
  video_units: video,
  amount_vnd: amount,
  credit_validity_seconds: 2592000,
});
const plans = [
  plan("starter", "Khởi đầu", 199000, 10, 1, 120),
  plan("pro", "Chuyên nghiệp", 398000, 20, 2, 240),
  plan("img10", "Ảnh 10", 50000, 10, 0, 0, "topup"),
];
const wallet = {
  live_minutes: {
    remaining: 95,
    nearest_expires_at: future(3),
    lots: [
      { id: "a", remaining: 30, expires_at: future(3) },
      { id: "b", remaining: 65, expires_at: future(25) },
    ],
  },
  photo_units: {
    remaining: 8,
    nearest_expires_at: future(20),
    lots: [{ id: "c", remaining: 8, expires_at: future(20) }],
  },
  video_units: { remaining: 0, nearest_expires_at: null, lots: [] },
};
const orders = ["granted", "pending", "failed"].map((s, i) => ({
  id: "order-" + s,
  plan: i ? "pro" : "starter",
  amount_vnd: 398000,
  status: "paid",
  credit_grant_status: s,
  credit_grant_ms: 3600000,
  created_at: "2026-10-01T00:00:00Z",
  paid_at: "2026-10-01T00:00:01Z",
}));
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
        VITE_LIVENTO_ENABLE_DEMO_DATA: "false",
        VITE_LIVENTO_ENABLE_DEMO_AUTH: "false",
      },
    },
  );
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const browser = await chromium.launch({ headless: true });
  const pages = [
    ["wallet", "/tools/fixtures/ui-audit-wallet.html"],
    ["login", "/dang-nhap"],
    ["register", "/dang-ky"],
    ["checkout", `/thanh-toan?plan=pro&workspace=${tenantID}`],
  ];
  try {
    for (const theme of ["light", "dark"])
      for (const width of [390, 1280])
        for (const [name, url] of pages) {
          const ctx = await browser.newContext({
            viewport: { width, height: 900 },
            colorScheme: theme,
            serviceWorkers: "block",
          });
          const page = await ctx.newPage();
          await page.route("**/api/v1/**", (route) => {
            const p = new URL(route.request().url()).pathname;
            if (p.endsWith("/customer/plans"))
              return route.fulfill({ json: plans.filter((x) => x.product_kind === "plan") });
            if (p.endsWith("/customer/topups"))
              return route.fulfill({ json: plans.filter((x) => x.product_kind === "topup") });
            if (p.endsWith("/wallet")) return route.fulfill({ json: wallet });
            if (p.endsWith("/billing/orders"))
              return route.fulfill({ json: { orders, has_more: false } });
            return route.fulfill({ status: 404, json: { error: "unmocked" } });
          });
          await page.goto(base + url, { waitUntil: "networkidle" }).catch(() => {});
          await page.waitForTimeout(700);
          await page.screenshot({
            path: path.join(out, `${name}-${width}${theme === "dark" ? "-dark" : ""}${suffix}.png`),
            fullPage: true,
          });
          await ctx.close();
        }
  } finally {
    await browser.close();
    srv.kill();
  }
})();
