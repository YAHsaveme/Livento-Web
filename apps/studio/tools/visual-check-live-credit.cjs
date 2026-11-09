const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/credit-batch2");
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const { trialPolicyText } = await import("../../../packages/contracts/src/credit.ts");
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
  });
  try {
    for (const width of [1440, 390])
      for (const theme of ["dark", "light"])
        for (const scenario of [
          "normal",
          "expiry",
          "large",
          "low",
          "empty",
          "negative",
          "loading",
          "error",
          "free",
          "forbidden",
          "off",
        ]) {
          const page = await browser.newPage({
            viewport: { width, height: 900 },
            hasTouch: width === 390,
            isMobile: width === 390,
          });
          const errors = [];
          page.on("pageerror", (e) => errors.push(e.message));
          await page.route("**/customer/topups", (r) => r.fulfill({ json: [] }));
          await page.route("**/billing/orders?**", (r) =>
            r.fulfill({ json: { orders: [], has_more: false } }),
          );
          await page.goto(
            base + "/tools/fixtures/credit-chip.html?case=" + scenario + "&theme=" + theme,
          );
          const chip = page.locator(".credit-chip");
          await chip.waitFor();
          const box = await chip.boundingBox();
          assert.ok(box.height >= 44 && box.width >= 44);
          assert.doesNotMatch(await chip.innerText(), /Còn/);
          if (scenario === "loading") {
            assert.equal(await chip.innerText(), "");
            await page.getByLabel("Đang tải số dư phút live", { exact: true }).waitFor();
          }
          if (scenario === "error") assert.equal(await chip.innerText(), "—");
          if (scenario === "low") assert.equal(await chip.innerText(), "4,5 phút");
          await page.screenshot({
            path: path.join(output, [scenario, width, theme, "chip.png"].join("-")),
            fullPage: true,
          });
          await chip.focus();
          await page.getByRole("dialog", { name: "Số dư phút live", exact: true }).waitFor();
          await chip.press("Enter");
          const dialog = page.getByRole("dialog", { name: "Số dư phút live", exact: true });
          await dialog.getByText(/Phút live, lượt ảnh và lượt video tính riêng/).waitFor();
          await dialog.getByText("Dùng chung trong Shop của Anh", { exact: true }).waitFor();
          if (scenario === "low")
            await dialog.getByText("Phút live sắp hết", { exact: true }).waitFor();
          if (scenario === "empty")
            await dialog.getByText("Đã hết phút live", { exact: true }).waitFor();
          if (scenario === "free") {
            await dialog.getByText(trialPolicyText, { exact: true }).waitFor();
            assert.doesNotMatch(await dialog.innerText(), /10\s*phút|14\s*ngày/);
          }
          if (scenario === "expiry") await dialog.getByText(/sắp hết hạn trong 24 giờ/).waitFor();
          if (scenario === "error")
            await dialog.getByText("Chưa tải được số dư", { exact: true }).waitFor();
          assert.equal(await chip.getAttribute("aria-expanded"), "true");
          const popBox = await dialog.boundingBox();
          assert.ok(popBox.x >= 0 && popBox.x + popBox.width <= width);
          await page.screenshot({
            path: path.join(output, [scenario, width, theme, "popover.png"].join("-")),
            fullPage: true,
          });
          await page.getByRole("button", { name: "Đóng chi tiết số dư" }).click();
          await dialog.waitFor({ state: "hidden" });
          assert.equal(await chip.evaluate((el) => el === document.activeElement), true);
          await chip.press("Space");
          await dialog.waitFor();
          await chip.press("Escape");
          await dialog.waitFor({ state: "hidden" });
          if (width === 390) {
            await chip.tap();
            await dialog.waitFor();
            await chip.press("Escape");
            await dialog.waitFor({ state: "hidden" });
          }
          if (scenario === "error") {
            await chip.click();
            await dialog.getByRole("button", { name: "Thử lại", exact: true }).click();
            assert.equal(await chip.innerText(), "5 phút");
            await chip.press("Escape");
          }
          await page.getByRole("button", { name: "Đổi workspace", exact: true }).click();
          assert.equal(await page.locator(".credit-chip").innerText(), "");
          await page.locator(".credit-chip").click();
          await page.getByText("Dùng chung trong Shop mới", { exact: true }).first().waitFor();
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
            false,
          );
          assert.deepEqual(errors, []);
          console.log("PASS credit", width, theme, scenario);
          await page.close();
        }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
