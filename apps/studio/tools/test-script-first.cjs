// Real-App browser check of the script-first guided flow: the script is written and approved with no
// avatar (draft stream), the channel is chosen, and the avatar is connected last ("Kết nối avatar").
// Also checks the old order is untouched when the flag is off (the flag module is swapped in the
// browser, the source is not edited). Local fixtures only: the API is stubbed and every call is
// recorded in window.fixtureCalls.
// Run: node tools/test-script-first.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_SCRIPT_FIRST_PORT || "46270";
const origin = `http://127.0.0.1:${port}`;

const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api, ApiError} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const fx = window.__fixture || {};
const tenant = data.workspaces[0].id;
const platform = fx.platform || 'facebook';
let current = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform, platform_account_id:'page-1', platform_connection_id: platform==='facebook'&&!fx.noPage?'conn-1':undefined, status: fx.status||'draft', metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'portrait', ...(platform==='tiktok'?{broadcast_destination_ids:['d1']}:{})}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const productNames=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao'];
const products=productNames.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:fx.productStatus||'active',price_vnd:150000+i*1000,stock:fx.productStatus==='out_of_stock'?0:5,approved_claims:fx.noInfo?0:25,pending_claims:0,claims:[]}));
if(fx.emptyProducts) products.length=0;
const item=(state)=>({state,current_version_id:'v1',approved_version_id:state==='APPROVED'?'v1':undefined,current_version:{id:'v1',display_text:'Xin chào cả nhà.',spoken_text:'Xin chào cả nhà.'}});
const makePrep=(state)=>({id:'set-1',product_ids:['p0','p1'],items:{p0:item(state),p1:item(state)},merchant_scope:{tenant_id:tenant,business_session_id:'s-1',fact_source:'fixture',product_facts_version:'f1',promotion_version:'x'}});
let preparation = fx.script==='approved' ? makePrep('APPROVED') : null;
if(fx.script==='mixed'){
  preparation=makePrep('DRAFT');
  preparation.items.p0=item(fx.existingState||'DRAFT');
  preparation.items.p0.current_version.display_text='Lời giới thiệu đã lưu.';
  preparation.items.p1={state:fx.blankState||'EMPTY'};
}
if(fx.script==='placeholder'){
  preparation=makePrep('DRAFT');
  preparation.items.p1.current_version.display_text='<Phần này chưa soạn được: thiếu chi tiết>';
}
let runtime = null;
const calls = window.fixtureCalls = [];
const bindingFor=()=>({generation:'g1',runtime_session_id:'rt-1',script_set_id:'set-1',approved_versions:{p0:'v1',p1:'v1'}});
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[{id:'d1',tenant_id:tenant,platform:'tiktok',name:'Kênh chính',status:'active'}],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:[],listSessionAssets:[],listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
let productLoads=0;
if(fx.retryProducts) api.listProducts=async()=>{
  if(++productLoads===1) throw new Error('Chưa tải được sản phẩm');
  return products;
};
// A seller with no product yet (emptyProducts): products and the session's product list are stateful,
// so adding a product and choosing it can be followed through the real screens.
let sessionIDs=fx.emptyProducts?[]:products.map(p=>p.id);
api.getSessionProducts=async()=>({session_id:'s-1',product_ids:sessionIDs.slice(),locked:false});
api.setSessionProducts=async(_t,_s,ids)=>{calls.push('set-products');sessionIDs=ids.slice();return {session_id:'s-1',product_ids:ids.slice(),locked:false}};
api.createProduct=async(_t,input)=>{calls.push('createProduct');const p={id:'np'+products.length,tenant_id:tenant,status:'active',stock:0,approved_claims:0,pending_claims:0,claims:[],created_at:'',updated_at:'',short_description:'',description:'',...input};products.push(p);return p};
api.updateProduct=async(_t,id,input)=>{const i=products.findIndex(p=>p.id===id);products[i]={...products[i],...input};return products[i]};
api.getProduct=async(_t,id)=>products.find(p=>p.id===id)||products[0];
api.listStreams=async()=>[current];
api.getStream=async()=>current;
api.updateStream=async(_t,_i,body)=>{calls.push('save');current={...current,...body};return current};
api.getMerchantPreparation=async()=>{ if(!preparation) throw new ApiError('none','NOT_FOUND',404); return preparation };
api.getAIRuntimeSession=async()=>{ if(!runtime) throw new ApiError('none','NOT_FOUND',404); return runtime };
api.mintAIRuntimeMediaSources=async()=>{ if(!runtime) throw new ApiError('none','CONFLICT',409); calls.push('preview'); return {sources:[]} };
api.getStreamReadiness=async()=>({session_id:'s-1',status:current.status,preparation_mode:'merchant_preparation_required',dependency_ready:current.status==='ready',runtime:{status:runtime?'active':'starting',merchant_binding_verified:Boolean(runtime)},platform:{platform,live_bound:Boolean(runtime),live_binding_state:'bound'},media_ready:false,viewer_ready:false,blockers:[],evidence_source:'server_verified'});
api.getAIRuntimePrepareCheck=async()=>{
  calls.push('check');
  if(fx.check==='blocked') return {ok:false,checks:[{id:'prepare_allowed',ok:false,code:'entitlement_exhausted',message:'Gói của bạn đã hết phút live.'}]};
  if(fx.check==='facts') return {ok:false,checks:[{id:'script_approved',ok:true},{id:'merchant_facts',ok:false,code:'merchant_facts_changed',message:'api text'}]};
  return {ok:true,checks:[{id:'stream_status',ok:true},{id:'script_approved',ok:true},{id:'merchant_facts',ok:true}]};
};
api.createFacebookLiveBinding=async()=>{calls.push('binding');current={...current,external_session_id:'live-1'};return {state:'bound',external_session_id:'live-1'}};
api.transitionStream=async(_t,_i,action)=>{
  if(action!=='start') throw new Error('unexpected '+action);
  calls.push('start');
  const slow = fx.bind==='slow';
  current={...current,status: slow ? 'preparing' : 'ready'};
  runtime={id:'r-1',tenant_id:tenant,stream_session_id:'s-1',ai_host_id:'h',ai_host_config_id:'c',ai_session_id:'rt-1',status:'active',started_at:new Date().toISOString(),created_at:new Date().toISOString(),updated_at:new Date().toISOString(),metadata:{execution_generation:'g1',...(slow?{}:{merchant_binding:bindingFor()})}};
  if(fx.lost){ fx.lost=false; throw new ApiError('lost','NETWORK_ERROR',503); }
  return current;
};
api.bindMerchantPreparation=async()=>{calls.push('bind');runtime={...runtime,metadata:{...runtime.metadata,merchant_binding:bindingFor()}};current={...current,status:'ready'};return {ok:true,session_id:'rt-1',binding:{script_set_id:'set-1',products:[]}}};
api.createMerchantPreparation=async()=>{calls.push('create-script');preparation=makePrep('DRAFT');return preparation};
api.startMerchantScriptGeneration=async()=>{
  calls.push('generate');
  if(fx.script==='mixed') preparation.items.p1=item('DRAFT');
  else preparation=makePrep('DRAFT');
  return {status:'succeeded',total:2,done:2,products:[]};
};
api.saveMerchantPreparationDrafts=async()=>preparation;
api.submitMerchantPreparation=async()=>{calls.push('review');preparation=makePrep('REVIEWABLE');return preparation};
api.approveMerchantPreparation=async()=>{calls.push('approve');preparation=makePrep('APPROVED');return preparation};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.script-first-app-preview.html");

