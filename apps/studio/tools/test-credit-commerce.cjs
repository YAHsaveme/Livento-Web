const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/credit-batch2");
const topups = [
  ["day-30m", 30, 49000, 86400],
  ["day-60m", 60, 79000, 86400],
  ["week-420m", 420, 499000, 604800],
  ["month-1800m", 1800, 1799000, 2592000],
].map(([code, minutes, price, validity]) => ({
  id: code,
  code,
  name: code,
  product_kind: "topup",
  checkout_enabled: true,
  live_credit_minutes: minutes,
  amount_vnd: price,
  credit_validity_seconds: validity,
}));
const plans = [
  ["free", 0],
  ["day", 5],
  ["month", 60],
  ["quarter", 180],
  ["year", 720],
].map(([code, credits]) => ({
  id: code,
  code,
  name: code,
  description: "Dùng thử một phiên livestream trọn vẹn",
  amount_vnd: code === "free" ? 0 : 49000,
  original_amount_vnd: 49000,
  billing_period_unit: code === "day" ? "day" : "month",
  billing_period_count: 1,
  checkout_enabled: code !== "free",
  live_credit_minutes: credits,
  features: [credits + " phút AI KOL"],
  benefit_groups: [],
  entitlements: { ai_kol_minutes: 999, ai_hosts: 1, products: 2, platform_connections: 1 },
  value_note: "",
  badge: code,
  product_kind: "plan",
}));
(async () => {
  const { trialPolicyText } = await import("../../../packages/contracts/src/credit.ts");
  const browser = await chromium.launch();
  fs.mkdirSync(output, { recursive: true });
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/api/v1/**", (route) => {
        const p = new URL(route.request().url()).pathname;
        const data = p.endsWith("/customer/plans/catalog")
          ? {
              plans,
              entitlements: [
                {
                  key: "ai_kol_minutes",
                  group_key: "ai",
                  label: "Phút AI KOL",
                  description: "Phút cũ",
                  unit: "phút",
                },
              ],
            }
          : p.endsWith("/customer/plans")
            ? plans
            : p.endsWith("/customer/topups")
              ? topups
              : p.endsWith("/tenants/workspaces/")
                ? [{ id: "shop", name: "Shop của Anh", slug: "shop" }]
                : {};
        return route.fulfill({ json: { success: true, data } });
      });
      await page.goto(base + "/tools/fixtures/credit-chip.html?view=pricing");
      await page.getByRole("heading", { name: "day-30m", exact: true }).waitFor();
      const body = await page.locator("body").innerText();
      for (const minutes of ["30", "60", "420", "1.800"])
        assert.ok(body.includes(minutes + " phút"));
      for (const price of ["49.000đ", "79.000đ", "499.000đ", "1.799.000đ"])
        assert.ok(body.includes(price));
      assert.ok(body.includes("không hoàn tiền"));
      await page.locator("#nap-them-credit").getByText(trialPolicyText, { exact: true }).waitFor();
      assert.doesNotMatch(body, /10\s*phút|14\s*ngày/);
      assert.doesNotMatch(body, /phút AI KOL|trọn vẹn|999 credit|Thời gian Live Credit/);
      await page.screenshot({
        path: path.join(output, "pricing-" + width + ".png"),
        fullPage: true,
      });
      await page.goto(
        base + "/tools/fixtures/credit-chip.html?view=checkout&plan=day&workspace=shop",
      );
      await page.getByText("Credit được cộng: 5 credit", { exact: true }).waitFor();
      await page.getByText("Shop của Anh", { exact: true }).last().waitFor();
      await page.locator(".billing-plan").getByText(trialPolicyText, { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator(".billing-plan").innerText(), /10\s*phút|14\s*ngày/);
      assert.ok(
        (await page.locator(".billing-plan").innerText()).includes(
          "1 credit = 1 phút live được tính phí.",
        ),
      );
      assert.doesNotMatch(await page.locator(".billing-plan").innerText(), /phút AI KOL|trọn vẹn/);
      await page.screenshot({
        path: path.join(output, "checkout-" + width + ".png"),
        fullPage: true,
      });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );
      await page.goto(base + "/tools/fixtures/credit-chip.html?view=email");
      await page.getByText("Số dư: 4,5 credit", { exact: true }).waitFor();
      await page.getByRole("heading", { name: "Đã cộng 4,9 credit", exact: true }).waitFor();
      await page.getByText("Credit tạm tính: 4,5 credit", { exact: true }).waitFor();
      await page.screenshot({
        path: path.join(output, "email-preview-" + width + ".png"),
        fullPage: true,
      });
      assert.deepEqual(errors, []);
      await page.close();
      console.log("PASS credit pricing/checkout", width);
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
