// Add-product flow of the merchant (Fresho M2, 20 facts from tools/visual-check-product-intake.cjs):
// 1) save with only name + price, 2) open the paste box, extract, tick, confirm a risky fact, save the ticked facts.
// API replaced by in-page stubs that record calls (no network). Runs at 390px and 1280px.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { startVite } = require("./fixtures/smoke-api.cjs");
const studio = path.resolve(__dirname, "..");
const G = {
  f: "feature",
  u: "usage",
  b: "benefit",
  p: "promotion",
  w: "warranty",
  s: "shipping",
  l: "limitation",
};
const R = { g: "guarantee", d: "discount", t: "time_limited", o: "other_product" };
// [group, text, flags]: 4 plain-risk (guarantee/discount/time limited) facts are not pre-ticked.
const rows = [
  ["f", "Tên sản phẩm: Máy xay sinh tố cầm tay mini sạc USB Fresho M2", []],
  ["f", "Ngành hàng: Đồ gia dụng nhà bếp", ["o"]],
  ["p", "Giá: 289.000 đồng (giá niêm yết 399.000 đồng, đang giảm khoảng 28%)", ["d"]],
  ["b", "Đối tượng: Dân văn phòng, sinh viên, người tập gym", []],
  ["f", "Dung tích 380 ml", []],
  ["f", "Thân nhựa Tritan không chứa BPA", []],
  ["f", "6 lưỡi dao thép không gỉ", []],
  ["f", "Một lần sạc đầy xay được khoảng 12 mẻ", []],
  ["u", "Tự làm sạch bằng cách xay nước xà phòng loãng 15 giây", []],
  ["f", "Nắp kín chống tràn", []],
  ["f", "Bỏ vừa túi xách", []],
  ["f", "Nhỏ gọn nặng 420 g", []],
  ["u", "Xay trái cây mềm, đá viên nhỏ và rau lá trong khoảng 30 giây", []],
  ["f", "Có 3 màu (kem, xanh bạc hà, hồng phấn)", []],
  ["w", "Bảo hành 6 tháng", ["g"]],
  ["w", "Lỗi do nhà sản xuất đổi mới trong 7 ngày", ["g"]],
  ["s", "Miễn phí vận chuyển đơn từ 199.000 đồng", ["d"]],
  ["l", "Không xay đồ nóng và không xay xương hay đá cục lớn", []],
  ["w", "Đổi trả trong 30 ngày", ["g", "t"]],
  ["p", "Tặng kèm 1 cáp sạc USB-C và 1 chổi vệ sinh khi mua trong tuần này", ["d", "t"]],
];
const facts = rows.map(([g, text, fl], i) => ({
  index: i,
  type: G[g],
  text,
  evidence: text.replace(/^[^:]+: /, ""),
  flags: fl.map((k) => R[k]),
}));
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss'); await import('/src/components/studio/guided-studio.scss');
const {api}=await import('/src/api.ts');
const {ProductGuidedEditor}=await import('/src/components/products/ProductGuidedEditor.tsx');
const facts=${JSON.stringify(facts)};
window.calls=[]; window.commits=[];
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
api.extractProductIntake=async()=>{window.calls.push('extract');await sleep(200);return {facts,dropped_count:0,dropped:[],warnings:[]};};
api.commitProductIntake=async(_t,id,body)=>{
  window.calls.push('commit');
  window.commits.push({id,facts:body});
  const refused=body.findIndex(f=>f.text==='Dung tích 400 ml');
  if(refused>=0) throw Object.assign(new Error('Dung tích chưa được xác nhận.'),{code:'CLAIM_TEXT_NOT_ALLOWED',status:400,details:{indexes:[refused]}});
  const risk=body.findIndex(f=>f.text==='Dung tích 410 ml'&&!f.confirmed_risk);
  if(risk>=0) throw Object.assign(new Error('Hãy xác nhận dung tích mới.'),{code:'CLAIM_RISK_CONFIRMATION_REQUIRED',status:409,details:{indexes:[risk]}});
  return {created:body.map((f,i)=>({id:'c'+i,type:f.type,text:f.text})),skipped_duplicates:0,warnings:['Hãy kiểm tra thông tin bảo hành.']};
};
const base={id:'p1',tenant_id:'t',short_description:'',description:'',status:'active',stock:0,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:''};
api.createProduct=async(_t,input)=>{window.calls.push('create');window.created=input;await sleep(150);return {...base,name:input.name,price_vnd:input.price_vnd};};
api.updateProduct=async()=>{window.calls.push('update');return base;};
api.getProduct=async()=>base;
function Host(){
  const [prod,setProd]=React.useState(null);
  const [busy,setBusy]=React.useState('');
  const busyRef=React.useRef('');
  const [msg,setMsg]=React.useState('');
  const run=async(key,action)=>{if(busyRef.current)return;busyRef.current=key;setBusy(key);try{await action();}catch(e){setMsg(e.message);}finally{busyRef.current='';setBusy('');}};
  return React.createElement(ProductGuidedEditor,{key:'k',tenantID:'t',product:prod,canManage:true,busy,messageNode:null,run,onSaved:async(p)=>{setProd(p);window.saved=(window.saved||0)+1;},onClose:()=>{}});
}
createRoot(document.getElementById('fixture')).render(React.createElement(Host));
</script></body></html>`;
const file = path.join(studio, "tools/.smoke-product.html");

(async () => {
  fs.writeFileSync(file, html);
  const vite = await startVite(Number(process.env.SMOKE_PRODUCT_PORT || 46262), {
    VITE_PRODUCT_INTAKE_ENABLED: "true",
  });
  const browser = await chromium.launch({ headless: true });
  const open = async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(vite.origin + "/tools/.smoke-product.html");
    await page.getByLabel("Văn bản gốc").waitFor();
    return { page, errors };
  };
  const noOverflow = async (page, what) =>
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `${what}: horizontal overflow`,
    );
  try {
    for (const width of [390, 1280]) {
      // 1. Name + price only is enough to save (no description, no facts, no stock).
      {
        const { page, errors } = await open(width);
        await page.getByLabel(/^Tên sản phẩm/).fill("Máy xay Fresho M2");
        await page.getByLabel(/^Giá bán/).fill("1tr2");
        await page.getByText("= 1.200.000 đồng", { exact: true }).waitFor();
        assert.equal(await page.getByLabel("Tồn kho", { exact: true }).inputValue(), "");
        await page.getByRole("button", { name: "Lưu sản phẩm", exact: true }).click();
        await page.waitForFunction(() => window.saved === 1);
        assert.deepEqual(await page.evaluate(() => window.calls), ["create"]);
        const created = await page.evaluate(() => window.created);
        assert.equal(created.name, "Máy xay Fresho M2");
        assert.equal(created.price_vnd, 1200000);
        assert.equal("stock" in created, false);
        await noOverflow(page, "name+price save");
        assert.deepEqual(errors, []);
        await page.close();
      }
      // 2. Paste, extract, tick, confirm a risky fact, save the ticked facts.
      {
        const { page, errors } = await open(width);
        await page.getByLabel(/^Tên sản phẩm/).fill("Máy xay Fresho M2");
        await page.getByLabel(/^Giá bán/).fill("289000");
        await page
          .getByLabel("Văn bản gốc")
          .fill("Tên sản phẩm: Máy xay Fresho M2. Dung tích 380 ml. Bảo hành 6 tháng.");
        await page.getByRole("button", { name: "Tách thông tin" }).click();
        await page.getByText(/Tìm thấy 20 ý/).waitFor();
        // the draft was saved once, first
        assert.deepEqual(await page.evaluate(() => window.calls), ["create", "extract"]);
        const ticked = () =>
          page
            .locator(".products-intake-list input[type=checkbox][aria-label^='Dùng ý này']:checked")
            .count();
        const preTicked = await ticked();
        assert.ok(preTicked > 0 && preTicked < 20, `risky facts are not pre-ticked (${preTicked})`);
        const other = page.locator(".intake-row", {
          hasText: "Có vẻ là thông tin của sản phẩm khác",
        });
        assert.equal(await other.getByRole("checkbox", { name: /^Dùng ý này/ }).isChecked(), false);
        // tick the warranty: it needs the owner's confirmation before it can be saved
        const save = page.getByRole("button", { name: "Lưu các ý đã tick" });
        await page.getByLabel("Dùng ý này: Bảo hành 6 tháng", { exact: true }).check();
        assert.equal(await save.isDisabled(), true, "unconfirmed risky fact blocks saving");
        const row = page.locator(".intake-row", { hasText: "Bảo hành 6 tháng" }).first();
        await row.locator(".intake-confirm input").check();
        assert.equal(await save.isDisabled(), false);
        const offer = page.locator(".intake-row", { hasText: "Ưu đãi có thời hạn" }).last();
        const offerToggle = offer.getByRole("checkbox", { name: /^Dùng ý này/ });
        await offerToggle.check();
        await offer.getByText(/Ghi rõ ưu đãi đến ngày nào/).waitFor();
        assert.equal(await save.isDisabled(), true);
        await offerToggle.uncheck();
        // untick one plain fact and edit another: only what is ticked is sent, with the edited text
        await page.getByLabel("Dùng ý này: Bỏ vừa túi xách", { exact: true }).uncheck();
        const capacity = page.locator(".intake-row", { hasText: "Dung tích 380 ml" }).first();
        await capacity.getByLabel("Nội dung").fill("Dung tích 400 ml");
        await save.click();
        await capacity
          .getByRole("alert")
          .filter({ hasText: "Dung tích chưa được xác nhận." })
          .waitFor();
        await capacity.getByLabel("Nội dung").fill("Dung tích 410 ml");
        page.once("dialog", async (dialog) => {
          assert.match(dialog.message(), /Hãy xác nhận dung tích mới/);
          await dialog.accept();
        });
        await save.click();
        await page.getByText(/Đã thêm \d+ ý/).waitFor();
        await page.getByText(/Hãy kiểm tra thông tin bảo hành/).waitFor();
        const commits = await page.evaluate(() => window.commits);
        assert.equal(commits.length, 3);
        assert.equal(commits[0].id, "p1");
        assert.deepEqual(
          commits[2].facts,
          commits[1].facts.map((fact) =>
            fact.text === "Dung tích 410 ml" ? { ...fact, confirmed_risk: true } : fact,
          ),
        );
        const sent = commits[2].facts.map((f) => f.text);
        assert.equal(sent.length, preTicked + 1 - 1, "pre-ticked + warranty - 'Bỏ vừa túi xách'");
        assert.ok(sent.includes("Bảo hành 6 tháng") && sent.includes("Dung tích 410 ml"));
        assert.ok(!sent.includes("Bỏ vừa túi xách") && !sent.includes("Dung tích 380 ml"));
        await noOverflow(page, "after intake save");
        assert.deepEqual(errors, []);
        await page.close();
      }
      console.log(
        `PASS product-intake ${width}: VND preview, optional stock, date check, inline refusal, risk retry and warnings`,
      );
    }
  } finally {
    await browser.close();
    vite.stop();
    fs.rmSync(file, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