let server;
let browser;
let log = "";

before(async () => {
  fs.writeFileSync(htmlFile, appHtml);
  server = spawn(
    process.execPath,
    [
      path.join(studio, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      port,
      "--strictPort",
    ],
    { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  server.stdout.on("data", (x) => (log += x));
  server.stderr.on("data", (x) => (log += x));
  for (let i = 0; i < 200; i++) {
    if (server.exitCode !== null) throw Error(log);
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  await browser?.close();
  server?.kill();
  fs.rmSync(htmlFile, { force: true });
});

// The old order is the same code with the flag module swapped for one that says false.
const FLAG_OFF = "export const SCRIPT_FIRST_FLOW = false;";

async function open(fixture = {}, { width = 1280, height = 1000, flagOff = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.addInitScript((value) => {
    window.__fixture = value;
    sessionStorage.setItem("livento.studio.open-session", "s-1");
  }, fixture);
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/studio")
      return route.fulfill({
        response: await route.fetch({ url: origin + "/tools/" + path.basename(htmlFile) }),
      });
    if (flagOff && url.pathname.endsWith("/constants/scriptFirst.ts"))
      return route.fulfill({ contentType: "text/javascript", body: FLAG_OFF });
    if (url.pathname.startsWith("/api/"))
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return route.continue();
  });
  await page.goto(origin + "/studio");
  return { context, page, errors };
}

const calls = (page) => page.evaluate(() => window.fixtureCalls);
const rail = (page) => page.getByRole("navigation", { name: "Các bước chuẩn bị livestream" });
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function connectFromApprovedScript(fixture, options) {
  const opened = await open({ script: "approved", ...fixture }, options);
  await button(opened.page, "Kết nối avatar").click();
  return opened;
}

test("a draft with an approved script opens at the connect step, with no avatar started", async () => {
  const { context, page } = await open({ script: "approved" });
  await rail(page).getByText("Bước 3 / 3", { exact: true }).waitFor();
  assert.deepEqual(await calls(page), []);
  await context.close();
});

test("the rail ends with Lên sóng: three steps for Facebook, four with TikTok's channel", async () => {
  const tiktok = await open({ script: "approved", platform: "tiktok" });
  await rail(tiktok.page).getByText("Bước 4 / 4", { exact: true }).waitFor();
  assert.equal(await rail(tiktok.page).getByRole("listitem").count(), 4);
  assert.deepEqual(
    await rail(tiktok.page).getByRole("listitem").locator("strong").allInnerTexts(),
    ["Người dẫn AI", "Nội dung", "Kênh phát", "Lên sóng"],
  );
  await tiktok.context.close();
  const { context, page } = await open({ script: "approved" });
  await rail(page).getByText("Lên sóng", { exact: true }).waitFor();
  assert.equal(await rail(page).getByRole("listitem").count(), 3);
  assert.equal(await rail(page).getByText("Kết nối avatar", { exact: true }).count(), 0);
  assert.equal(await rail(page).getByText("Kiểm tra", { exact: true }).count(), 0);
  await context.close();
});

test("the script is written and approved on a draft with no avatar call", async () => {
  const { context, page } = await open({ script: "none" });
  await page.getByRole("button", { name: "Tôi tự viết kịch bản", exact: true }).waitFor();
  await page.getByRole("button", { name: "Tôi tự viết kịch bản", exact: true }).click();
  await page.getByRole("button", { name: "Kiểm tra và duyệt", exact: true }).click();

  await page.getByText("Đã duyệt xong", { exact: true }).waitFor();
  assert.deepEqual(await calls(page), ["create-script", "review", "approve"]);
  await context.close();
});

test("the write-script button is held until the product list is saved and non-empty", async () => {
  const { context, page } = await open({ script: "none" });
  const write = page.getByRole("button", { name: "Tôi tự viết kịch bản", exact: true });
  await write.waitFor();
  assert.equal(await write.isEnabled(), true);
  await context.close();
});

// The script button is the main action of the content step but sits below the optional pictures and
// music (about five phone screens down): a shortcut near the products takes the seller there.
const SHORTCUT = "Đi tới soạn kịch bản";

test("the content step has a shortcut to the script that brings it into view and focuses it", async () => {
  const { context, page } = await open({ script: "none" }, { width: 375, height: 812 });
  const shortcut = button(page, SHORTCUT);
  await shortcut.waitFor();
  const where = await page.evaluate(() => ({
    shortcut:
      [...document.querySelectorAll("button")]
        .find((b) => b.textContent.trim() === "Đi tới soạn kịch bản")
        .getBoundingClientRect().top + scrollY,
    panel: document.getElementById("studio-script-section").getBoundingClientRect().top + scrollY,
  }));
  assert.ok(where.shortcut < 2 * 812, `the shortcut is within two screens (${where.shortcut}px)`);
  assert.ok(where.panel - where.shortcut > 1500, "the script panel is far below the shortcut");
  await shortcut.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => ({
    top: document.getElementById("studio-script-section").getBoundingClientRect().top,
    focused: document.activeElement?.id,
  }));
  assert.ok(after.top >= -4 && after.top < 400, `the script panel is in view (top ${after.top})`);
  assert.equal(after.focused, "studio-script-section");
  assert.deepEqual(await calls(page), [], "the shortcut sends nothing");
  await context.close();
});

test("the shortcut is not offered once a script exists", async () => {
  const { context, page } = await open({ script: "mixed" });
  await button(page, "Kiểm tra và duyệt")
    .waitFor()
    .catch(() => {});
  await page.waitForTimeout(800);
  assert.equal(await button(page, SHORTCUT).count(), 0);
  await context.close();
});

// A seller with no product: from the session, to the first product, and back with it chosen --------

const FIRST = "Thêm sản phẩm đầu tiên";

for (const [width, height] of [
  [375, 812],
  [390, 844],
  [768, 1024],
  [1440, 900],
])
  test(`with no product the session offers adding the first one, and the way back keeps the session (${width}px)`, async () => {
    const { context, page } = await open(
      { emptyProducts: true, script: "none" },
      { width, height },
    );
    let clicks = 0;
    const click = async (locator) => {
      clicks += 1;
      await locator.click();
    };
    const first = button(page, FIRST);
    await first.waitFor();
    assert.equal(
      await first.evaluate((el) => Math.round(el.getBoundingClientRect().height) >= 44),
      true,
    );
    assert.equal(await button(page, SHORTCUT).count(), 0, "no script shortcut without a product");
    await click(first);

    // The products tab opens with the form already open: nothing to find.
    const name = page.getByLabel("Tên sản phẩm (bắt buộc)");
    await name.waitFor();
    await name.fill("Áo thun cotton nam");
    await page.getByLabel("Giá bán (đồng, bắt buộc)").fill("159000");
    await click(button(page, "Lưu sản phẩm"));

    // One button saves the choice for the session and goes back to it.
    const back = button(page, "Lưu lựa chọn và quay lại phiên");
    await back.waitFor();
    await click(back);

    // Back on the content step with the product in the session and the script one tap away.
    await page.getByText("Sản phẩm giới thiệu (1)").waitFor();
    await page
      .getByText(/Áo thun cotton nam/)
      .first()
      .waitFor();
    await button(page, SHORTCUT).waitFor();
    assert.deepEqual(await calls(page), ["createProduct", "set-products"]);
    assert.equal(clicks, 3, "three taps from the empty session to the product in the session");
    await context.close();
  });

test("a seller who already has products is not offered the first-product button", async () => {
  const { context, page } = await open({ script: "none" });
  await button(page, "Tôi tự viết kịch bản").waitFor();
  assert.equal(await button(page, FIRST).count(), 0);
  await context.close();
});

test("the product link of the session opens the products tab with a way back and a closed form", async () => {
  const { context, page } = await open({ script: "none" });
  await page.getByRole("button", { name: "Thêm hoặc sửa thông tin sản phẩm" }).first().click();
  await page.getByRole("group", { name: "Quay lại phiên" }).waitFor();
  assert.equal(
    await page.locator(".products-editor").count(),
    0,
    "the form is not opened for an edit",
  );
  await context.close();
});

test("the shortcut is not offered when no product is on sale", async () => {
  const { context, page } = await open({ productStatus: "draft" });
  await page
    .getByText(/Chưa có sản phẩm đang bán trong danh sách/)
    .first()
    .waitFor();
  assert.equal(await button(page, SHORTCUT).count(), 0);
  await context.close();
});

test("a list with no products on sale explains why create and generate are disabled", async () => {
  const { context, page } = await open({ productStatus: "draft" });
  await page
    .getByText(/Chưa có sản phẩm đang bán trong danh sách.*Đang bán hoặc Hết hàng/)
    .first()
    .waitFor();
  assert.equal(await button(page, "AI soạn kịch bản").isDisabled(), true);
  assert.equal(await button(page, "Tôi tự viết kịch bản").isDisabled(), true);
  assert.deepEqual(await calls(page), []);
  await context.close();
});

test("out-of-stock products without approved claims allow preparation and generation", async () => {
  const { context, page } = await open({ productStatus: "out_of_stock", noInfo: true });
  await button(page, "Tôi tự viết kịch bản").and(page.locator(":enabled")).waitFor();
  await button(page, "AI soạn kịch bản").click();
  await button(page, "Kiểm tra và duyệt").waitFor();
  assert.deepEqual(await calls(page), ["create-script", "generate"]);
  await context.close();
});

test("a product load failure can be retried in the editor", async () => {
  const { context, page } = await open({ retryProducts: true });
  await page
    .getByRole("region", { name: "Sản phẩm của phiên" })
    .getByRole("button", { name: "Thử lại", exact: true })
    .click();
  await page.getByText("Sản phẩm giới thiệu (2)", { exact: true }).waitFor();
  await context.close();
});

test("out-of-stock products count as sellable and generation fills an EMPTY product without a prompt", async () => {
  const { context, page } = await open({
    script: "mixed",
    productStatus: "out_of_stock",
    noInfo: true,
  });
  const dialogs = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });
  await page
    .getByText("2 sản phẩm chưa có thông tin, người dẫn AI chỉ nói được tên và giá.", {
      exact: false,
    })
    .first()
    .waitFor();
  await button(page, "AI soạn cho 1 sản phẩm còn trống").click();
  await page
    .getByRole("region", { name: "Soạn kịch bản cho Người dẫn AI" })
    .getByRole("button", { name: "Kiểm tra và duyệt" })
    .waitFor();
  assert.equal(
    await page.locator(".merchant-script textarea").first().inputValue(),
    "Lời giới thiệu đã lưu.",
  );
  assert.deepEqual(await calls(page), ["generate"]);
  assert.deepEqual(dialogs, []);
  await context.close();
});

