// Browser regression of the real App (local fixtures, no provider calls) for:
//   A1 Studio editor layout: right column stays in its frame, scrolls, no assistant brand mark;
//   A2 prominent "Dán mô tả để tự tách thông tin" card on the product form;
//   A3 failed session: clear message + "Tạo phiên mới" (TikTok duplicates, Facebook restarts creation).
// Screenshots go to output/playwright/studio-layout (set LAYOUT_SHOT_PREFIX=before to label the run).
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46233;
const origin = `http://127.0.0.1:${port}`;
const prefix = process.env.LAYOUT_SHOT_PREFIX || "after";
const dir = path.resolve(studio, "../../output/playwright/studio-layout");
const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const params = new URL(location.href).searchParams;
const platform = params.get('platform') || 'tiktok';
const tenant = data.workspaces[0].id;
const base = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform, external_session_id:platform==='facebook'?'facebook-live':'', status:'preparing', metadata:{ai_host_ids:[data.aiHosts[0].id]}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const reason = params.get('reason')==='credit' ? 'runtime start failed: LEMONSLICE_CREDIT_EXHAUSTED' : 'execution_failed:runtime_error';
const failed = {...base, status:'failed', failure_reason:reason, actual_start_at:undefined};
window.fixtureCalls=[]; window.failNow=params.has('failed');
const names=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao','Túi đeo chéo da mềm dáng hộp nhỏ','Kem chống nắng dưỡng ẩm SPF50 PA++++ dịu nhẹ','Bình giữ nhiệt inox 500ml nắp bật','Tai nghe không dây chống ồn chủ động','Đồng hồ thông minh theo dõi sức khỏe','Ốp lưng điện thoại trong suốt chống sốc'];
const products=names.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:[],listSessionAssets:[],mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeSession:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listStreams=async()=>[window.failNow?failed:base];
api.getStream=async()=>window.failNow?failed:base;
api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>({session_id:'s-1',status:'preparing',blockers:[],evidence_source:'server_verified'});
api.duplicateStream=async(_t,id)=>{window.fixtureCalls.push('duplicate:'+id);await new Promise(r=>setTimeout(r,300));if(params.has('dupfail'))throw new Error('Không tạo được bản sao');return {...base,id:'s-2',title:'Bản chỉnh sửa',status:'draft',cast:[]}};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const formHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main><script type="module">
import React, {useState} from 'react'; import {createRoot} from 'react-dom/client';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss'); await import('/src/components/studio/guided-studio.scss');
const {ProductGuidedEditor}=await import('/src/components/products/ProductGuidedEditor.tsx');
const saved=new URL(location.href).searchParams.has('saved');
const product=saved?{id:'p1',tenant_id:'t',name:'Áo cotton',short_description:'',description:'',status:'active',price_vnd:100000,stock:5,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:''}:null;
function Host(){return React.createElement(ProductGuidedEditor,{tenantID:'t',product,canManage:true,busy:'',messageNode:null,run:async()=>{},onSaved:async()=>{},onClose:()=>{}});}
createRoot(document.getElementById('fixture')).render(React.createElement(Host));
</script></body></html>`;
const files = {
  "/__app.html": path.join(studio, "tools/.layout-app-preview.html"),
  "/__form.html": path.join(studio, "tools/.layout-form-preview.html"),
};
fs.writeFileSync(files["/__app.html"], appHtml);
fs.writeFileSync(files["/__form.html"], formHtml);
let output = "";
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
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, VITE_PRODUCT_INTAKE_ENABLED: "true" },
  },
);
server.stdout.on("data", (c) => (output += c));
server.stderr.on("data", (c) => (output += c));

async function open(browser, route, width, height, sessionID) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("**/*", async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== origin) return r.abort();
    if (files[url.pathname] && url.pathname.startsWith("/__app"))
      return r.fulfill({
        response: await r.fetch({ url: origin + "/tools/" + path.basename(files[url.pathname]) }),
      });
    if (files[url.pathname])
      return r.fulfill({
        response: await r.fetch({ url: origin + "/tools/" + path.basename(files[url.pathname]) }),
      });
    if (url.pathname === "/studio")
      return r.fulfill({
        response: await r.fetch({ url: origin + "/tools/" + path.basename(files["/__app.html"]) }),
      });
    if (url.pathname.startsWith("/api/"))
      return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return r.continue();
  });
  if (sessionID)
    await context.addInitScript(
      (id) => sessionStorage.setItem("livento.studio.open-session", id),
      sessionID,
    );
  await page.goto(origin + route);
  return { context, page, errors };
}
// Click the recovery button (double click on purpose) and check the platform-specific outcome.
async function recover(page, platform, button) {
  assert.equal(await button.isEnabled(), true);
  await button.dblclick();
  if (platform === "tiktok") {
    // The real API returns status "draft" for a duplicate; one click, one request.
    await page.waitForFunction(() => window.fixtureCalls.includes("duplicate:s-1"));
    await page.waitForTimeout(600);
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), ["duplicate:s-1"]);
    await page.getByText("Bước 2 / 5", { exact: true }).waitFor({ timeout: 10000 });
  } else {
    // Facebook refuses /duplicate: no request, creation flow with cast, avatar and voice kept.
    await page.getByText("Bước 1 / 5", { exact: true }).waitFor({ timeout: 10000 });
    assert.deepEqual(await page.evaluate(() => window.fixtureCalls), []);
    await page.getByText(/Diện mạo Trúc Ly Thử · Giọng vo-1/).waitFor({ timeout: 10000 });
  }
}
const shot = (page, name) =>
  page.screenshot({ path: path.join(dir, `${prefix}-${name}.png`), fullPage: true });

(async () => {
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      if (server.exitCode !== null) throw new Error(output);
      try {
        ready = (await fetch(origin)).ok;
      } catch {}
      if (!ready) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, output);
    fs.mkdirSync(dir, { recursive: true });
    browser = await chromium.launch({ headless: true });

    // A1: editor layout at desktop, tablet, phone.
    for (const width of [1440, 1024, 768, 390]) {
      const { context, page, errors } = await open(browser, "/studio", width, 900, "s-1");
      await page.getByText("Khung phát", { exact: true }).waitFor({ timeout: 30000 });
      await page.locator(".session-products-list li").first().waitFor();
      const m = await page.evaluate(() => {
        const q = (s) => document.querySelector(s);
        const work = q(".studio-editor-workspace").getBoundingClientRect();
        const ins = q(".studio-editor-inspector");
        const r = ins.getBoundingClientRect();
        return {
          docOverflow:
            document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          insideFrame: r.right <= work.right + 1 && r.left >= work.left - 1,
          insWidth: Math.round(r.width),
          insHorizontal: ins.scrollWidth > ins.clientWidth + 1,
          insScrolls: ins.scrollHeight > ins.clientHeight + 1,
          insOverflowY: getComputedStyle(ins).overflowY,
          brandMark: document.querySelectorAll(".assistant-brand-mark").length,
          launcher: document.querySelectorAll(".assistant-launcher").length,
          previewWidth: Math.round(q(".studio-editor-preview").getBoundingClientRect().width),
        };
      });
      console.log(
        width,
        JSON.stringify(m),
        JSON.stringify(
          await page.evaluate(() =>
            [
              ".studio-editor-workspace",
              ".studio-editor-inspector",
              ".studio-media-browser",
              ".studio-editor-preview-column",
              ".app-main",
            ].map((s) => {
              const r = document.querySelector(s).getBoundingClientRect();
              return [s, Math.round(r.left), Math.round(r.right)];
            }),
          ),
        ),
      );
      assert.equal(m.docOverflow, false, `${width}: document overflows`);
      assert.equal(m.insideFrame, true, `${width}: right column leaves the frame`);
      assert.equal(m.insHorizontal, false, `${width}: right column overflows horizontally`);
      assert.equal(m.brandMark, 0, "assistant logo mark must be gone");
      if (width >= 1024) {
        assert.ok(
          m.insWidth >= (width >= 1440 ? 300 : 240),
          `${width}: right column too narrow (${m.insWidth}px)`,
        );
        assert.equal(m.insOverflowY, "auto");
        assert.equal(m.insScrolls, true, `${width}: long right column must scroll by itself`);
      }
      assert.ok(m.previewWidth <= 300, `${width}: preview frame too wide (${m.previewWidth}px)`);
      assert.deepEqual(errors, []);
      await shot(page, `editor-${width}`);
      await context.close();
    }

    // A3: session fails while the person is in Studio.
    for (const platform of ["tiktok", "facebook"]) {
      for (const width of [1440, 390]) {
        const { context, page, errors } = await open(
          browser,
          `/studio?platform=${platform}`,
          width,
          900,
          "s-1",
        );
        await page.getByText("Khung phát", { exact: true }).waitFor({ timeout: 30000 });
        await page.evaluate(() => (window.failNow = true));
        await page.getByRole("button", { name: "Đồng bộ dữ liệu Studio" }).click();
        const alert = page.getByRole("alert").filter({ hasText: "chưa chuẩn bị được" });
        await alert.waitFor({ timeout: 10000 });
        const button = alert.getByRole("button", { name: "Tạo phiên mới" });
        assert.equal(await button.isEnabled(), true);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
          ),
          true,
        );
        assert.doesNotMatch(await alert.innerText(), /credit/i);
        await shot(page, `failed-${platform}-${width}`);
        if (width === 1440) {
          await recover(page, platform, button);
        }
        assert.deepEqual(errors, []);
        await context.close();
      }
    }

    // A3 after a reload (the launcher is the entry point), with the provider-limit reason, and
    // through the launcher's "Tạo phiên tương tự" button.
    for (const platform of ["tiktok", "facebook"]) {
      const { context, page, errors } = await open(
        browser,
        `/studio?platform=${platform}&failed=1&reason=credit`,
        1440,
        900,
      );
      const card = page.locator(".studio-project-card").first();
      await card.waitFor({ timeout: 30000 });
      assert.doesNotMatch(await card.innerText(), /credit/i);
      assert.match(await card.innerText(), /hết hạn mức/);
      await shot(page, `reload-failed-${platform}`);
      await recover(page, platform, card.getByRole("button", { name: "Tạo phiên tương tự" }));
      assert.deepEqual(errors, []);
      await context.close();
    }

    // Studio open on the failed session: the panel's own message must not mention "credit" either.
    {
      const { context, page } = await open(
        browser,
        "/studio?platform=tiktok&reason=credit",
        1440,
        900,
        "s-1",
      );
      await page.getByText("Khung phát", { exact: true }).waitFor({ timeout: 30000 });
      await page.evaluate(() => (window.failNow = true));
      await page.getByRole("button", { name: "Đồng bộ dữ liệu Studio" }).click();
      const alert = page.getByRole("alert").filter({ hasText: "chưa chuẩn bị được" });
      await alert.waitFor({ timeout: 10000 });
      assert.match(await alert.innerText(), /hết hạn mức/);
      assert.doesNotMatch(await alert.innerText(), /credit/i);
      await context.close();
    }

    // Duplicate failure: a visible error and the button stays usable.
    {
      const { context, page } = await open(
        browser,
        "/studio?platform=tiktok&dupfail=1",
        1440,
        900,
        "s-1",
      );
      await page.getByText("Khung phát", { exact: true }).waitFor({ timeout: 30000 });
      await page.evaluate(() => (window.failNow = true));
      await page.getByRole("button", { name: "Đồng bộ dữ liệu Studio" }).click();
      const alert = page.getByRole("alert").filter({ hasText: "chưa chuẩn bị được" });
      await alert.waitFor({ timeout: 10000 });
      await alert.getByRole("button", { name: "Tạo phiên mới" }).click();
      await alert.getByText("Chưa tạo được phiên mới").waitFor({ timeout: 10000 });
      assert.equal(await alert.getByRole("button", { name: "Tạo phiên mới" }).isEnabled(), true);
      await context.close();
    }

    // A2: product form.
    for (const saved of [false, true]) {
      for (const width of [1440, 390]) {
        const { context, page, errors } = await open(
          browser,
          "/__form.html" + (saved ? "?saved=1" : ""),
          width,
          900,
        );
        const card = page.locator(".products-intake-feature");
        await card.waitFor({ timeout: 30000 });
        assert.match(await card.innerText(), /Dán mô tả để tự tách thông tin/);
        assert.equal(await card.isVisible(), true);
        if (saved) assert.equal(await page.getByLabel("Văn bản gốc").isVisible(), true);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
          ),
          true,
        );
        assert.deepEqual(errors, []);
        await shot(page, `product-form-${saved ? "saved" : "new"}-${width}`);
        await context.close();
      }
    }
    console.log(
      "PASS: Studio layout, failed-session recovery and prominent product intake card verified in Chromium.",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
    for (const f of Object.values(files)) fs.rmSync(f, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
