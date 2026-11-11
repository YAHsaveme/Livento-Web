// Layout check of "Thêm sản phẩm" + "Tách thông tin" with the 20 facts Anh pasted (2026-11-10).
// Local vite + Chrome/Chromium, no network. Screenshots: output/playwright/product-intake
// (INTAKE_SHOT_PREFIX=before|after). Asserts: no horizontal overflow, one row per card, no clipped button.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46244;
const origin = `http://127.0.0.1:${port}`;
const prefix = process.env.INTAKE_SHOT_PREFIX || "after";
const dir = path.resolve(studio, "../../output/playwright/product-intake");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div class="app-shell"><main id="fixture" class="content-grid"></main></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss'); await import('/src/components/studio/guided-studio.scss');
const {api}=await import('/src/api.ts');
const {ProductGuidedEditor}=await import('/src/components/products/ProductGuidedEditor.tsx');
const G={f:'feature',u:'usage',b:'benefit',p:'promotion',w:'warranty',s:'shipping',l:'limitation'};
const R={g:'guarantee',d:'discount',t:'time_limited'};
const rows=[
['f','Tên sản phẩm: Máy xay sinh tố cầm tay mini sạc USB Fresho M2',[]],
['f','Ngành hàng: Đồ gia dụng nhà bếp',[]],
['p','Giá: 289.000 đồng (giá niêm yết 399.000 đồng, đang giảm khoảng 28%)',['d']],
['b','Đối tượng: Dân văn phòng, sinh viên, người tập gym muốn làm nước ép, sinh tố tại chỗ',[]],
['f','Dung tích 380 ml',[]],['f','Thân nhựa Tritan không chứa BPA',[]],['f','6 lưỡi dao thép không gỉ',[]],
['f','Một lần sạc đầy xay được khoảng 12 mẻ',[]],
['u','Tự làm sạch bằng cách xay nước xà phòng loãng 15 giây',[]],
['f','Nắp kín chống tràn',[]],['f','Bỏ vừa túi xách',[]],['f','Nhỏ gọn nặng 420 g',[]],
['u','Xay trái cây mềm, đá viên nhỏ và rau lá trong khoảng 30 giây',[]],
['f','Có 3 màu (kem, xanh bạc hà, hồng phấn)',[]],
['w','Bảo hành 6 tháng',['g']],['w','Lỗi do nhà sản xuất đổi mới trong 7 ngày',['g']],
['s','Miễn phí vận chuyển đơn từ 199.000 đồng',['d']],
['l','Không xay đồ nóng và không xay xương hay đá cục lớn',[]],
['w','Đổi trả trong 30 ngày',['g','t']],
['p','Tặng kèm 1 cáp sạc USB-C và 1 chổi vệ sinh khi mua trong tuần này',['d','t']],
];
const facts=rows.map(([g,text,fl],i)=>({index:i,type:G[g],text,evidence:text.replace(/^[^:]+: /,''),flags:fl.map(k=>R[k])}));
api.extractProductIntake=async()=>({facts,dropped_count:1,dropped:[{reason:'number_not_in_source',count:1,label:'có số hoặc giá không có trong văn bản gốc'}],warnings:[{code:'policy_period_conflict',kind:'return',facts:[15,18],message:'Hai ý về đổi trả/bảo hành có thời hạn khác nhau, hãy kiểm tra trước khi dùng'}]});
api.commitProductIntake=async()=>({created:[],skipped_duplicates:0});
const product={id:'p1',tenant_id:'t',name:'Máy xay Fresho M2',short_description:'',description:'',status:'active',price_vnd:289000,stock:5,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:''};
const q=new URL(location.href).searchParams; const isNew=q.has('new');
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
window.calls=[]; let failOnce=q.has('fail');
api.createProduct=async(_t,input)=>{window.calls.push('create');await sleep(300);if(failOnce){failOnce=false;throw new Error('Lỗi lưu thử');}return {...product,name:input.name};};
api.updateProduct=async()=>{window.calls.push('update');return product;};
api.getProduct=async()=>product;
// Host mimics ProductsPanel: onSaved swaps the product prop, then awaits a list refresh (editor re-renders meanwhile).
function Host(){
  const [prod,setProd]=React.useState(isNew?null:product);
  const [busy,setBusy]=React.useState('');
  const busyRef=React.useRef('');
  const run=async(key,action)=>{if(busyRef.current)return;busyRef.current=key;setBusy(key);try{await action();}catch(e){window.runError=e.message;}finally{busyRef.current='';setBusy('');}};
  return React.createElement(ProductGuidedEditor,{key:'k',tenantID:'t',product:prod,canManage:true,busy,messageNode:null,run,onSaved:async(p)=>{setProd(p);await sleep(250);},onClose:()=>{}});
}
createRoot(document.getElementById('fixture')).render(React.createElement(Host));
</script></body></html>`;
const file = path.join(studio, "tools/.intake-preview.html");
fs.writeFileSync(file, html);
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
  {
    cwd: studio,
    windowsHide: true,
    stdio: "ignore",
    env: { ...process.env, VITE_PRODUCT_INTAKE_ENABLED: "true" },
  },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(origin + "/")).ok) break;
    } catch {}
    await sleep(500);
  }
  const browser = await chromium.launch({ channel: process.env.INTAKE_CHANNEL || "chrome" });
  try {
    for (const scheme of ["light", "dark"])
      for (const width of (process.env.INTAKE_WIDTHS || "390,1280").split(",").map(Number)) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          colorScheme: scheme,
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
        await page.goto(origin + "/tools/.intake-preview.html");
        await page.getByLabel("Văn bản gốc").waitFor({ timeout: 15000 });
        await page
          .getByLabel("Văn bản gốc")
          .fill("Tên sản phẩm: Máy xay Fresho M2. Dung tích 380 ml.");
        await page.getByRole("button", { name: "Tách thông tin" }).click();
        await page.getByText(/Tìm thấy 20 ý/).waitFor();
        const name = `${prefix}-${scheme}-${width}`;
        await page.screenshot({ path: path.join(dir, name + "-form.png"), fullPage: true });
        await page.locator(".intake-footer").scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(dir, name + "-viewport.png") });
        const list = page.locator(".products-intake-list");
        await list.scrollIntoViewIfNeeded();
        await list.screenshot({ path: path.join(dir, name + "-list.png") });
        for (const [i, n] of [
          [2, "card1"],
          [19, "card2"],
        ])
          await page
            .locator(".products-intake-list > li")
            .nth(i)
            .screenshot({ path: path.join(dir, `${name}-${n}.png`) });
        const m = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          rows: document.querySelectorAll(".products-intake-list > li").length,
          tallest: Math.max(
            ...[...document.querySelectorAll(".products-intake-list > li")].map(
              (e) => e.getBoundingClientRect().height,
            ),
          ),
        }));
        assert.ok(m.overflow <= 1, `${name}: horizontal overflow ${m.overflow}`);
        // Alignment: risky cards have chips above a "tick + sentence" row; tick vs text centre <= 4px.
        for (const ticked of [false, true]) {
          await page.evaluate((v) => {
            for (const b of document.querySelectorAll(".intake-confirm input")) {
              if (b.checked !== v) b.click();
            }
          }, ticked);
          if (ticked) await list.screenshot({ path: path.join(dir, name + "-list-ticked.png") });
          const a = await page.evaluate(() =>
            [...document.querySelectorAll(".products-intake-list > li")]
              .filter((li) => li.querySelector(".intake-confirm"))
              .map((li) => {
                const r = (e) => e.getBoundingClientRect();
                const mid = (b) => b.top + b.height / 2;
                const box = r(li.querySelector(".intake-confirm input"));
                const lab = r(li.querySelector(".intake-confirm"));
                const txt = r(li.querySelector(".intake-confirm span"));
                const chips = r(li.querySelector(".intake-chips"));
                const use = li.querySelector(".intake-use input");
                return {
                  dy: Math.abs(mid(box) - mid(txt)),
                  w: box.width,
                  h: box.height,
                  labelH: lab.height,
                  chipsAbove: chips.bottom <= lab.top + 0.5,
                  chipCount: li.querySelectorAll(".intake-chip").length,
                  inside: txt.right <= lab.right + 0.5 && box.left >= lab.left - 0.5,
                  useDy: Math.abs(mid(r(use)) - mid(r(use.parentElement))),
                };
              }),
          );
          assert.ok(a.length >= 5, `${name}: expected risky cards, got ${a.length}`);
          for (const x of a) {
            const msg = `${name} ticked=${ticked} ${JSON.stringify(x)}`;
            assert.ok(x.dy <= 4, `confirm tick not centred on text: ${msg}`);
            assert.ok(Math.abs(x.w - 20) <= 0.5 && Math.abs(x.h - 20) <= 0.5, `tick size: ${msg}`);
            assert.ok(x.labelH >= 44, `confirm tap area < 44px: ${msg}`);
            assert.ok(x.chipsAbove && x.inside, `chips/confirm layout: ${msg}`);
            assert.ok(x.useDy <= 4, `use tick off group: ${msg}`);
          }
        }
        assert.equal(m.rows, 20);
        assert.deepEqual(errors, []);
        console.log(name, JSON.stringify(m));
        await context.close();
      }
    // Regression: extract before the product is saved (draft save in the middle).
    for (const mode of ["", "&fail=1"]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
      await page.goto(origin + "/tools/.intake-preview.html?new=1" + mode);
      await page.getByLabel("Văn bản gốc").waitFor({ timeout: 15000 });
      await page.getByLabel(/^Tên sản phẩm/).fill("Máy xay Fresho M2");
      await page.getByLabel(/^Giá bán/).fill("289000");
      await page.getByLabel("Văn bản gốc").fill("Dung tích 380 ml. Bảo hành 6 tháng.");
      const go = page.getByRole("button", { name: "Tách thông tin" });
      await go.dblclick();
      if (mode === "") {
        await page.getByText(/Tìm thấy 20 ý/).waitFor({ timeout: 10000 });
        assert.equal(
          await page.getByLabel("Văn bản gốc").inputValue(),
          "Dung tích 380 ml. Bảo hành 6 tháng.",
        );
        assert.deepEqual(await page.evaluate(() => window.calls), ["create"]);
      } else {
        await page.waitForFunction(() => window.runError);
        await page.waitForTimeout(500);
        assert.equal(
          await page.getByLabel("Văn bản gốc").inputValue(),
          "Dung tích 380 ml. Bảo hành 6 tháng.",
        );
        assert.equal(await page.getByText(/Tìm thấy/).count(), 0);
        // retry works and creates the product once more (the first create failed)
        await go.click();
        await page.getByText(/Tìm thấy 20 ý/).waitFor({ timeout: 10000 });
        assert.deepEqual(await page.evaluate(() => window.calls), ["create", "create"]);
      }
      await page.close();
    }
    for (const width of [390, 1280]) {
      // Unsaved new product: the paste box is already open; extracting saves a minimal draft first.
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(origin + "/tools/.intake-preview.html?new=1");
      await page.getByLabel("Văn bản gốc").waitFor({ timeout: 15000 });
      await page.screenshot({ path: path.join(dir, `${prefix}-new-${width}.png`) });
      await page.close();
    }
  } finally {
    await browser.close();
    server.kill();
    fs.rmSync(file, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