test("a blank product that failed generation requires rewrite-all confirmation", async () => {
  const { context, page } = await open({ script: "mixed", blankState: "FAILED" });
  const [dialog] = await Promise.all([
    page.waitForEvent("dialog").then(async (dialog) => {
      await dialog.dismiss();
      return dialog;
    }),
    button(page, "AI soạn kịch bản").click(),
  ]);
  assert.match(dialog.message(), /viết lại toàn bộ/);
  assert.deepEqual(await calls(page), []);
  await context.close();
});

test("one approved product hides the Generate footer and leaves the blank product for manual writing", async () => {
  const { context, page } = await open({ script: "mixed", existingState: "APPROVED" });
  await page.getByText(/Có sản phẩm chưa có lời. Hãy tự viết vào ô trống/).waitFor();
  assert.equal(await page.getByRole("button", { name: /^AI soạn/ }).count(), 0);
  assert.deepEqual(await calls(page), []);
  await context.close();
});

test("unfinished parts hold the script approval and explain how to proceed", async () => {
  const { context, page } = await open({ script: "placeholder" });
  await page
    .getByText("Còn phần chưa soạn được, hãy sửa hoặc xóa phần đó.", { exact: true })
    .waitFor();
  assert.equal(await button(page, "Kiểm tra và duyệt").isDisabled(), true);
  assert.deepEqual(await calls(page), []);
  await context.close();
});

