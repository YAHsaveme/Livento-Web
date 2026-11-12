// Real-App check of the shared list pager on ProductsPanel with 45 products (fixtures only, no network).
// Verifies page size, next/previous, reset when the list changes, no overflow, 44px targets on phones.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_PAGING_PORT || 46311);
const origin = `http://127.0.0.1:${port}`;
const shotDir = process.env.PAGING_SHOT_DIR || "";
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts';
import {ProductsPanel} from '/src/components/ProductsPanel.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const products = Array.from({length: 45}, (_, i) => ({
  id: 'p' + (i + 1), name: 'Sản phẩm ' + String(i + 1).padStart(2, '0'), price_vnd: 100000 + i * 1000, stock: 10 + i,
  status: i >= 37 ? 'archived' : (i % 5 === 0 ? 'out_of_stock' : 'active'), approved_claims: i % 4, pending_claims: i % 3,
}));
api.listProducts = async () => products;
api.getSessionProducts = async () => ({session_id: 's1', product_ids: [], locked: false});
api.getProduct = async (_t, id) => products.find((p) => p.id === id);
function Host() {
  return React.createElement('div', {className: 'app-shell', style: {display: 'block', padding: 16}},
    React.createElement(ProductsPanel, {tenantID: 't1', sessions: [{id: 's1', title: 'Phiên thử', status: 'draft'}], selectedSessionID: 's1', onSelectSession() {}, canManage: true}));
}
createRoot(document.getElementById('root')).render(React.createElement(Host));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.list-pagination.html");
fs.writeFileSync(htmlFile, html);
// AvatarPicker with 30 avatars: arrow keys across a page boundary and the tab stop when the selection is off-page.
const avatarHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React, {useState} from 'react'; import {createRoot} from 'react-dom/client';
import {AvatarPicker} from '/src/components/studio/AvatarPicker.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const items = Array.from({length: 30}, (_, i) => ({id: 'a' + (i + 1), display_name: 'Avatar ' + (i + 1), eligible: true, gender: 'female', sample_line: 'Xin chào ' + (i + 1), thumbnail_url: null, suggested_voice_id: null}));
function Host() {
  const [value, setValue] = useState('a1');
  return React.createElement('div', {className: 'app-shell', style: {display: 'block', padding: 16}},
    React.createElement(AvatarPicker, {idPrefix: 't', label: 'Chọn avatar', items, value, onChange: (item) => setValue(item.id)}));
}
createRoot(document.getElementById('root')).render(React.createElement(Host));
</script></body></html>`;
const avatarFile = path.join(studio, "tools/.list-pagination-avatar.html");
fs.writeFileSync(avatarFile, avatarHtml);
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
  { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "";
server.stdout.on("data", (c) => (log += c));
server.stderr.on("data", (c) => (log += c));
(async () => {
  let browser;
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`${origin}/tools/.list-pagination.html`, { waitUntil: "networkidle" });
      await page.locator("table.products-table tbody tr").first().waitFor({ timeout: 30000 });
      const rows = () => page.locator("table.products-table tbody tr").count();
      const picks = () => page.locator("ul.products-pick li").count();
      const catalogPager = page.locator(".list-pager").nth(1);
      const pickPager = page.locator(".list-pager").first();

      // 37 non-archived products in the catalog (2 pages of 20), 45 pickable (archived ones are not pickable
      // unless already chosen, so the picker has 37 as well).
      assert.equal(await rows(), 20, `${width}: catalog page 1 has 20 rows`);
      assert.equal(await picks(), 20, `${width}: picker page 1 has 20 items`);
      assert.equal(await page.locator(".list-pager").count(), 2, `${width}: two pagers`);
      assert.match(await catalogPager.innerText(), /Trang 1\/2/);
      assert.equal(
        await catalogPager.getByRole("button", { name: "Trang trước" }).isDisabled(),
        true,
      );

      await catalogPager.getByRole("button", { name: "Trang sau" }).click();
      assert.equal(await rows(), 17, `${width}: catalog page 2 has the remaining 17 rows`);
      assert.match(await catalogPager.innerText(), /Trang 2\/2/);
      assert.equal(
        await catalogPager.getByRole("button", { name: "Trang sau" }).isDisabled(),
        true,
      );
      assert.equal(await picks(), 20, `${width}: the picker pages on its own`);

      // Showing archived products changes the list: back to page 1 with 3 pages.
      await page.getByLabel("Hiện cả sản phẩm đã lưu trữ").check();
      assert.equal(await rows(), 20, `${width}: list change resets to page 1`);
      assert.match(await catalogPager.innerText(), /Trang 1\/3/);
      // Returning to the original filter must not restore its old page 2.
      await page.getByLabel("Hiện cả sản phẩm đã lưu trữ").uncheck();
      assert.match(await catalogPager.innerText(), /Trang 1\/2/);
      await page.getByLabel("Hiện cả sản phẩm đã lưu trữ").check();
      await catalogPager.getByRole("button", { name: "Trang sau" }).click();
      await catalogPager.getByRole("button", { name: "Trang sau" }).click();
      assert.equal(await rows(), 5, `${width}: last page of 45 products has 5 rows`);
      await catalogPager.getByRole("button", { name: "Trang trước" }).click();
      assert.match(await catalogPager.innerText(), /Trang 2\/3/);

      // Selections made on one page survive paging.
      await pickPager.getByRole("button", { name: "Trang sau" }).click();
      await page.locator("ul.products-pick li input[type=checkbox]:not(:disabled)").first().check();
      await pickPager.getByRole("button", { name: "Trang trước" }).click();
      await pickPager.getByRole("button", { name: "Trang sau" }).click();
      assert.equal(
        await page.locator("ul.products-pick li input[type=checkbox]:checked").count(),
        1,
        `${width}: a choice on page 2 is still checked after paging`,
      );
      await page.getByText(/Lưu lựa chọn \(1 sản phẩm\)/).waitFor();

      const metrics = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        buttons: [...document.querySelectorAll(".list-pager button")].map((b) =>
          Math.round(b.getBoundingClientRect().height),
        ),
        pagerFits: [...document.querySelectorAll(".list-pager")].every((n) => {
          const r = n.getBoundingClientRect();
          return r.left >= 0 && r.right <= document.documentElement.clientWidth + 1;
        }),
      }));
      assert.equal(metrics.overflow, false, `${width}: no horizontal overflow`);
      assert.equal(metrics.pagerFits, true, `${width}: pager inside the viewport`);
      if (width === 390)
        assert.ok(
          metrics.buttons.every((h) => h >= 44),
          `390: pager buttons >= 44px ${metrics.buttons}`,
        );
      assert.deepEqual(errors, []);
      if (shotDir) {
        fs.mkdirSync(shotDir, { recursive: true });
        await catalogPager.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: path.join(shotDir, `pagination-${width}.png`),
          fullPage: true,
        });
      }
      console.log(`PASS pagination ${width}`, JSON.stringify(metrics));
      await page.close();
    }

    // AvatarPicker: 30 avatars, 12 per page.
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await page.goto(`${origin}/tools/.list-pagination-avatar.html`, { waitUntil: "networkidle" });
      const radios = page.getByRole("radio");
      await radios.first().waitFor({ timeout: 30000 });
      assert.equal(await radios.count(), 12, "avatar page 1 has 12 cards");
      assert.match(await page.locator(".list-pager").innerText(), /Trang 1\/3/);
      // Arrow right from the last card of page 1 selects the first card of page 2 and keeps keyboard focus.
      await radios.first().focus();
      // Select card 12 first (arrow keys move the selection), then cross the boundary.
      for (let i = 0; i < 11; i++) await page.keyboard.press("ArrowRight");
      await page.getByRole("radio", { name: /Avatar 12/ }).waitFor();
      await page.getByRole("radio", { name: /Avatar 12/ }).focus();
      await page.keyboard.press("ArrowRight");
      await page.getByRole("radio", { name: /Avatar 13/ }).waitFor();
      assert.match(await page.locator(".list-pager").innerText(), /Trang 2\/3/);
      await page.waitForFunction(() => document.activeElement?.textContent?.includes("Avatar 13"));
      // Selection on page 2, browse to page 3 by the pager: one card of page 3 must be the tab stop.
      await page.getByRole("button", { name: "Trang sau" }).click();
      assert.match(await page.locator(".list-pager").innerText(), /Trang 3\/3/);
      const stops = await page.locator('[role="radio"][tabindex="0"]').count();
      assert.equal(
        stops,
        1,
        "exactly one visible card is reachable with Tab when the selection is off-page",
      );
      console.log("PASS avatar picker pagination keyboard");
      await page.close();
    }
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
    fs.rmSync(avatarFile, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
