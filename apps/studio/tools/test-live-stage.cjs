// Real-App browser check of the merged "Lên sóng" page and the live broadcast composition: connecting
// the avatar and going live are one page (the rail has three steps (Facebook has no channel step)), the connect checklist animates
// (and stays distinct but still under prefers-reduced-motion), the page shows the broadcast
// composition (the stage editor with the keyed avatar), not the raw avatar video, and a live or
// paused session still accepts sticker placement, music volume and track changes (each sends its
// PATCH, confirms "Đã áp dụng lên sóng", and rolls back with an alert when the server refuses).
// Local fixtures only: the API is stubbed and every call is recorded in window.fixtureCalls.
// Run: node tools/test-live-stage.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_LIVE_STAGE_PORT || "46280";
const origin = `http://127.0.0.1:${port}`;
const svgUrl = (width, height, fill) =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${fill}"/></svg>`).toString("base64")}`;
const WIDE = svgUrl(200, 100, "#c0392b");
// 0.1 s of silence, enough for the browser to play it.
const WAV = (() => {
  const data = Buffer.alloc(1600);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(8000, 24);
  head.writeUInt32LE(16000, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
})();

const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api, ApiError} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const fx = window.__fixture || {};
const tenant = data.workspaces[0].id;
const nowIso = new Date().toISOString();
let current = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform:'facebook', platform_account_id:'page-1', platform_connection_id:'conn-1', external_session_id: fx.status==='draft'?undefined:'live-1', status: fx.status||'draft', actual_start_at: ['live','paused'].includes(fx.status)?nowIso:undefined, metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'portrait'}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const productNames=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao'];
const products=productNames.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
const item=(state)=>({state,current_version_id:'v1',approved_version_id:state==='APPROVED'?'v1':undefined,current_version:{id:'v1',display_text:'Xin chào cả nhà.',spoken_text:'Xin chào cả nhà.'}});
const preparation={id:'set-1',product_ids:['p0','p1'],items:{p0:item('APPROVED'),p1:item('APPROVED')},merchant_scope:{tenant_id:tenant,business_session_id:'s-1',fact_source:'fixture',product_facts_version:'f1',promotion_version:'x'}};
const bindingFor=()=>({generation:'g1',runtime_session_id:'rt-1',script_set_id:'set-1',approved_versions:{p0:'v1',p1:'v1'}});
const makeRuntime=()=>({id:'r-1',tenant_id:tenant,stream_session_id:'s-1',ai_host_id:'h',ai_host_config_id:'c',ai_session_id:'rt-1',status:'active',started_at:nowIso,created_at:nowIso,updated_at:nowIso,metadata:{execution_generation:'g1',merchant_binding:bindingFor()}});
let runtime = ['ready','live','paused'].includes(fx.status) ? makeRuntime() : null;
const calls = window.fixtureCalls = [];
const image=(id,name)=>({id,tenant_id:tenant,type:'image',url:${JSON.stringify(WIDE)},status:'ready',metadata:{file_name:name}});
const audio=(id,name)=>({id,tenant_id:tenant,type:'audio',url:'/__tone.wav',status:'ready',metadata:{file_name:name}});
const library=[image('m1','nhan-giam-gia.png'),image('m2','nen-moi.png'),audio('au1','nhac-1.mp3'),audio('au2','nhac-2.mp3')];
const attachment=(id,artifactID,role,playback)=>({id,tenant_id:tenant,session_id:'s-1',artifact_id:artifactID,role,sort_order:0,playback_config:playback,artifact:library.find(x=>x.id===artifactID)});
window.fixtureAssets=[attachment('att-s1','m1','overlay',{autoplay:true,loop:false,volume:1,layout:{kind:'sticker',x_pct:40,y_pct:60,w_pct:40,rotation_deg:0,z:40}}),attachment('att-music','au1','audio_track',{autoplay:true,loop:true,volume:0.36,ducking_enabled:true,ducking_level:0.28,fade_ms:320})];
window.fixtureFail=false;
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:library,listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeExecution:null,mintAIRuntimeMediaSources:{sources:[]}};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listSessionAssets=async()=>[...window.fixtureAssets];
api.attachSessionAsset=async(_t,_s,artifact,role,playback)=>{if(window.fixtureFail)throw new Error('Máy chủ từ chối');calls.push({op:'attach',role,artifact:artifact.id,playback});const next=attachment('att-new-'+calls.length,artifact.id,role,playback);window.fixtureAssets.push(next);return next};
api.updateSessionAsset=async(_t,_s,att,playback)=>{if(window.fixtureFail)throw new Error('Máy chủ từ chối');calls.push({op:'update',id:att.id,role:att.role,playback});const next={...att,playback_config:playback};window.fixtureAssets=window.fixtureAssets.map(x=>x.id===att.id?next:x);return next};
api.detachSessionAsset=async(_t,_s,id)=>{if(window.fixtureFail)throw new Error('Máy chủ từ chối');calls.push({op:'detach',id});window.fixtureAssets=window.fixtureAssets.filter(x=>x.id!==id);return true};
api.listStreams=async()=>[current];
api.getStream=async()=>current;
api.updateStream=async(_t,_i,body)=>{if(window.fixtureFail)throw new Error('Máy chủ từ chối');calls.push({op:'stream',body});current={...current,...body};return current};
api.getMerchantPreparation=async()=>preparation;
api.getAIRuntimeSession=async()=>{ if(!runtime) throw new ApiError('none','NOT_FOUND',404); return runtime };
api.getStreamReadiness=async()=>({session_id:'s-1',status:current.status,preparation_mode:'merchant_preparation_required',dependency_ready:['ready','live'].includes(current.status),runtime:{status:runtime?'active':'starting',merchant_binding_verified:Boolean(runtime)},platform:{platform:'facebook',live_bound:Boolean(runtime),live_binding_state:'bound'},media_ready:true,viewer_ready:true,blockers:[],evidence_source:'server_verified'});
api.getAIRuntimePrepareCheck=async()=>{calls.push({op:'check'});return {ok:true,checks:[{id:'stream_status',ok:true},{id:'script_approved',ok:true},{id:'merchant_facts',ok:true}]}};
api.createFacebookLiveBinding=async()=>{calls.push({op:'binding'});current={...current,external_session_id:'live-1'};return {state:'bound',external_session_id:'live-1'}};
api.transitionStream=async(_t,_i,action)=>{
  calls.push({op:'transition',action});
  if(action==='start'){
    if(fx.startDelay) await new Promise((resolve)=>setTimeout(resolve,fx.startDelay));
    current={...current,status:'ready'}; runtime=makeRuntime(); return current;
  }
  throw new Error('unexpected '+action);
};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.live-stage-app-preview.html");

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
  browser = await chromium.launch({
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
});