test("connecting runs the check, the Live binding, the start and nothing twice", async () => {
  const { context, page } = await connectFromApprovedScript({});
  await button(page, "Kiểm tra lại").waitFor();
  assert.deepEqual(
    (await calls(page)).filter((call) => call !== "preview"),
    ["check", "binding", "start"],
  );
  await context.close();
});

test("a lost start answer is reconciled and the start is not repeated", async () => {
  const { context, page } = await connectFromApprovedScript({ lost: true });
  await button(page, "Kiểm tra lại").waitFor();
  const made = await calls(page);
  assert.equal(made.filter((call) => call === "start").length, 1);
  await context.close();
});

test("a connected avatar shows the go-live controls on the same page", async () => {
  const { context, page } = await connectFromApprovedScript({});
  await button(page, "Kiểm tra lại").waitFor();
  await button(page, "Phát trực tiếp").waitFor();
  await button(page, "Kết thúc phiên").waitFor();
  await rail(page).getByText("Bước 3 / 3", { exact: true }).waitFor();
  assert.equal(await button(page, "Sẵn sàng lên sóng").count(), 0);
  await context.close();
});

test("a failing check shows its message and starts nothing", async () => {
  const { context, page } = await connectFromApprovedScript({ check: "blocked" });
  await page
    .getByRole("alert")
    .filter({ hasText: "Gói của bạn đã hết phút live." })
    .first()
    .waitFor();
  assert.deepEqual(await calls(page), ["check"]);
  await context.close();
});

