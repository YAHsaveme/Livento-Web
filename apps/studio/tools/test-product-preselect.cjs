// Real ProductsPanel (fixture API, no network): a product the seller has just ADDED is ticked for the
// session on its own, with a line next to "Lưu lựa chọn" saying so; nothing is saved until the seller
// presses it. Editing an existing product, a locked session or a product that is not on sale do not
// tick anything. Runs at 375x812 (phone) and 1280.
// Run: node tools/test-product-preselect.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = Number(process.env.LIVENTO_PRESELECT_PORT || "46268");
const origin = `http://127.0.0.1:${port}`;
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts';
import {ProductsPanel} from '/src/components/ProductsPanel.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss');
await import('/src/components/studio/guided-studio.scss');
const query = new URLSearchParams(location.search);
const base = (id, name, status = 'active') => ({id, name, price_vnd: 199000, stock: 5, status, approved_claims: 0, pending_claims: 0, claims: [], short_description: '', description: '', created_at: '', updated_at: ''});
let products = [base('p1', 'Áo thun cổ tròn'), base('p2', 'Quần jean nam')];
let sessionProducts = (query.get('picked') || '').split(',').filter(Boolean);
window.calls = [];
api.listProducts = async () => products.slice();
api.getSessionProducts = async () => ({session_id: 's1', product_ids: sessionProducts.slice(), locked: query.get('locked') === '1'});
api.setSessionProducts = async (_t, _s, ids) => { window.calls.push({set: ids.slice()}); sessionProducts = ids.slice(); return {session_id: 's1', product_ids: ids.slice(), locked: false}; };
api.getProduct = async (_t, id) => products.find((p) => p.id === id);
api.createProduct = async (_t, input) => { const p = base('pnew', input.name, query.get('status') || 'active'); p.price_vnd = input.price_vnd; products = [...products, p]; window.calls.push({create: input.name}); return p; };
api.updateProduct = async (_t, id, input) => { const p = products.find((x) => x.id === id); Object.assign(p, {name: input.name}); window.calls.push({update: id}); return p; };
function Host() {
  return React.createElement('div', {className: 'app-shell', style: {display: 'block', padding: 12}},
    React.createElement(ProductsPanel, {tenantID: 't1', sessions: [{id: 's1', title: 'Phiên thử', status: 'draft'}], selectedSessionID: 's1', onSelectSession() {}, canManage: true, startWithNewProduct: query.get('start') === '1', onBackToSession: query.get('back') === '1' ? () => { window.backCalls = (window.backCalls || 0) + 1; } : undefined}));
}
createRoot(document.getElementById('root')).render(React.createElement(Host));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.product-preselect.html");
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

const VIEWPORTS = { phone: { width: 375, height: 812 }, desktop: { width: 1280, height: 900 } };

async function withPanel(viewport, query, fn) {
  const page = await browser.newPage({ viewport: VIEWPORTS[viewport] });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.goto(`${origin}/tools/.product-preselect.html${query}`, {
      waitUntil: "networkidle",
    });
    await page.locator("ul.products-pick li").first().waitFor({ timeout: 30000 });
    const result = await fn(page);
    assert.deepEqual(errors, []);
    return result;
  } finally {
    await page.close();
  }
}

const calls = (page) => page.evaluate(() => window.calls);
const saveSelection = (page) => page.getByRole("button", { name: /^Lưu lựa chọn/ });
const pickedNames = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("ul.products-pick li")]
      .filter((li) => li.querySelector("input").checked)
      .map((li) => li.querySelector("strong").textContent),
  );
const hint = (page) => page.locator(".products-preselected");

async function addProduct(page, name, price = "299000") {
  await page.getByRole("button", { name: "Thêm sản phẩm" }).click();
  await page.getByLabel("Tên sản phẩm (bắt buộc)").fill(name);
  await page.getByLabel("Giá bán (đồng, bắt buộc)").fill(price);
  await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
  await page.locator(".products-editor").waitFor({ state: "detached", timeout: 10000 });
}

let browser;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

