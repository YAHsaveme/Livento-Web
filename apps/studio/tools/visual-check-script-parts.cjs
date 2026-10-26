const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/script-parts");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main>
<script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/components/studio/guided-studio.scss');
const {api}=await import('/src/api.ts');
const {SessionProductsSummary}=await import('/src/components/studio/SessionProductsSummary.tsx');
const {MerchantScriptReview}=await import('/src/components/studio/MerchantScriptReview.tsx');
const caseName=new URL(location.href).searchParams.get('case');
const mk=(id,name,price,claims)=>({id,name,price_vnd:price,status:'active',approved_claims:claims.length,claims:claims.map((t,i)=>({id:id+i,claim_type:'feature',claim_text:t,status:'approved'}))});
const products=[mk('p1','Quần kaki',199000,['Hơi chật với người đùi to.','Giảm giá 20% vào thứ 4 đầu tháng.']),mk('p2','Áo thun cotton',129000,['Chất cotton thoáng mát.']),mk('p3','Giày bata',259000,[])];
api.listProducts=async()=>products;
api.getProduct=async(_t,id)=>products.find((p)=>p.id===id);
let chosen=caseName==='empty'?[]:['p1','p2'];
api.getSessionProducts=async()=>({session_id:'s1',product_ids:chosen,locked:caseName==='locked'});
api.setSessionProducts=async(_t,_s,ids)=>{chosen=ids;return {session_id:'s1',product_ids:ids,locked:false};};
const prep=(texts)=>({id:'set1',product_ids:['p1','p2'],items:{p1:{state:texts?'DRAFT':'EMPTY',current_version:texts?{id:'v1',display_text:texts[0],spoken_text:texts[0]}:null},p2:{state:texts?'DRAFT':'EMPTY',current_version:texts?{id:'v2',display_text:texts[1],spoken_text:texts[1]}:null}},merchant_scope:{tenant_id:'t',business_session_id:'s1',fact_source:'catalog',product_facts_version:'sha256:abc'}});
const texts=['Chào cả nhà, mình là Người dẫn AI, hôm nay có hai món rất đáng xem.\\n\\nĐầu tiên là quần kaki, giá 199.000 đồng.\\n\\nQuần hơi chật với người đùi to, bạn nào đùi to nên lấy lớn một size.','Tiếp theo, mình sang áo thun cotton nhé.\\n\\nChất cotton thoáng mát, giá 129.000 đồng.\\n\\nCảm ơn cả nhà đã xem, hẹn gặp lại!'];
const noop=async()=>{};
const review=(preparation,runtimeActive)=>React.createElement(MerchantScriptReview,{tenantID:'t',sessionID:'s1',preparation,runtimeActive,canOperate:true,busy:false,onCreate:noop,onGenerate:async()=>true,onCancelGenerate:noop,onResume:async()=>{},onSaveDrafts:async()=>true,onSubmit:noop,onApprove:noop,onBind:noop});
const picker=React.createElement(SessionProductsSummary,{stream:{id:'s1',tenant_id:'t'},canEdit:true,preparing:false,busy:false,onManage:()=>{},onState:()=>{}});
const el=caseName==='review-waiting'?review(null,false):caseName==='review-start'?review(null,true):caseName==='review-parts'?review(prep(texts),true):picker;
createRoot(document.getElementById('fixture')).render(el);
</script></body></html>`;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const preview = path.join(__dirname, ".script-parts-preview.html");
  fs.writeFileSync(preview, html);
  try {
    for (const width of [1440, 390])
      for (const caseName of [
        "picker",
        "empty",
        "locked",
        "review-waiting",
        "review-start",
        "review-parts",
      ]) {
        const page = await browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 1000 },
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (m) => {
          if (m.type() === "error") console.error("console:", m.text());
        });
        await page.goto(`${base}/tools/.script-parts-preview.html?case=${caseName}`);
        await page.locator("#fixture > *").first().waitFor({ timeout: 60000 });
        await page.waitForTimeout(1200);
        const text = await page.locator("#fixture").innerText();
        if (caseName === "picker") {
          assert.match(text, /Quần kaki/);
          assert.match(text, /Lưu danh sách sản phẩm|Đã lưu/);
        }
        if (caseName === "locked") assert.match(text, /đã khóa/);
        if (caseName === "empty") assert.match(text, /Chưa chọn sản phẩm nào/);
        if (caseName === "review-waiting") {
          assert.doesNotMatch(text, /Chuẩn bị để rà soát/);
          assert.doesNotMatch(text, /AI soạn kịch bản\n/);
        }
        if (caseName === "review-start") assert.match(text, /AI soạn kịch bản/);
        if (caseName === "review-parts") {
          assert.match(text, /Mở đầu buổi live/);
          assert.match(text, /Lời kết buổi live/);
          assert.match(text, /Chuyển sang sản phẩm này/);
        }
        assert.equal(errors.length, 0, errors.join("\n"));
        await page.screenshot({
          path: path.join(output, `${caseName}-${width}.png`),
          fullPage: true,
        });
        await page.close();
      }
    console.log("script parts visual check ok");
  } finally {
    fs.rmSync(preview, { force: true });
    await browser.close();
  }
})();