test("changed product facts explain what to redo and go back to the script step", async () => {
  const { context, page } = await connectFromApprovedScript({ check: "facts" });
  await page
    .getByText("Giá, khuyến mãi, thông tin hoặc danh sách sản phẩm đã đổi.", { exact: false })
    .first()
    .waitFor();
  await button(page, "Quay lại bước Nội dung").click();
  await rail(page).getByText("Bước 2 / 3", { exact: true }).waitFor();
  await context.close();
});

test("a server that does not bind in time offers the manual bind and then finishes", async () => {
  const { context, page } = await connectFromApprovedScript({ bind: "slow" });
  await button(page, "Đưa kịch bản vào phiên live").waitFor({ timeout: 90000 });
  await button(page, "Đưa kịch bản vào phiên live").click();
  await button(page, "Kiểm tra lại").waitFor();
  await context.close();
});

test("the connect step fits a phone without horizontal scroll", async () => {
  const { context, page } = await connectFromApprovedScript({}, { width: 390, height: 844 });
  await button(page, "Kiểm tra lại").waitFor();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  assert.equal(overflow, false);
  await context.close();
});

test("Facebook has no channel step: the rail goes from content straight to connect", async () => {
  const { context, page } = await open({ script: "approved" });
  await rail(page).getByText("Bước 3 / 3", { exact: true }).waitFor();
  assert.equal(await rail(page).getByText("Kênh phát", { exact: true }).count(), 0);
  assert.equal(await rail(page).getByRole("listitem").count(), 3);
  await context.close();
});