for (const viewport of ["phone", "desktop"]) {
  test(`${viewport}: a newly added product is ticked for the session and says so`, async () => {
    const result = await withPanel(viewport, "", async (page) => {
      await addProduct(page, "Serum Mộc Lạc");
      await hint(page).waitFor();
      return {
        picked: await pickedNames(page),
        hint: await hint(page).innerText(),
        role: await hint(page).getAttribute("role"),
        enabled: await saveSelection(page).isEnabled(),
        label: await saveSelection(page).innerText(),
        calls: await calls(page),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      };
    });
    assert.deepEqual(result.picked, ["Serum Mộc Lạc"]);
    assert.match(result.hint, /Đã chọn sẵn “Serum Mộc Lạc” cho phiên này/);
    assert.match(result.hint, /Lưu lựa chọn/);
    assert.equal(result.role, "status");
    assert.equal(result.enabled, true);
    assert.match(result.label, /1 sản phẩm/);
    assert.deepEqual(
      result.calls,
      [{ create: "Serum Mộc Lạc" }],
      "nothing is saved for the session yet",
    );
    assert.ok(result.overflow <= 1, `horizontal overflow ${result.overflow}px`);
  });
}

test("pressing Lưu lựa chọn saves exactly the ticked products and the line goes away", async () => {
  const result = await withPanel("phone", "?picked=p1", async (page) => {
    await addProduct(page, "Serum Mộc Lạc");
    await hint(page).waitFor();
    const before = await pickedNames(page);
    await saveSelection(page).click();
    await page.getByText("Đã lưu sản phẩm cho phiên.").waitFor();
    await page.waitForTimeout(300);
    return { before, hints: await hint(page).count(), calls: await calls(page) };
  });
  assert.deepEqual(result.before, ["Áo thun cổ tròn", "Serum Mộc Lạc"], "earlier choices are kept");
  assert.deepEqual(result.calls.at(-1), { set: ["p1", "pnew"] });
  assert.equal(result.hints, 0);
});

test("the seller can untick the new product and the line goes away", async () => {
  const hints = await withPanel("desktop", "", async (page) => {
    await addProduct(page, "Serum Mộc Lạc");
    await hint(page).waitFor();
    await page.getByRole("checkbox", { name: /^Serum Mộc Lạc/ }).uncheck();
    await page.waitForTimeout(200);
    return hint(page).count();
  });
  assert.equal(hints, 0);
});

test("editing an existing product ticks nothing", async () => {
  const result = await withPanel("desktop", "", async (page) => {
    await page.getByRole("button", { name: /Sửa/ }).first().click();
    await page.getByLabel("Tên sản phẩm (bắt buộc)").fill("Áo thun cổ tròn đổi tên");
    await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
    await page.waitForTimeout(1200);
    return {
      picked: await pickedNames(page),
      hints: await hint(page).count(),
      calls: await calls(page),
    };
  });
  assert.deepEqual(result.picked, []);
  assert.equal(result.hints, 0);
  assert.ok(result.calls.some((c) => c.update === "p1"));
});

test("a session that no longer takes products does not get one ticked", async () => {
  const result = await withPanel("desktop", "?locked=1", async (page) => {
    await addProduct(page, "Serum Mộc Lạc");
    await page.waitForTimeout(500);
    return { picked: await pickedNames(page), hints: await hint(page).count() };
  });
  assert.deepEqual(result.picked, []);
  assert.equal(result.hints, 0);
});

test("a new product that is not on sale is not ticked", async () => {
  const result = await withPanel("desktop", "?status=draft", async (page) => {
    await addProduct(page, "Serum Mộc Lạc");
    await page.waitForTimeout(500);
    return { picked: await pickedNames(page), hints: await hint(page).count() };
  });
  assert.deepEqual(result.picked, []);
  assert.equal(result.hints, 0);
});

// Opened from a session ---------------------------------------------------------------------------

const back = (page) => page.getByRole("group", { name: "Quay lại phiên" });
const backCalls = (page) => page.evaluate(() => window.backCalls || 0);

test("from a session's add-first-product the form is already open", async () => {
  const shown = await withPanel("phone", "?start=1&back=1", async (page) => ({
    open: await page.getByLabel("Tên sản phẩm (bắt buộc)").isVisible(),
    focused: await page.evaluate(() =>
      document.activeElement?.classList.contains("products-editor"),
    ),
  }));
  assert.equal(shown.open, true);
  assert.equal(shown.focused, true, "keyboard focus is in the form");
});

