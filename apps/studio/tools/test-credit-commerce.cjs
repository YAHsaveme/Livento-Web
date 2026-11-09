const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/credit-batch2");
// The ten plans as GET /customer/plans returns them: [code, name, price, live minutes, photo units, video units].
const rows = [
  ["img10", "Ảnh 10", 50000, 0, 10, 0],
  ["img20", "Ảnh 20", 100000, 0, 22, 0],
  ["img50", "Ảnh 50", 250000, 0, 55, 0],
  ["vid1", "Video 1", 49000, 0, 0, 1],
  ["vid3", "Video 3", 147000, 0, 5, 3],
  ["vid5", "Video 5", 245000, 0, 0, 6],
  ["live30", "Live Basic", 249000, 30, 10, 0],
  ["live55", "Live Standard", 419000, 55, 10, 1],
  ["combo-shop", "Combo Shop", 499000, 55, 20, 2],
  ["combo-pro", "Combo Pro", 999000, 110, 45, 4],
];
const plans = rows.map(([code, name, amount, live, photo, video]) => ({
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
}));
(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync(output, { recursive: true });
  try {
    for (const width of [390, 768, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/api/v1/**", (route) => {
        const p = new URL(route.request().url()).pathname;
        const data = p.endsWith("/customer/plans")
          ? plans
          : p.endsWith("/customer/topups")
            ? []
            : p.endsWith("/tenants/workspaces/")
              ? [{ id: "shop", name: "Shop của Anh", slug: "shop" }]
              : {};
        return route.fulfill({ json: { success: true, data } });
      });
      await page.goto(base + "/tools/fixtures/credit-chip.html?view=pricing");
      await page.getByRole("heading", { name: "Combo Shop", exact: true }).waitFor();
      const body = await page.locator("body").innerText();
      // Four blocks, ten plans, gifts on their own line, nothing the customer should not see.
      for (const title of ["Đủ bộ cho shop", "AI livestream", "Ảnh sản phẩm", "Video quảng cáo"])
        assert.ok(body.includes(title), title);
      assert.equal(await page.locator(".pricing-plans__card").count(), 10);
      for (const text of [
        "499.000đ",
        "55 phút AI live",
        "Tặng 10 ảnh",
        "Tặng 1 video",
        "Tặng 1 video và 10 ảnh",
        "Gợi ý cho shop nhỏ",
        "617.000đ",
        "1.259.000đ",
        "Mỗi gói dùng trong 30 ngày kể từ ngày mua.",
      ])
        assert.ok(body.includes(text), text);
      assert.equal(await page.locator(".pricing-plans__badge").count(), 1);
      assert.doesNotMatch(body, /credit|số phiên|(?<![\d.])5\.000đ|đơn giá/i);
      // The gift is not added into the pack's own number: Ảnh 20 reads "20 ảnh" plus "Tặng 2 ảnh".
      const img20 = page.locator(".pricing-plans__card", { hasText: "Ảnh 20" });
      assert.match(await img20.innerText(), /20 ảnh[\s\S]*Tặng 2 ảnh/);
      assert.doesNotMatch(await img20.innerText(), /22/);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );
      await page.screenshot({
        path: path.join(output, "pricing-" + width + ".png"),
        fullPage: true,
      });
      await page.goto(
        base + "/tools/fixtures/credit-chip.html?view=checkout&plan=combo-shop&workspace=shop",
      );
      const plan = page.locator(".billing-plan");
      await plan.getByText("55 phút AI live", { exact: true }).waitFor();
      await page.getByText("Shop của Anh", { exact: true }).last().waitFor();
      const planText = await plan.innerText();
      assert.ok(planText.includes("20 ảnh") && planText.includes("2 video"));
      assert.doesNotMatch(planText, /credit/i);
      await page.screenshot({
        path: path.join(output, "checkout-" + width + ".png"),
        fullPage: true,
      });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );
      await page.goto(base + "/tools/fixtures/credit-chip.html?view=email");
      await page.getByText("Số dư: 4,5 phút", { exact: true }).waitFor();
      await page.getByRole("heading", { name: "Đã cộng 4,9 phút", exact: true }).waitFor();
      await page.getByText("Phút live tạm tính: 4,5 phút", { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator("body").innerText(), /credit/i);
      assert.deepEqual(errors, []);
      await page.close();
      console.log("PASS pricing/checkout", width);
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