after(async () => {
  await browser?.close();
  server?.kill();
  fs.rmSync(htmlFile, { force: true });
});

async function open(
  fixture = {},
  { width = 1280, height = 1000, reducedMotion = "no-preference" } = {},
) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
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
    if (url.pathname === "/__tone.wav")
      return route.fulfill({ contentType: "audio/wav", body: WAV });
    if (url.pathname.startsWith("/api/"))
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return route.continue();
  });
  await page.goto(origin + "/studio");
  return { context, page, errors };
}

const rail = (page) => page.getByRole("navigation", { name: "Các bước chuẩn bị livestream" });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const calls = (page, op) => page.evaluate((o) => window.fixtureCalls.filter((c) => c.op === o), op);
const waitForCalls = (page, op, count = 1) =>
  page.waitForFunction(
    ([o, n]) => window.fixtureCalls.filter((c) => c.op === o).length >= n,
    [op, count],
    { timeout: 8000 },
  );
const frame = (page) => page.locator("[data-stage-editor]");
// The mouse does not scroll, so the frame is brought into view before a drag.
async function stageReady(page) {
  await frame(page).waitFor();
  await frame(page).scrollIntoViewIfNeeded();
}
const objectBox = (page, id) =>
  page.locator(`.livento-stage-object[data-stage-id="${id}"]`).boundingBox();
