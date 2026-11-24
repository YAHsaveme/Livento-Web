// Real ProductGuidedEditor (fixture API, no network): a first-time seller sees only what is needed to
// save (name and price, plus brand, category, one line and stock); the long optional descriptions
// wait behind one clear disclosure. The completeness line stays in view, anything typed is kept and
// sent whether or not the disclosure is open, an error inside it opens it, and an existing product
// with information opens expanded. Runs at 375x812, 768x1024 and 1280x900.
// Run: node tools/test-product-form-disclosure.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { startVite } = require("./fixtures/smoke-api.cjs");
const studio = path.resolve(__dirname, "..");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:12px;max-width:100%;box-sizing:border-box"></main><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss');
await import('/src/components/studio/guided-studio.scss');
const {api}=await import('/src/api.ts');
const {ProductGuidedEditor}=await import('/src/components/products/ProductGuidedEditor.tsx');
const query=new URLSearchParams(location.search);
window.calls=[]; window.plans=[];
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const base={id:'p1',tenant_id:'t',name:'Áo thun',short_description:'',description:'',status:'active',stock:0,price_vnd:150000,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:''};
const existing=query.get('existing')==='1'?{...base,claims:[{id:'c1',claim_type:'feature',claim_text:'Vải cotton 100%',status:'approved'}]}:null;
api.createProduct=async(_t,input)=>{window.calls.push('create');window.created=input;await sleep(100);return {...base,name:input.name,price_vnd:input.price_vnd};};
api.updateProduct=async(_t,id,input)=>{window.calls.push('update');return {...base,...input};};
api.getProduct=async()=>({...base,claims:existing?existing.claims:[]});
api.createProductClaim=async(_t,_id,body)=>{window.calls.push('claim');window.plans.push(body);return {id:'n'+window.plans.length,claim_type:body.claim_type,claim_text:body.claim_text,status:'approved'};};
api.updateProductClaim=async(_t,_p,id,body)=>{window.calls.push('approve');const made=window.plans[Number(String(id).slice(1))-1]||{};return {id,claim_type:made.claim_type,claim_text:made.claim_text,status:body.status||'approved'};};
function Host(){
  const [prod,setProd]=React.useState(existing);
  const [busy,setBusy]=React.useState('');
  const busyRef=React.useRef('');
  const run=async(key,action)=>{if(busyRef.current)return;busyRef.current=key;setBusy(key);try{await action();}catch(e){window.lastError=e.message;}finally{busyRef.current='';setBusy('');}};
  return React.createElement(ProductGuidedEditor,{key:'k',tenantID:'t',product:prod,canManage:true,busy,messageNode:null,run,onSaved:async(p)=>{setProd(p);window.saved=(window.saved||0)+1;},onClose:()=>{}});
}
createRoot(document.getElementById('fixture')).render(React.createElement(Host));
</script></body></html>`;
const file = path.join(studio, "tools/.product-form-disclosure.html");

const VIEWPORTS = { phone: [375, 812], tablet: [768, 1024], desktop: [1280, 900] };
const OPTIONAL = [
  "Đặc điểm nổi bật",
  "Chất liệu và thành phần",
  "Lợi ích và phù hợp với ai",
  "Cách dùng, chọn size, bảo quản",
  "Ưu đãi và điều kiện",
  "Bảo hành và đổi trả",
  "Giao hàng và thanh toán",
  "Chứng nhận và cam kết",
  "Lưu ý khi mua",
  "Khách hay hỏi",
  "Thông tin khác",
];
const DISCLOSURE = /Thêm thông tin cho người dẫn AI/;

let browser;
let vite;
const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push([true, name]);
    console.log("✔", name);
  } catch (error) {
    results.push([false, name]);
    console.log("✖", name, "\n   ", String(error.message).split("\n").slice(0, 3).join("\n    "));
  }
}

async function withForm(viewport, query, fn) {
  const [width, height] = VIEWPORTS[viewport];
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(`${vite.origin}/tools/.product-form-disclosure.html${query}`);
    await page.getByLabel(/^Tên sản phẩm/).waitFor();
    const result = await fn(page);
    assert.deepEqual(errors, []);
    return result;
  } finally {
    await page.close();
  }
}

const optionalVisible = (page) =>
  page.evaluate((labels) => {
    // A closed <details> keeps its boxes in Chrome (content-visibility: hidden), so ask the browser.
    const visible = (el) =>
      el.checkVisibility({
        contentVisibilityAuto: true,
        visibilityProperty: true,
        opacityProperty: true,
      });
    return labels.filter((label) =>
      [...document.querySelectorAll("textarea")].some(
        (t) => visible(t) && (t.closest("label")?.textContent || "").includes(label),
      ),
    );
  }, OPTIONAL);
const save = (page) => page.getByRole("button", { name: /^Lưu sản phẩm/ });

(async () => {
  fs.writeFileSync(file, html);
  vite = await startVite(Number(process.env.LIVENTO_FORM_DISCLOSURE_PORT || 46269), {});
  browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of Object.keys(VIEWPORTS)) {
      await test(`${viewport}: a new product shows the basics and a disclosure, not eleven text boxes`, async () => {
        const seen = await withForm(viewport, "", async (page) => ({
          optional: await optionalVisible(page),
          disclosure: await page.getByText(DISCLOSURE).first().isVisible(),
          completeness: await page
            .getByText(/Độ đầy đủ: 0\/\d+/)
            .first()
            .isVisible(),
          saveTop: await save(page).evaluate((el) => el.getBoundingClientRect().top + scrollY),
          docHeight: await page.evaluate(() => document.documentElement.scrollHeight),
          overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        }));
        console.log(
          `   measured ${viewport}: save button at ${Math.round(seen.saveTop)}px, page ${seen.docHeight}px, optional boxes shown ${seen.optional.length}`,
        );
        assert.deepEqual(seen.optional, [], "no optional description is shown");
        assert.equal(seen.disclosure, true, "the disclosure is shown");
        assert.equal(seen.completeness, true, "the completeness line stays in view");
        assert.ok(seen.overflow <= 1, `horizontal overflow ${seen.overflow}px`);
        if (viewport === "phone")
          assert.ok(
            seen.saveTop < 2.5 * 812,
            `save is within 2.5 screens (${Math.round(seen.saveTop)}px)`,
          );
      });
    }

    await test("name and price alone still save, with no confirmation needed", async () => {
      const calls = await withForm("phone", "", async (page) => {
        await page.getByLabel(/^Tên sản phẩm/).fill("Áo thun cotton nam");
        await page.getByLabel(/^Giá bán/).fill("159000");
        await save(page).click();
        await page.waitForFunction(() => window.saved === 1);
        return page.evaluate(() => window.calls);
      });
      assert.deepEqual(calls, ["create"]);
    });

    await test("the disclosure opens from the keyboard and shows every optional description", async () => {
      const shown = await withForm("phone", "", async (page) => {
        const summary = page.locator("summary", { hasText: DISCLOSURE });
        await summary.focus();
        await page.keyboard.press("Enter");
        await page.getByRole("textbox", { name: /^Đặc điểm nổi bật/ }).waitFor();
        return {
          optional: await optionalVisible(page),
          expanded: await page.locator("details.products-optional").evaluate((d) => d.open),
        };
      });
      assert.equal(shown.expanded, true);
      assert.deepEqual(shown.optional.sort(), [...OPTIONAL].sort());
    });

    await test("what was typed is kept and saved when the disclosure is closed again", async () => {
      const plans = await withForm("desktop", "", async (page) => {
        await page.getByLabel(/^Tên sản phẩm/).fill("Áo thun cotton nam");
        await page.getByLabel(/^Giá bán/).fill("159000");
        await page.locator("summary", { hasText: DISCLOSURE }).click();
        await page.getByRole("textbox", { name: /^Đặc điểm nổi bật/ }).fill("Vải cotton 100%");
        await page.locator("summary", { hasText: DISCLOSURE }).click();
        assert.deepEqual(await optionalVisible(page), []);
        await page.getByRole("checkbox", { name: /^Tôi xác nhận/ }).check();
        await save(page).click();
        await page.waitForFunction(() => window.saved === 1);
        return page.evaluate(() => window.plans);
      });
      assert.ok(
        plans.some((p) => p.claim_text === "Vải cotton 100%"),
        JSON.stringify(plans),
      );
    });

    await test("an error inside the optional fields opens the disclosure and is shown", async () => {
      const shown = await withForm("phone", "", async (page) => {
        await page.getByLabel(/^Tên sản phẩm/).fill("Áo thun cotton nam");
        await page.getByLabel(/^Giá bán/).fill("159000");
        await page.locator("summary", { hasText: DISCLOSURE }).click();
        await page.getByRole("textbox", { name: /^Ưu đãi và điều kiện/ }).fill("Giảm 20%");
        await page.getByRole("checkbox", { name: /^Tôi xác nhận/ }).check();
        // Close it again: the problem must bring it back.
        await page.locator("summary", { hasText: DISCLOSURE }).click();
        assert.deepEqual(await optionalVisible(page), []);
        await save(page).click();
        const alert = page.getByRole("alert").filter({ hasText: /Ghi rõ ưu đãi đến ngày nào/ });
        await alert.waitFor();
        return {
          open: await page.locator("details.products-optional").evaluate((d) => d.open),
          alert: await alert.isVisible(),
          calls: await page.evaluate(() => window.calls),
        };
      });
      assert.equal(shown.open, true);
      assert.equal(shown.alert, true);
      assert.deepEqual(shown.calls, [], "nothing was saved");
    });

    await test("an existing product that already has information opens expanded", async () => {
      const shown = await withForm("desktop", "?existing=1", async (page) => ({
        open: await page.locator("details.products-optional").evaluate((d) => d.open),
        value: await page.getByRole("textbox", { name: /^Đặc điểm nổi bật/ }).inputValue(),
      }));
      assert.equal(shown.open, true);
      assert.match(shown.value, /Vải cotton 100%/);
    });

    await test("the disclosure summary is a tappable 44px control on a phone", async () => {
      const box = await withForm("phone", "", (page) =>
        page.locator("summary", { hasText: DISCLOSURE }).evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height) };
        }),
      );
      assert.ok(box.h >= 44, `summary is ${box.h}px high`);
      assert.ok(box.w >= 44);
    });
  } finally {
    await browser.close();
    vite.stop();
    fs.rmSync(file, { force: true });
  }
  const failed = results.filter(([ok]) => !ok).length;
  console.log(`ℹ tests ${results.length}\nℹ pass ${results.length - failed}\nℹ fail ${failed}`);
  process.exitCode = failed ? 1 : 0;
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