test("opened from the menu the form is closed and there is no way back to a session", async () => {
  const shown = await withPanel("desktop", "", async (page) => ({
    editors: await page.locator(".products-editor").count(),
    back: await back(page).count(),
  }));
  assert.deepEqual(shown, { editors: 0, back: 0 });
});

test("after adding the first product one button saves the choice and returns to the session", async () => {
  const result = await withPanel("phone", "?start=1&back=1", async (page) => {
    await page.getByLabel("Tên sản phẩm (bắt buộc)").fill("Serum Mộc Lạc");
    await page.getByLabel("Giá bán (đồng, bắt buộc)").fill("299000");
    await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
    await page.locator(".products-editor").waitFor({ state: "detached", timeout: 10000 });
    const primary = back(page).getByRole("button", { name: "Lưu lựa chọn và quay lại phiên" });
    await primary.waitFor();
    const height = await primary.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    await primary.click();
    await page.waitForFunction(() => window.backCalls === 1);
    return { calls: await calls(page), height };
  });
  assert.deepEqual(result.calls.at(-1), { set: ["pnew"] });
  assert.ok(result.height >= 44, `the button is ${result.height}px high`);
});

test("returning with a saved choice goes back at once, with nothing to confirm", async () => {
  const result = await withPanel("desktop", "?back=1&picked=p1", async (page) => {
    let dialogs = 0;
    page.on("dialog", async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });
    await back(page).getByRole("button", { name: "Quay lại phiên", exact: true }).click();
    await page.waitForFunction(() => window.backCalls === 1);
    return { dialogs, calls: await calls(page) };
  });
  assert.equal(result.dialogs, 0);
  assert.deepEqual(result.calls, []);
});

test("returning without saving a pending choice asks first and saves nothing", async () => {
  const result = await withPanel("desktop", "?start=1&back=1", async (page) => {
    await page.getByLabel("Tên sản phẩm (bắt buộc)").fill("Serum Mộc Lạc");
    await page.getByLabel("Giá bán (đồng, bắt buộc)").fill("299000");
    await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
    await page.locator(".products-editor").waitFor({ state: "detached", timeout: 10000 });
    const link = back(page).getByRole("button", { name: "Quay lại phiên (không lưu lựa chọn)" });
    await link.waitFor();
    const messages = [];
    page.once("dialog", async (dialog) => {
      messages.push(dialog.message());
      await dialog.dismiss();
    });
    await link.click();
    await page.waitForTimeout(300);
    const afterDismiss = await backCalls(page);
    page.once("dialog", async (dialog) => dialog.accept());
    await link.click();
    await page.waitForFunction(() => window.backCalls === 1);
    return { messages, afterDismiss, calls: await calls(page) };
  });
  assert.match(result.messages[0], /chưa lưu lựa chọn sản phẩm/);
  assert.equal(result.afterDismiss, 0, "dismissing the question stays on the page");
  assert.deepEqual(result.calls, [{ create: "Serum Mộc Lạc" }], "no choice was saved");
});

test("the way back fits a phone and comes before the product list", async () => {
  const shown = await withPanel("phone", "?back=1", async (page) => ({
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    order: await page.evaluate(() => {
      const group = document.querySelector(".products-return");
      const list = document.querySelector("ul.products-pick");
      return Boolean(
        group && list && group.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }),
  }));
  assert.ok(shown.overflow <= 1);
  assert.equal(shown.order, true);
});

(async () => {
  let failed = 0;
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const [name, fn] of tests) {
      try {
        await fn();
        console.log("✔", name);
      } catch (error) {
        failed += 1;
        console.log(
          "✖",
          name,
          "\n   ",
          String(error.message).split("\n").slice(0, 3).join("\n    "),
        );
      }
    }
    console.log(`ℹ tests ${tests.length}\nℹ pass ${tests.length - failed}\nℹ fail ${failed}`);
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
  }
  process.exitCode = failed ? 1 : 0;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
