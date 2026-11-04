const assert = require("node:assert/strict");
const sharp = require("sharp");
const { createContrastTools } = require("./contrast-composition.cjs");
const contrast = createContrastTools();
const output = require("node:path").resolve(__dirname, "../../../output/playwright");

async function reachable(locator, label) {
  await locator.evaluate((element) =>
    element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }),
  );
  const result = await locator.evaluate((element) => {
    const r = element.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      name: element.getAttribute("aria-label") || element.textContent?.slice(0, 70),
      rect: r.toJSON(),
      width: innerWidth,
      height: innerHeight,
      hit: hit === element || element.contains(hit),
    };
  });
  assert.ok(
    result.rect.left >= -1 &&
      result.rect.right <= result.width + 1 &&
      result.rect.top >= -1 &&
      result.rect.bottom <= result.height + 1 &&
      result.hit,
    `${label}: not scroll-reachable ${JSON.stringify(result)}`,
  );
  return result;
}

async function keyboard(page, width) {
  const nav = page.locator(".module-nav button");
  await page.keyboard.press("Tab");
  await nav.first().focus();
  // Use actual Tab navigation, including the backwards path, rather than forcing each target.
  const evidence = [];
  for (let i = 0; i < 5; i++) {
    const active = page.locator(":focus");
    const item = await active.evaluate((element) => {
      const s = getComputedStyle(element),
        p = window.__contrast.paint(element);
      const outline = window.__contrast.parse(s.outlineColor);
      return {
        name: element.getAttribute("aria-label"),
        current: element.getAttribute("aria-current"),
        visible: element.matches(":focus-visible"),
        outline: s.outlineStyle,
        width: parseFloat(s.outlineWidth),
        outlineColor: s.outlineColor,
        offset: parseFloat(s.outlineOffset),
        outlineContrast:
          !p.manual.length && outline ? window.__contrast.ratio(outline, p.paper) : null,
        shadow: s.boxShadow,
        disabled: element.matches(":disabled"),
        rect: element.getBoundingClientRect().toJSON(),
      };
    });
    assert.equal(item.name, ["Studio", "Người dẫn AI", "Sản phẩm", "Kết quả", "Cài đặt"][i]);
    assert.equal(item.disabled, false);
    assert.ok(
      item.visible && ((item.outline !== "none" && item.width >= 2) || item.shadow !== "none"),
      `focus indicator missing: ${JSON.stringify(item)}`,
    );
    if (item.outlineContrast !== null)
      assert.ok(item.outlineContrast >= 3, `focus contrast: ${JSON.stringify(item)}`);
    await reachable(active, `${width} keyboard`);
    // Sample the actual pixels outside the rounded control, away from text/icons.
    // This measures gradient-backed focus rings instead of treating them as exempt.
    const screenshot = await page.screenshot();
    const { data, info } = await sharp(screenshot)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const x = Math.round(item.rect.x + item.rect.width / 2);
    const ringY = Math.round(item.rect.top - item.offset - item.width / 2);
    const outsideY = Math.round(item.rect.top - item.offset + 1);
    const pixel = (y) => {
      const at = (Math.max(0, y) * info.width + x) * info.channels;
      return { r: data[at], g: data[at + 1], b: data[at + 2], a: 1 };
    };
    item.pixelContrast = contrast.ratio(pixel(ringY), pixel(outsideY));
    if (item.pixelContrast < 3)
      require("node:fs").writeFileSync(`${output}/focus-failure-${width}.png`, screenshot);
    assert.ok(item.pixelContrast >= 3, `rendered focus ring contrast: ${JSON.stringify(item)}`);
    evidence.push(item);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Shift+Tab");
  assert.equal(await page.locator(":focus").getAttribute("aria-label"), "Cài đặt");
  assert.equal(await page.locator('.module-nav [aria-current="page"]').count(), 1);
  return evidence;
}

async function studioForms(page, width) {
  const evidence = [];
  const menu = page.locator(".mobile-topbar-actions > summary");
  if (!(await menu.isVisible())) {
    const launcher = page.locator(".support-chat .assistant-launcher");
    await launcher.focus();
    await page.keyboard.press("Enter");
    const panel = page.locator("#studio-assistant-panel");
    await panel.waitFor();
    await panel.locator("textarea").fill("Kiểm tra trợ lý desktop");
    evidence.push(await reachable(panel.locator("textarea"), `${width} assistant input`));
    evidence.push(
      await reachable(panel.locator('button[type="submit"]'), `${width} assistant send`),
    );
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "detached" });
    assert.equal(
      await launcher.evaluate((element) => element === document.activeElement),
      true,
      "desktop assistant restores its launcher",
    );
    // Desktop feedback dialog: same focus contract as the mobile menu entry.
    const feedback = page
      .locator(".topbar button")
      .filter({ hasText: "Góp ý cho LIVENTO" })
      .first();
    await feedback.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const field = dialog.locator("textarea");
    await field.fill("Kiểm tra trường góp ý trên desktop.");
    evidence.push(await reachable(field, `${width} desktop feedback input`));
    evidence.push(
      await reachable(
        dialog.locator(".feedback-primary-button"),
        `${width} desktop feedback submit`,
      ),
    );
    const enabled = dialog.locator(
      'button:not(:disabled),select:not(:disabled),textarea:not(:disabled),input:not(:disabled),[href],[tabindex]:not([tabindex="-1"])',
    );
    await enabled.last().focus();
    await page.keyboard.press("Tab");
    assert.equal(
      await enabled.first().evaluate((element) => element === document.activeElement),
      true,
      "desktop dialog traps forward Tab",
    );
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.equal(
      await feedback.evaluate((element) => element === document.activeElement),
      true,
      "desktop feedback restores opener",
    );
    return evidence;
  }
  await menu.focus();
  await page.keyboard.press("Enter");
  const support = page
    .locator(".mobile-topbar-actions button")
    .filter({ hasText: "Trợ lý AI LIVENTO" });
  await support.click();
  const panel = page.locator("#studio-assistant-panel");
  await panel.waitFor();
  const textarea = panel.locator("textarea");
  await textarea.fill("Kiểm tra giao diện cục bộ");
  await textarea.focus();
  evidence.push(await reachable(textarea, `${width} assistant input`));
  await page.screenshot({ path: `${output}/assistant-short-${width}.png` });
  evidence.push(await reachable(panel.locator('button[type="submit"]'), `${width} assistant send`));
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached" });
  await page.waitForTimeout(30);
  assert.equal(
    await support.evaluate((element) => document.activeElement === element),
    true,
    "assistant restores its opener",
  );
  await page.keyboard.press("Escape");
  await menu.click();
  const feedback = page
    .locator(".mobile-topbar-actions button")
    .filter({ hasText: "Góp ý cho LIVENTO" });
  await feedback.click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await page.waitForTimeout(30);
  const field = dialog.locator("textarea");
  await field.fill("Kiểm tra trường góp ý khi chiều cao màn hình ngắn.");
  await field.focus();
  evidence.push(await reachable(field, `${width} feedback input`));
  evidence.push(
    await reachable(dialog.locator(".feedback-primary-button"), `${width} feedback submit`),
  );
  const enabled = dialog.locator(
    'button:not(:disabled),select:not(:disabled),textarea:not(:disabled),input:not(:disabled),[href],[tabindex]:not([tabindex="-1"])',
  );
  await enabled.last().focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await enabled.first().evaluate((element) => element === document.activeElement),
    true,
    "dialog traps forward Tab",
  );
  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await enabled.last().evaluate((element) => element === document.activeElement),
    true,
    "dialog traps reverse Tab",
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(
    await feedback.evaluate((element) => element === document.activeElement),
    true,
    "feedback restores opener",
  );
  await page.keyboard.press("Escape");
  return evidence;
}

