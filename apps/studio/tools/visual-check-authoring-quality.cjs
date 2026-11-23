const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/authoring-quality");
const preview = path.join(__dirname, ".authoring-quality-preview.html");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:16px;max-width:100%;box-sizing:border-box"></main><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
await import('/src/styles.scss');await import('/src/studio-experience.scss');await import('/src/components/studio/guided-studio.scss');await import('/src/features/platform-admin/platform-admin.scss');
const {MerchantScriptReview}=await import('/src/components/studio/MerchantScriptReview.tsx');
const {AuthoringSettingsView}=await import('/src/features/platform-admin/views/AuthoringSettingsView.tsx');
const which=new URL(location.href).searchParams.get('case');
const first='Mình giới thiệu áo khoác denim đến cả nhà nhé.';
const second='Áo có giá một trăm tám mươi nghìn đồng.';
const third='Bên mình giao toàn quốc từ hai đến ba ngày.';
const repaired='Mẫu áo này có giá một trăm tám mươi nghìn đồng, cả nhà nhé.';
const prep=(part=second)=>({id:'set1',product_ids:['p1'],items:{p1:{state:'REVIEWABLE',current_version_id:'v1',current_version:{id:'v1',display_text:[first,part,third].join('\\n\\n'),spoken_text:[first,part,third].join('\\n\\n'),parts:[first,part,third].map((text,index)=>({segment_index:index,display_text:text}))}}},merchant_scope:{tenant_id:'t',business_session_id:'s1'}});
const noop=async()=>{};
const root=createRoot(document.getElementById('fixture'));
const progress={status:'idle',total:1,done:0,products:[],remaining_generations:which==='quota'?0:3,generation_limit:3,remaining_part_generations:10,part_generation_limit:10,target_duration_s:360};
function Review(){
 const [preparation,setPreparation]=React.useState(prep());
 return React.createElement(MerchantScriptReview,{tenantID:'t',sessionID:'s1',preparation,canAuthor:true,hasRuntime:true,canOperate:true,busy:false,onCreate:noop,onGenerate:async()=>false,onCancelGenerate:noop,onResume:async(cb)=>cb(progress),onRegeneratePart:async()=>{if(which==='part-fail')return null;const next=prep(repaired);next.items.p1.current_version_id='v2';next.items.p1.current_version.id='v2';setPreparation(next);return next;},onSaveDrafts:async(drafts)=>{window.savedDraftCount=(window.savedDraftCount||0)+drafts.length;if(drafts.length){const next=prep(repaired);next.items.p1.current_version.parts=[];setPreparation(next);}return true;},onSubmit:async()=>{window.checked=true;setPreparation(p=>({...p}));return preparation;},onApprove:noop,onBind:noop});
}
root.render(which==='admin'?React.createElement('div',{className:'platform-admin'},React.createElement(AuthoringSettingsView,{token:'',mock:true})):React.createElement(Review));
</script></body></html>`;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(preview, html);
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1440, 390])
      for (const which of ["repair", "part-fail", "quota", "admin"]) {
        const page = await browser.newPage({ viewport: { width, height: 1000 } });
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto(`${base}/tools/.authoring-quality-preview.html?case=${which}`);
        await page.locator("#fixture > *").first().waitFor();
        if (which === "admin") {
          await page.getByRole("heading", { name: "Cấu hình soạn kịch bản" }).waitFor();
          assert.equal(await page.getByRole("spinbutton").first().inputValue(), "6");
          assert.equal(await page.getByRole("button", { name: "Lưu cấu hình" }).isDisabled(), true);
        } else {
          await page.getByText(/AI còn soạn được .* lần cả kịch bản/).waitFor();
          if (which === "quota")
            assert.equal(
              await page
                .getByRole("button", { name: "AI soạn kịch bản", exact: true })
                .isDisabled(),
              true,
            );
          else {
            const buttons = page.getByRole("button", { name: /Tạo lại phần này/ });
            assert.equal(await buttons.count(), 3);
            await buttons.nth(1).click();
            if (which === "part-fail")
              await page
                .getByText(/Nội dung hiện tại được giữ/)
                .first()
                .waitFor();
            else
              await page
                .getByText(/chưa xác nhận kết quả/)
                .first()
                .waitFor();
            const values = await page
              .locator("textarea")
              .evaluateAll((nodes) => nodes.map((n) => n.value));
            assert.ok(values.includes("Mình giới thiệu áo khoác denim đến cả nhà nhé."));
            assert.ok(values.includes("Bên mình giao toàn quốc từ hai đến ba ngày."));
            assert.ok(
              values.includes(
                which === "part-fail"
                  ? "Áo có giá một trăm tám mươi nghìn đồng."
                  : "Mẫu áo này có giá một trăm tám mươi nghìn đồng, cả nhà nhé.",
              ),
            );
            if (which === "repair") {
              await page.getByRole("button", { name: "Kiểm tra và duyệt", exact: true }).click();
              await page.waitForFunction(() => window.checked === true);
              assert.equal(
                await page.getByRole("button", { name: "Lưu bản nháp", exact: true }).count(),
                0,
                "clean content shows no draft save button",
              );
              assert.equal(
                await page.evaluate(() => window.savedDraftCount || 0),
                0,
                "unchanged AI text must not become manual",
              );
              assert.equal(
                await page.getByRole("button", { name: /Tạo lại phần này/ }).count(),
                3,
                "check keeps all part repair buttons after parent update",
              );
            }
          }
        }
        assert.deepEqual(errors, []);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
          false,
          "horizontal overflow",
        );
        await page.screenshot({ path: path.join(output, `${which}-${width}.png`), fullPage: true });
        await page.close();
      }
    console.log(
      "PASS: one-part repair, failed repair preservation, server quota and admin preview at 1440/390",
    );
  } finally {
    await browser.close();
    fs.rmSync(preview, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
