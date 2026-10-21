// Avatar admin screen in local mock mode (no API). Captures 1440 and 390 and checks the key flows.
// Usage: LIVENTO_AVATAR_BASE_URL=http://127.0.0.1:5175 node tools/visual-check-avatar-admin.cjs
// Start the server with VITE_P0_PLATFORM_ADMIN_ENABLED=true VITE_P0_PLATFORM_ADMIN_MOCK=true.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const base = process.env.LIVENTO_AVATAR_BASE_URL || "http://127.0.0.1:5175";
const output =
  process.env.LIVENTO_AVATAR_OUTPUT ||
  path.resolve(__dirname, "../../../output/playwright/avatar-admin");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#49aade"/><circle cx="48" cy="38" r="18" fill="#fff"/><rect x="20" y="62" width="56" height="26" rx="13" fill="#fff"/></svg>`;

async function open(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (url.hostname === "assets.livento.test")
      return route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg });
    return route.abort();
  });
  await page.goto(`${base}/quan-tri-he-thong`);
  const compact = page.locator(".platform-admin__navigation-compact select");
  await compact.waitFor({ state: "attached" });
  if (await page.locator(".platform-admin__navigation-groups").isVisible())
    await page.locator('[data-admin-view="avatars"]').click();
  else await compact.selectOption("avatars");
  await page.getByRole("heading", { name: "Avatar", level: 2 }).waitFor();
  await page.getByRole("table").waitFor();
  return { page, errors };
}
const noOverflow = async (page) =>
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch(
    process.env.LIVENTO_BROWSER_PATH ? { executablePath: process.env.LIVENTO_BROWSER_PATH } : {},
  );
  try {
    for (const width of [1440, 390]) {
      const { page, errors } = await open(browser, width);
      const shot = (name) =>
        page.screenshot({ path: path.join(output, `${name}-${width}.png`), fullPage: true });
      // List: retired hidden by default, thumbnail fallback for the http:// and missing URLs.
      assert.equal(await page.getByRole("row").count(), 5, "4 rows + header");
      assert.ok(
        !(await page.locator("body").innerText()).includes("agent_"),
        "no provider_ref in list",
      );
      assert.equal(await page.locator('img[src^="http:"]').count(), 0);
      assert.ok((await page.getByText("Chưa có ảnh").count()) >= 2);
      await noOverflow(page);
      await shot("1-list");
      // The API decides whether a referenced avatar can change kind/provider_ref on save.
      await page.getByRole("button", { name: "Sửa Nhật Anh" }).click();
      await page.getByRole("heading", { name: /Sửa avatar/ }).waitFor();
      assert.equal(await page.locator('[data-field="kind"] select').isDisabled(), false);
      assert.equal(await page.locator('[data-field="provider_ref"] input').isDisabled(), false);
      assert.equal(await page.locator('[data-field="slug"] input').isDisabled(), true);
      await noOverflow(page);
      await shot("2-edit");
      // Retire needs a reason and the slug typed back.
      await page.getByRole("button", { name: "Gỡ avatar" }).click();
      const confirm = page.getByRole("button", { name: /Xác nhận: Gỡ avatar/ });
      assert.equal(await confirm.isDisabled(), true);
      await page
        .getByLabel(/Lý do \(3–64/)
        .last()
        .fill("Hết hợp đồng");
      assert.equal(await confirm.isDisabled(), true);
      await page.getByLabel(/Gõ lại mã định danh/).fill("nhat-anh");
      assert.equal(await confirm.isDisabled(), false);
      await shot("3-retire-confirm");
      await confirm.click();
      await page.getByText("Đã đổi trạng thái.").waitFor();
      await page.getByRole("button", { name: "Đóng" }).click();
      // Create: client validation lists every broken field, nothing is sent.
      await page.getByRole("button", { name: "Thêm avatar" }).click();
      await page.getByRole("button", { name: "Tạo avatar" }).click();
      await page.locator(".platform-admin__avatar-error").first().waitFor();
      assert.ok((await page.locator("small.platform-admin__avatar-error").count()) >= 4);
      await shot("4-create-errors");
      await page.locator('[data-field="slug"] input').fill("kol-moi");
      await page.locator('[data-field="display_name"] input').fill("KOL mới");
      await page.locator('[data-field="provider_ref"] input').fill("agent_0123456789abcdef");
      await page.locator('[data-field="sample_line"] textarea').fill("Xin chào cả nhà");
      await page.locator('[data-field="reason"] input').fill("Thêm KOL mới");
      await page.getByRole("button", { name: "Tạo avatar" }).click();
      await page.getByText("Đã tạo avatar ở trạng thái Đang ẩn").waitFor();
      await shot("5-created");
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log(`PASS avatar admin visual (screens in ${output})`);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