async function authForms(page, origin, width) {
  const evidence = [];
  for (const route of ["/dang-nhap", "/dang-ky", "/quen-mat-khau"]) {
    await page.goto(origin + route);
    const form = page.locator("form").first();
    await form.waitFor();
    const consent = page.getByRole("button", { name: "Chỉ cookie cần thiết", exact: true });
    if (await consent.isVisible()) await consent.click();
    const fields = form.locator('input:not([type="checkbox"]):not([type="hidden"]),textarea');
    assert.ok(await fields.count(), `${route}: auth fields missing`);
    for (let i = 0; i < (await fields.count()); i++) {
      await fields.nth(i).focus();
      evidence.push(await reachable(fields.nth(i), `${width} ${route} field ${i}`));
    }
    evidence.push(
      await reachable(form.locator('button[type="submit"]'), `${width} ${route} submit`),
    );
    await fields.first().focus();
    const keyboardSteps = [];
    for (let i = 0; i < Math.min(8, await form.locator("input,button,a[href]").count()); i++) {
      await page.keyboard.press("Tab");
      const active = page.locator(":focus");
      if (await active.count())
        keyboardSteps.push(await reachable(active, `${width} ${route} Tab ${i}`));
    }
    evidence.push({ route, keyboardSteps });
    await form.locator('button[type="submit"]').click();
    const invalid = form.locator(":invalid").first();
    if (await invalid.count()) {
      evidence.push({ validation: await invalid.evaluate((e) => e.validationMessage) });
      await reachable(invalid, `${width} ${route} invalid field`);
    }
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      `${route} horizontal overflow`,
    );
  }
  return evidence;
}
module.exports = { reachable, keyboard, studioForms, authForms };
