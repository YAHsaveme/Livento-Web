// Real ProductsPanel: after the final "Lưu sản phẩm" the editor closes, the catalog gets focus and the new row is
// highlighted with the success message next to it. Fixtures only, no network.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46267;
const origin = `http://127.0.0.1:${port}`;
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts';
import {ProductsPanel} from '/src/components/ProductsPanel.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const base = (id, name) => ({id, name, price_vnd: 199000, stock: 5, status: 'active', approved_claims: 0, pending_claims: 0, claims: [], short_description: '', description: '', created_at: '', updated_at: ''});
let products = Array.from({length: 25}, (_, i) => base('p' + (i + 1), 'Sản phẩm ' + String(i + 1).padStart(2, '0')));
api.listProducts = async () => products.slice();
api.getSessionProducts = async () => ({session_id: 's1', product_ids: [], locked: false});
api.getProduct = async (_t, id) => products.find((p) => p.id === id);
api.createProduct = async (_t, input) => { const p = base('pnew', input.name); p.price_vnd = input.price_vnd; products = [...products, p]; return p; };
api.updateProduct = async (_t, id, input) => { const p = products.find((x) => x.id === id); Object.assign(p, {name: input.name}); return p; };
function Host() {
  return React.createElement('div', {className: 'app-shell', style: {display: 'block', padding: 16}},
    React.createElement(ProductsPanel, {tenantID: 't1', sessions: [{id: 's1', title: 'Phiên thử', status: 'draft'}], selectedSessionID: 's1', onSelectSession() {}, canManage: true}));
}
createRoot(document.getElementById('root')).render(React.createElement(Host));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.product-save-close.html");
fs.writeFileSync(htmlFile, html);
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
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`${origin}/tools/.product-save-close.html`, { waitUntil: "networkidle" });
      await page.locator("table.products-table tbody tr").first().waitFor({ timeout: 30000 });
      await page.getByRole("button", { name: "Thêm sản phẩm" }).click();
      await page.getByLabel("Tên sản phẩm (bắt buộc)").fill("Serum thử nghiệm Mộc Lạc");
      await page.getByLabel("Giá bán (đồng, bắt buộc)").fill("299000");
      await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();

      // Editor closes, success message is shown in the catalog, focus and highlight land on the new row.
      await page.locator(".products-editor").waitFor({ state: "detached", timeout: 10000 });
      const message = page.locator(".products-catalog-anchor .products-notice");
      await message.waitFor({ timeout: 10000 });
      assert.match(await message.innerText(), /Đã lưu sản phẩm/);
      assert.equal(
        await page.evaluate(() =>
          document.activeElement?.classList.contains("products-catalog-anchor"),
        ),
        true,
        `${width}: focus is on the catalog`,
      );
      const row = page.locator("tr.is-just-saved");
      await row.waitFor({ timeout: 5000 });
      assert.match(await row.innerText(), /Serum thử nghiệm Mộc Lạc/);
      // 26 products, page size 20: the saved product (last) is on page 2 and the pager followed it.
      assert.match(await page.locator(".list-pager").last().innerText(), /Trang 2\/2/);
      await page.waitForTimeout(1200); // smooth scroll finishes
      const top = await page
        .locator(".products-catalog-anchor")
        .evaluate((el) => el.getBoundingClientRect().top);
      assert.ok(top >= -4 && top < 400, `${width}: catalog is brought into view (top ${top})`);
      await page.waitForTimeout(3600);
      assert.equal(
        await page.locator("tr.is-just-saved").count(),
        0,
        `${width}: highlight fades away`,
      );

      // Closing without saving still works and does not highlight anything.
      await page.getByRole("button", { name: "Thêm sản phẩm" }).click();
      await page.locator(".products-editor").waitFor();
      await page.getByRole("button", { name: "Đóng", exact: true }).click();
      await page.locator(".products-editor").waitFor({ state: "detached" });
      assert.equal(await page.locator("tr.is-just-saved").count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log("PASS product save closes the editor and focuses the catalog (390 / 1280)");
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