const center = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const near = (actual, expected, tolerance, label = "") =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label} expected ${expected} +-${tolerance}, got ${actual}`,
  );

async function withPage(fixture, options, fn) {
  const opened = await open(fixture, options);
  try {
    return await fn(opened.page, opened);
  } finally {
    await opened.context.close();
  }
}

async function dragSticker(page, dxPct, dyPct) {
  const box = await frame(page).boundingBox();
  const from = center(await objectBox(page, "att-s1"));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + (dxPct / 100) * box.width, from.y + (dyPct / 100) * box.height, {
    steps: 10,
  });
  await page.mouse.up();
}

const onAir = (status = "live") => ({ status });
const applyStatus = (page) => page.locator(".studio-live-composition-status");

// Merged page ----------------------------------------------------------------------------------

test("connecting and going live are one page: the rail has four steps", async () => {
  await withPage({ status: "draft" }, {}, async (page) => {
    await rail(page).getByText("Bước 3 / 3", { exact: true }).waitFor();
    assert.deepEqual(await rail(page).getByRole("listitem").locator("strong").allInnerTexts(), [
      "Người dẫn AI",
      "Nội dung",
      "Lên sóng",
    ]);
  });
});

test("after connecting, the broadcast composition and the go-live controls share the page", async () => {
  await withPage({ status: "draft" }, {}, async (page) => {
    await button(page, "Kết nối avatar").click();
    await stageReady(page);
    await button(page, "Kiểm tra lại").waitFor();
    await button(page, "Phát trực tiếp").waitFor();
    await button(page, "Kết thúc phiên").waitFor();
    await rail(page).getByText("Bước 3 / 3", { exact: true }).waitFor();
  });
});

test("the page shows the composition, not the raw avatar video", async () => {
  await withPage({ status: "ready" }, {}, async (page) => {
    await stageReady(page);
    await page.locator(".livento-order-tag").waitFor();
    assert.equal(await page.locator(".livekit-stage").count(), 0);
    assert.equal(await page.locator(".livekit-stage-primary-video").count(), 0);
    assert.equal(await page.locator(".stage-editor-avatar").count(), 1);
    assert.equal(await page.locator("[data-stage-id=att-s1]").count(), 1);
  });
});

test("the connect checklist spinner animates", async () => {
  await withPage({ status: "draft", startDelay: 4000 }, {}, async (page) => {
    await button(page, "Kết nối avatar").click();
    const running = page.locator(".studio-connect-phases li.is-running");
    await running.waitFor();
    const names = await running.evaluate((li) => ({
      ring: getComputedStyle(li.querySelector(":scope > span")).animationName,
      icon: getComputedStyle(li.querySelector("svg")).animationName,
      duration: getComputedStyle(li.querySelector("svg")).animationDuration,
    }));
    assert.notEqual(names.ring, "none");
    assert.notEqual(names.icon, "none");
    assert.equal(names.duration, "0.85s");
    await running.getByText("Đang chạy…", { exact: true }).waitFor();
  });
});

test("with reduced motion the running item does not move but stays distinct", async () => {
  await withPage(
    { status: "draft", startDelay: 4000 },
    { reducedMotion: "reduce" },
    async (page) => {
      await button(page, "Kết nối avatar").click();
      const running = page.locator(".studio-connect-phases li.is-running");
      await running.waitFor();
      const style = await running.evaluate((li) => {
        const ring = getComputedStyle(li.querySelector(":scope > span"));
        return {
          ring: ring.animationName,
          icon: getComputedStyle(li.querySelector("svg")).animationName,
          border: ring.borderStyle,
        };
      });
      assert.deepEqual(style, { ring: "none", icon: "none", border: "dashed" });
      await running.getByText("Đang chạy…", { exact: true }).waitFor();
    },
  );
});

// Live edits ----------------------------------------------------------------------------------

test("a live session shows the composition and the keyed avatar box, not the raw video", async () => {
  await withPage(onAir(), {}, async (page) => {
    await stageReady(page);
    assert.equal(await page.locator(".livekit-stage").count(), 0);
    assert.equal(await page.locator(".stage-editor-keyed").count(), 1);
    await page.getByText("ĐANG PHÁT", { exact: true }).first().waitFor();
  });
});

test("the listen button also plays the attached music, which stays muted until it is pressed", async () => {
  await withPage(onAir(), {}, async (page) => {
    await stageReady(page);
    const track = page.locator("audio.studio-live-audio-track");
    await track.waitFor({ state: "attached" });
    assert.equal(await track.evaluate((element) => element.muted), true);
    await page.getByRole("button", { name: "Nghe người dẫn và nhạc nền" }).click();
    await page.waitForFunction(
      () => document.querySelector("audio.studio-live-audio-track")?.muted === false,
    );
    assert.equal(await track.evaluate((element) => element.loop), true);
  });
});

test("dragging a sticker while live sends the new placement and confirms it is on air", async () => {
  await withPage(onAir(), {}, async (page) => {
    await stageReady(page);
    await dragSticker(page, 20, 0);
    await waitForCalls(page, "update");
    const [update] = await calls(page, "update");
    assert.equal(update.id, "att-s1");
    near(update.playback.layout.x_pct, 60, 0.4, "x");
    assert.equal(update.playback.layout.kind, "sticker");
    await applyStatus(page).getByText("Đã áp dụng lên sóng", { exact: false }).waitFor();
  });
});

test("right after connecting (ready) the composition is editable before going live", async () => {
  await withPage({ status: "ready" }, {}, async (page) => {
    await stageReady(page);
    await dragSticker(page, 20, 0);
    await waitForCalls(page, "update");
    near((await calls(page, "update"))[0].playback.layout.x_pct, 60, 0.4);
    const box = await frame(page).boundingBox();
    const from = center(await objectBox(page, "avatar"));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 0.2 * box.width, from.y, { steps: 10 });
    await page.mouse.up();
    await waitForCalls(page, "stream");
    assert.deepEqual(Object.keys((await calls(page, "stream"))[0].body.metadata), [
      "studio_layout",
    ]);
  });
});

test("a quick placement button works while paused", async () => {
  await withPage(onAir("paused"), {}, async (page) => {
    await stageReady(page);
    const box = center(await objectBox(page, "att-s1"));
    await page.mouse.click(box.x, box.y);
    await page.getByRole("button", { name: /^Giữa:/ }).click();
    await waitForCalls(page, "update");
    near((await calls(page, "update"))[0].playback.layout.x_pct, 50, 0.4);
  });
});

test("the avatar placement is saved in the session metadata while live", async () => {
  await withPage(onAir(), {}, async (page) => {
    await stageReady(page);
    const box = await frame(page).boundingBox();
    const from = center(await objectBox(page, "avatar"));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 0.2 * box.width, from.y, { steps: 10 });
    await page.mouse.up();
    await waitForCalls(page, "stream");
    const [saved] = await calls(page, "stream");
    near(saved.body.metadata.studio_layout.avatar.x_pct, 30, 1);
    // Only the layout key is sent, so a concurrent server-side metadata change is never overwritten.
    assert.deepEqual(Object.keys(saved.body.metadata), ["studio_layout"]);
  });
});

test("the music volume changes live without a restart and is debounced", async () => {
  await withPage(onAir(), {}, async (page) => {
    const slider = page.locator(".stage-music-volume input[type=range]");
    await slider.waitFor();
    await slider.fill("80");
    await slider.fill("90");
    await waitForCalls(page, "update");
    const updates = await calls(page, "update");
    assert.equal(updates.length, 1);
    assert.equal(updates[0].role, "audio_track");
    near(updates[0].playback.volume, 0.54, 0.001);
    await applyStatus(page).getByText("Đã áp dụng lên sóng", { exact: false }).waitFor();
  });
});

test("the music track is replaced live: attach the new one, then detach the old one", async () => {
  await withPage(onAir(), {}, async (page) => {
    await page.locator(".stage-music").getByRole("button", { name: "Chọn từ thư viện" }).click();
    await page.getByRole("button", { name: "nhac-2.mp3", exact: true }).click();
    await waitForCalls(page, "detach");
    const ops = await page.evaluate(() =>
      window.fixtureCalls
        .filter((c) => c.op === "attach" || c.op === "detach")
        .map((c) => `${c.op}:${c.role || c.id}`),
    );
    assert.deepEqual(ops, ["attach:audio_track", "detach:att-music"]);
  });
});

test("the background is changed live", async () => {
  await withPage(onAir(), {}, async (page) => {
    await stageReady(page);
    const slot = page.locator('.session-backdrop-slot[data-role="background"]');
    await slot.getByRole("button", { name: "Chọn từ thư viện" }).click();
    await slot.getByRole("button", { name: "Dùng nen-moi.png" }).click();
    await waitForCalls(page, "attach");
    assert.equal((await calls(page, "attach"))[0].role, "background");
  });
});

test("a refused live change puts the sticker back and shows an alert", async () => {
  await withPage(onAir(), {}, async (page) => {
    await stageReady(page);
    const before = await objectBox(page, "att-s1");
    await page.evaluate(() => (window.fixtureFail = true));
    await dragSticker(page, 20, 0);
    await applyStatus(page).getByText("Chưa áp dụng được lên sóng", { exact: false }).waitFor();
    assert.equal(await applyStatus(page).getAttribute("role"), "alert");
    await page.waitForTimeout(300);
    const after = await objectBox(page, "att-s1");
    near(after.x, before.x, 1.5, "x back");
    assert.equal((await calls(page, "update")).length, 0);
  });
});

test("a refused music change shows its own error and the slider returns", async () => {
  await withPage(onAir(), {}, async (page) => {
    const slider = page.locator(".stage-music-volume input[type=range]");
    await slider.waitFor();
    await page.evaluate(() => (window.fixtureFail = true));
    await slider.fill("90");
    await page.getByText("Chưa áp dụng được thay đổi nhạc nền", { exact: false }).waitFor();
    assert.equal(await slider.inputValue(), "60");
  });
});

// Layout ----------------------------------------------------------------------------------------

test("the merged page fits a phone with no horizontal scroll", async () => {
  await withPage({ status: "ready" }, { width: 390, height: 844 }, async (page) => {
    await stageReady(page);
    await button(page, "Phát trực tiếp").waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      ),
      false,
    );
  });
});

test("the live page fits a phone with no horizontal scroll", async () => {
  await withPage(onAir(), { width: 390, height: 844 }, async (page) => {
    await stageReady(page);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      ),
      false,
    );
    const box = await frame(page).boundingBox();
    assert.ok(box.width <= 390);
  });
});
