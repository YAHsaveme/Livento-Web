const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/product-form");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main>
<script type="module">
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/components/studio/guided-studio.scss');
const {api}=await import('/src/api.ts');
const {ProductGuidedEditor}=await import('/src/components/products/ProductGuidedEditor.tsx');
const NL=String.fromCharCode(10);
window.calls=[];
let claims=[]; let seq=0;
const productOf=(id)=>({id,tenant_id:'t',name:'Áo cotton',short_description:'',description:'',status:'active',price_vnd:100000,stock:5,approved_claims:claims.filter(c=>c.status==='approved').length,pending_claims:0,claims:claims.map(c=>({...c})),created_at:'',updated_at:''});
api.createProduct=async(_t,input)=>{window.calls.push('create:'+input.name+':'+input.price_vnd+':'+input.brand);return productOf('p1');};
api.updateProduct=async(_t,id,input)=>{window.calls.push('update');return productOf(id);};
api.getProduct=async(_t,id)=>productOf(id);
api.createProductClaim=async(_t,id,input)=>{const c={id:'c'+(++seq),product_id:id,claim_type:input.claim_type,claim_text:input.claim_text,status:'draft'};claims.push(c);window.calls.push('claim:'+input.claim_type+':'+input.claim_text);return {...c};};
api.updateProductClaim=async(_t,id,cid,body)=>{const c=claims.find(x=>x.id===cid);Object.assign(c,{status:body.status||c.status});window.calls.push('claim-'+c.status+':'+c.claim_text);return {...c};};
const caseName=new URL(location.href).searchParams.get('case');
if(caseName==='edit'){claims=[{id:'c0',product_id:'p1',claim_type:'feature',claim_text:'Áo cotton cổ tròn',status:'approved'},{id:'c00',product_id:'p1',claim_type:'warranty',claim_text:'Đổi trả 15 ngày',status:'draft'}];}
function Host(){
  const [busy,setBusy]=useState('');
  const run=async(key,action,success)=>{setBusy(key);try{await action();window.notice=success;}catch(e){window.notice='ERR '+e.message;}finally{setBusy('');}};
  return React.createElement(ProductGuidedEditor,{tenantID:'t',product:caseName==='edit'?productOf('p1'):null,canManage:true,busy,messageNode:null,run,onSaved:async()=>{},onClose:()=>{}});
}
createRoot(document.getElementById('fixture')).render(React.createElement(Host));
</script></body></html>`;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const preview = path.join(__dirname, ".product-form-preview.html");
  fs.writeFileSync(preview, html);
  try {
    for (const width of [1440, 390]) {
      // new product: guided fields, validation, then one save creates + approves every line
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 1000 },
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${base}/tools/.product-form-preview.html?case=new`);
      await page.locator("#fixture > *").first().waitFor({ timeout: 60000 });
      const text = await page.locator("#fixture").innerText();
      for (const label of [
        "Đặc điểm nổi bật",
        "Bảo hành và đổi trả",
        "Lưu ý khi mua (nói thật)",
        "Khách hay hỏi",
        "Thông tin khác",
      ])
        assert.match(text, new RegExp(label.replace(/[()]/g, "\\$&")));
      await page.getByRole("button", { name: "Lưu sản phẩm và thông tin" }).click();
      assert.match(await page.locator('[role="alert"]').first().innerText(), /Tên sản phẩm/);
      await page.getByLabel("Tên sản phẩm (bắt buộc)").fill("Áo cotton");
      await page.getByLabel("Giá bán (đồng, bắt buộc)").fill("100000");
      await page.getByLabel("Thương hiệu").fill("Livento");
      await page.getByRole("button", { name: "Lưu sản phẩm và thông tin" }).click();
      assert.match(
        await page.locator('[role="alert"]').first().innerText(),
        /ít nhất một thông tin/,
      );
      const NL = "\n";
      await page
        .getByRole("textbox", { name: /^Đặc điểm nổi bật/ })
        .fill("Áo cotton cổ tròn" + NL + "Có size M, L, XL");
      await page
        .getByRole("textbox", { name: /^Bảo hành và đổi trả/ })
        .fill("Miễn phí đổi trả trong 15 ngày");
      await page.getByRole("textbox", { name: /^Thông tin khác/ }).fill("Tặng kèm túi vải");
      await page.getByRole("button", { name: "Lưu sản phẩm và thông tin" }).click();
      assert.match(await page.locator('[role="alert"]').first().innerText(), /xác nhận/);
      await page.screenshot({ path: path.join(output, `new-${width}.png`), fullPage: true });
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Lưu sản phẩm và thông tin" }).click();
      await page.waitForFunction(() => window.notice);
      assert.equal(
        await page.evaluate(() => window.notice),
        "Đã lưu sản phẩm và thông tin cho người dẫn AI.",
      );
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls[0], "create:Áo cotton:100000:Livento");
      for (const expected of [
        "claim:feature:Áo cotton cổ tròn",
        "claim-approved:Áo cotton cổ tròn",
        "claim:feature:Tặng kèm túi vải",
        "claim:warranty:Miễn phí đổi trả trong 15 ngày",
        "claim-approved:Miễn phí đổi trả trong 15 ngày",
      ])
        assert.ok(calls.includes(expected), expected + " missing in " + calls.join(" | "));
      assert.equal(errors.length, 0, errors.join(NL));
      await page.close();

      // editing: stored lines come back in their groups; saving approves the pending one only
      const edit = await browser.newPage({ viewport: { width, height: 900 } });
      await edit.goto(`${base}/tools/.product-form-preview.html?case=edit`);
      await edit.locator("#fixture > *").first().waitFor({ timeout: 60000 });
      assert.equal(
        await edit.getByRole("textbox", { name: /^Đặc điểm nổi bật/ }).inputValue(),
        "Áo cotton cổ tròn",
      );
      assert.equal(
        await edit.getByRole("textbox", { name: /^Bảo hành và đổi trả/ }).inputValue(),
        "Đổi trả 15 ngày",
      );
      await edit.getByRole("checkbox").check();
      await edit.getByRole("button", { name: "Lưu sản phẩm và thông tin" }).click();
      await edit.waitForFunction(() => window.notice);
      const editCalls = await edit.evaluate(() => window.calls);
      assert.deepEqual(
        editCalls.filter((call) => call.startsWith("claim")),
        ["claim-approved:Đổi trả 15 ngày"],
      );
      await edit.screenshot({ path: path.join(output, `edit-${width}.png`), fullPage: true });
      await edit.close();
    }
    console.log("product form visual check ok");
  } finally {
    fs.rmSync(preview, { force: true });
    await browser.close();
  }
})();