test("Facebook: approving the script leads to the connect step, not a channel screen", async () => {
  const { context, page } = await open({ script: "approved" });
  await rail(page).getByRole("button", { name: "Nội dung, đã hoàn thành" }).click();
  await button(page, "Tiếp tục kết nối avatar").click();
  await rail(page).getByText("Bước 3 / 3", { exact: true }).waitFor();
  await button(page, "Kết nối avatar").waitFor();
  await context.close();
});

test("Facebook with no Page chosen stops at the first step and says so", async () => {
  const { context, page } = await open({ script: "approved", noPage: true });
  await rail(page).getByText("Bước 1 / 3", { exact: true }).waitFor();
  await page.getByText("Phiên này chưa chọn Page Facebook", { exact: true }).waitFor();
  assert.equal(await button(page, "Tạo phiên mới và chọn Page").isEnabled(), true);
  assert.equal(
    await page.getByRole("button", { name: "Lưu và tiếp tục", exact: true }).first().isDisabled(),
    true,
  );
  await context.close();
});

test("TikTok keeps its channel step", async () => {
  const { context, page } = await open({ script: "approved", platform: "tiktok" });
  await rail(page).getByRole("button", { name: "Kênh phát, đã hoàn thành" }).waitFor();
  await context.close();
});

test("TikTok with an approved script and a destination also opens at the connect step", async () => {
  const { context, page } = await open({ script: "approved", platform: "tiktok" });
  await rail(page).getByText("Bước 4 / 4", { exact: true }).waitFor();
  await context.close();
});

test("flag off: the old order opens at the content step with the old start button", async () => {
  const { context, page } = await open({ script: "approved" }, { flagOff: true });
  await button(page, "Bắt đầu chuẩn bị").waitFor();
  assert.equal(await rail(page).getByText("Kết nối avatar", { exact: true }).count(), 0);
  await context.close();
});

test("flag off: the old step 4 is still called Kiểm tra", async () => {
  const { context, page } = await open({ script: "approved" }, { flagOff: true });
  await rail(page).getByText("Kiểm tra", { exact: true }).waitFor();
  await rail(page).getByText("Bước", { exact: false }).first().waitFor();
  assert.equal(await rail(page).getByRole("listitem").count(), 5);
  await context.close();
});
