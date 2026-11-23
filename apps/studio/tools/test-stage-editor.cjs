// Real-App browser check of "Bố cục khung hình" in "Bước 2 Nội dung" (SessionObjectEditor): dragging
// the avatar, the order card and pictures on the 9:16 frame, the quick buttons, resize/rotate
// handles, keyboard nudges, add/remove pictures, the background music slot, read-only states, a
// failed save, a phone with touch, and WYSIWYG against the real egress page (studio-layout.html)
// fed the same layout. Local fixtures only: the API is stubbed and every call is recorded in
// window.fixtureCalls.
// Run: node tools/test-stage-editor.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_STAGE_EDITOR_PORT || "46260";
const origin = `http://127.0.0.1:${port}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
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
const svg = (width, height, fill) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${fill}"/></svg>`;
const svgUrl = (width, height, fill) =>
  `data:image/svg+xml;base64,${Buffer.from(svg(width, height, fill)).toString("base64")}`;
const WIDE = svgUrl(200, 100, "#c0392b");

const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const fx = window.__fixture || {};
const tenant = data.workspaces[0].id;
let current = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform:'facebook', platform_connection_id:'conn-1', external_session_id:'facebook-live', status:fx.state==='preparing'?'preparing':'draft', metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'portrait', studio_tts_voice_profile_id:'voice-keep', ...(fx.metadata||{})}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const wide=${JSON.stringify(WIDE)};
const image=(id,name)=>({id,tenant_id:tenant,type:'image',url:wide,status:'ready',metadata:{file_name:name}});
const audio=(id,name)=>({id,tenant_id:tenant,type:'audio',url:'/__tone.wav',status:'ready',metadata:{file_name:name}});
const library=[image('m1','nen-cu.png'),image('m2','khung-ban.png'),image('m3','nhan-giam-gia.png'),audio('au1','nhac-1.mp3'),audio('au2','nhac-2.mp3')];
window.fixtureCalls=[]; window.fixtureFail=false;
const attachment=(id,artifactID,role,playback)=>({id,tenant_id:tenant,session_id:'s-1',artifact_id:artifactID,role,sort_order:0,playback_config:playback,artifact:library.find(x=>x.id===artifactID)});
window.fixtureAssets=(fx.stickers||[]).map((s)=>attachment(s.id,s.artifact,'overlay',{autoplay:true,loop:false,volume:1,layout:{kind:s.kind||'sticker',x_pct:s.x??50,y_pct:s.y??60,w_pct:s.w??40,rotation_deg:s.rot??0,z:s.z??40}}));
if(fx.flatOverlay) window.fixtureAssets.push(attachment('att-flat','m2','overlay',{autoplay:true}));
if(fx.music) window.fixtureAssets.push(attachment('att-music','au1','audio_track',fx.music));
let serial=0;
const names=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao'];
const products=names.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:library,mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeSession:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listSessionAssets=async()=>[...window.fixtureAssets];
api.uploadStudioMedia=async(_t,file)=>{window.fixtureCalls.push({op:'upload',name:file.name,type:file.type});const id='up-'+(++serial);return file.type.startsWith('audio/')?audio(id,file.name):image(id,file.name)};
api.attachSessionAsset=async(_t,_s,artifact,role,playback)=>{window.fixtureCalls.push({op:'attach',role,artifact:artifact.id,playback});const item={id:'att-'+(++serial),tenant_id:tenant,session_id:'s-1',artifact_id:artifact.id,role,sort_order:0,playback_config:playback,artifact};window.fixtureAssets.push(item);return item};
api.updateSessionAsset=async(_t,_s,att,playback)=>{if(window.fixtureFail)throw new Error('Máy chủ từ chối');window.fixtureCalls.push({op:'update',id:att.id,playback});const item={...att,playback_config:playback};window.fixtureAssets=window.fixtureAssets.map(x=>x.id===att.id?item:x);return item};
api.detachSessionAsset=async(_t,_s,id)=>{window.fixtureCalls.push({op:'detach',id});window.fixtureAssets=window.fixtureAssets.filter(x=>x.id!==id);return true};
api.listStreams=async()=>[current];
api.getStream=async()=>current;
api.updateStream=async(_t,_i,body)=>{if(window.fixtureFail)throw new Error('Máy chủ từ chối');window.fixtureCalls.push({op:'stream',body});current={...current,...body};return current};
api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>({session_id:'s-1',status:current.status,blockers:[],evidence_source:'server_verified'});
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.stage-editor-app-preview.html");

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
    channel: "chrome",
    headless: true,
    args: [
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
});

after(async () => {
  await browser?.close();
  server?.kill();
  fs.rmSync(htmlFile, { force: true });
});

// Editor page ---------------------------------------------------------------------------------

const STICKER = { id: "att-s1", artifact: "m1", x: 40, y: 60, w: 40 };

async function openEditor(fixture = {}, { width = 1280, height = 1000, touch = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("pageerror:", error.stack || error.message));
  await context.addInitScript((value) => {
    window.__fixture = value;
    sessionStorage.setItem("livento.studio.open-session", "s-1");
  }, fixture);
  await context.route("**/*", async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== origin) return r.abort();
    if (url.pathname === "/studio")
      return r.fulfill({
        response: await r.fetch({ url: `${origin}/tools/${path.basename(htmlFile)}` }),
      });
    if (url.pathname === "/__tone.wav") return r.fulfill({ contentType: "audio/wav", body: WAV });
    if (url.pathname.startsWith("/api/"))
      return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return r.continue();
  });
  await page.goto(`${origin}/studio`);
  await page.locator(".studio-editor").waitFor({ timeout: 20000 });
  await page.locator("[data-stage-editor]").waitFor();
  await page.locator(".livento-order-tag").waitFor();
  await page.locator("[data-stage-editor]").scrollIntoViewIfNeeded();
  return { context, page };
}

async function withEditor(fixture, options, fn) {
  const { context, page } = await openEditor(fixture, options);
  try {
    return await fn(page, context);
  } finally {
    await context.close();
  }
}

const calls = (page, op) => page.evaluate((o) => window.fixtureCalls.filter((c) => c.op === o), op);
const waitForCalls = (page, op, count = 1) =>
  page.waitForFunction(
    ([o, n]) => window.fixtureCalls.filter((c) => c.op === o).length >= n,
    [op, count],
    { timeout: 8000 },
  );
const settle = (page) => page.waitForTimeout(700);
const frameBox = (page) => page.locator("[data-stage-editor]").boundingBox();
const objectBox = (page, id) =>
  page.locator(`.livento-stage-object[data-stage-id="${id}"]`).boundingBox();
const center = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const near = (actual, expected, tolerance, label = "") =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label} expected ${expected} +-${tolerance}, got ${actual}`,
  );
const button = (page, name) => page.getByRole("button", { name });

async function mouseDrag(page, from, to, { release = true } = {}) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  if (release) await page.mouse.up();
}

// Drags the sticker by (dx, dy) percent of the frame and returns the saved layout.
async function dragSticker(page, dxPct, dyPct) {
  const frame = await frameBox(page);
  const from = center(await objectBox(page, STICKER.id));
  await mouseDrag(page, from, {
    x: from.x + (dxPct / 100) * frame.width,
    y: from.y + (dyPct / 100) * frame.height,
  });
  await waitForCalls(page, "update");
  return (await calls(page, "update"))[0].playback.layout;
}

async function touchDrag(context, page, from, dx) {
  const client = await context.newCDPSession(page);
  const send = (type, x, y) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await send("touchStart", from.x, from.y);
  for (let step = 1; step <= 8; step++) await send("touchMove", from.x + (dx * step) / 8, from.y);
  await send("touchEnd");
}

async function selectSticker(page) {
  const box = await objectBox(page, STICKER.id);
  await page.mouse.click(center(box).x, center(box).y);
}

async function clickAndSave(page, name) {
  await selectSticker(page);
  await button(page, name).click();
  await waitForCalls(page, "update");
  return (await calls(page, "update"))[0].playback.layout;
}

const withSticker = (extra = {}) => ({ stickers: [{ ...STICKER, ...extra }] });

// Sticker: drag ---------------------------------------------------------------------------------

test("dragging a sticker moves x by the pointer travel, in percent of the frame", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => dragSticker(page, 20, 0));
  near(layout.x_pct, 60, 0.3);
});

test("dragging a sticker moves y by the pointer travel, in percent of the frame", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => dragSticker(page, 0, -10));
  near(layout.y_pct, 50, 0.3);
});

test("dragging a sticker keeps its kind", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => dragSticker(page, 5, 5));
  assert.equal(layout.kind, "sticker");
});

test("dragging a sticker keeps its width", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => dragSticker(page, 5, 5));
  assert.equal(layout.w_pct, 40);
});

test("a saved move keeps the rest of the playback config", async () => {
  const playback = await withEditor(withSticker(), {}, async (page) => {
    await dragSticker(page, 5, 5);
    return (await calls(page, "update"))[0].playback;
  });
  assert.deepEqual([playback.loop, playback.autoplay, playback.volume], [false, true, 1]);
});

test("a saved move carries rotation and z", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => dragSticker(page, 5, 5));
  assert.deepEqual([layout.rotation_deg, layout.z], [0, 40]);
});

test("a drag near the middle snaps the sticker onto the centre line", async () => {
  const layout = await withEditor(withSticker({ x: 44 }), {}, (page) => dragSticker(page, 5.5, 0));
  assert.equal(layout.x_pct, 50);
});

test("nothing is sent while the pointer is still down", async () => {
  const sent = await withEditor(withSticker(), {}, async (page) => {
    const frame = await frameBox(page);
    const from = center(await objectBox(page, STICKER.id));
    await mouseDrag(page, from, { x: from.x + frame.width * 0.2, y: from.y }, { release: false });
    const during = (await calls(page, "update")).length;
    await page.mouse.up();
    return during;
  });
  assert.equal(sent, 0);
});

test("a long drag is saved once", async () => {
  const count = await withEditor(withSticker(), {}, async (page) => {
    await dragSticker(page, 20, 5);
    await settle(page);
    return (await calls(page, "update")).length;
  });
  assert.equal(count, 1);
});

test("a click without moving saves nothing", async () => {
  const count = await withEditor(withSticker(), {}, async (page) => {
    await selectSticker(page);
    await settle(page);
    return (await calls(page, "update")).length;
  });
  assert.equal(count, 0);
});

test("the dragged sticker stays where it was dropped after the save", async () => {
  const moved = await withEditor(withSticker(), {}, async (page) => {
    const frame = await frameBox(page);
    const before = center(await objectBox(page, STICKER.id));
    await dragSticker(page, 20, 0);
    await settle(page);
    return { dx: center(await objectBox(page, STICKER.id)).x - before.x, width: frame.width };
  });
  near(moved.dx, 0.2 * moved.width, 1.5);
});

// Sticker: quick buttons ------------------------------------------------------------------------

test("Giữa puts the sticker's centre at 50", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^Giữa:/));
  assert.equal(layout.x_pct, 50);
});

test("Lệch trái puts the sticker's centre at 28", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^Lệch trái:/));
  assert.equal(layout.x_pct, 28);
});

test("Lệch phải puts the sticker's centre at 72", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^Lệch phải:/));
  assert.equal(layout.x_pct, 72);
});

test("To makes the sticker a quarter wider", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^To:/));
  assert.equal(layout.w_pct, 50);
});

test("Nhỏ makes the sticker a fifth narrower", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^Nhỏ:/));
  assert.equal(layout.w_pct, 32);
});

test("Lên lớp puts the sticker just above the order card", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^Lên lớp:/));
  assert.equal(layout.z, 71);
});

test("Xuống lớp puts the sticker just under the avatar", async () => {
  const layout = await withEditor(withSticker(), {}, (page) => clickAndSave(page, /^Xuống lớp:/));
  assert.equal(layout.z, 29);
});

test("Đặt lại brings the sticker back to the middle at its default size", async () => {
  const layout = await withEditor(withSticker({ x: 10, y: 90, w: 80 }), {}, (page) =>
    clickAndSave(page, /^Đặt lại:/),
  );
  assert.deepEqual([layout.x_pct, layout.y_pct, layout.w_pct], [50, 50, 30]);
});

test("Gỡ detaches the sticker", async () => {
  const detached = await withEditor(withSticker(), {}, async (page) => {
    await selectSticker(page);
    await button(page, /^Gỡ:/).click();
    await waitForCalls(page, "detach");
    return (await calls(page, "detach"))[0].id;
  });
  assert.equal(detached, STICKER.id);
});

test("a removed sticker leaves the frame", async () => {
  const count = await withEditor(withSticker(), {}, async (page) => {
    await selectSticker(page);
    await button(page, /^Gỡ:/).click();
    await waitForCalls(page, "detach");
    await settle(page);
    return page.locator(`.livento-stage-object[data-stage-id="${STICKER.id}"]`).count();
  });
  assert.equal(count, 0);
});

test("the quick buttons are disabled with nothing selected", async () => {
  const disabled = await withEditor(withSticker(), {}, (page) =>
    button(page, /^Giữa:/).isDisabled(),
  );
  assert.equal(disabled, true);
});

test("choosing a sticker from the object list selects it", async () => {
  const layout = await withEditor(withSticker(), {}, async (page) => {
    await page.locator(".stage-toolbar-objects").getByRole("button", { name: "Sticker 1" }).click();
    await button(page, /^Giữa:/).click();
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback.layout;
  });
  assert.equal(layout.x_pct, 50);
});

// Sticker: handles and keyboard -------------------------------------------------------------------

test("dragging a corner out to twice the distance doubles the width", async () => {
  const layout = await withEditor(withSticker({ w: 30 }), {}, async (page) => {
    await selectSticker(page);
    const handle = await page
      .locator(`[data-stage-object="${STICKER.id}"] .stage-handle.is-se`)
      .boundingBox();
    const box = await objectBox(page, STICKER.id);
    const c = center(box);
    const h = center(handle);
    await mouseDrag(page, h, { x: c.x + (h.x - c.x) * 2, y: c.y + (h.y - c.y) * 2 });
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback.layout;
  });
  near(layout.w_pct, 60, 1.5);
});

test("a corner drag keeps the sticker's centre", async () => {
  const layout = await withEditor(withSticker({ w: 30 }), {}, async (page) => {
    await selectSticker(page);
    const handle = await page
      .locator(`[data-stage-object="${STICKER.id}"] .stage-handle.is-se`)
      .boundingBox();
    const c = center(await objectBox(page, STICKER.id));
    const h = center(handle);
    await mouseDrag(page, h, { x: c.x + (h.x - c.x) * 2, y: c.y + (h.y - c.y) * 2 });
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback.layout;
  });
  near(layout.x_pct, STICKER.x, 0.3);
});

test("dragging the top handle to the right of the centre rotates 90 degrees", async () => {
  const layout = await withEditor(withSticker(), {}, async (page) => {
    await selectSticker(page);
    const handle = center(
      await page
        .locator(`[data-stage-object="${STICKER.id}"] .stage-handle.is-rotate`)
        .boundingBox(),
    );
    const c = center(await objectBox(page, STICKER.id));
    const radius = Math.hypot(handle.x - c.x, handle.y - c.y);
    await mouseDrag(page, handle, { x: c.x + radius, y: c.y });
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback.layout;
  });
  assert.equal(layout.rotation_deg, 90);
});

test("arrow keys nudge the sticker 1 percent each and save once", async () => {
  const saved = await withEditor(withSticker(), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await waitForCalls(page, "update");
    await settle(page);
    const updates = await calls(page, "update");
    return { count: updates.length, x: updates[0].playback.layout.x_pct };
  });
  assert.deepEqual(saved, { count: 1, x: 43 });
});

// Avatar and order card -------------------------------------------------------------------------

async function dragAvatar(page, dxPct, dyPct) {
  const frame = await frameBox(page);
  const from = center(await objectBox(page, "avatar"));
  await mouseDrag(page, from, {
    x: from.x + (dxPct / 100) * frame.width,
    y: from.y + (dyPct / 100) * frame.height,
  });
  await waitForCalls(page, "stream");
  return (await calls(page, "stream"))[0].body;
}

test("dragging the avatar saves its placement in the session metadata", async () => {
  const body = await withEditor({}, {}, (page) => dragAvatar(page, -20, 0));
  near(body.metadata.studio_layout.avatar.x_pct, 30, 0.3);
});

test("the avatar's saved placement carries width, rotation and z", async () => {
  const body = await withEditor({}, {}, (page) => dragAvatar(page, -20, 0));
  const { w_pct, rotation_deg, z } = body.metadata.studio_layout.avatar;
  assert.deepEqual([w_pct, rotation_deg, z], [62, 0, 30]);
});

test("saving the avatar keeps the other metadata", async () => {
  const body = await withEditor({}, {}, (page) => dragAvatar(page, -20, 0));
  assert.deepEqual(body.metadata.ai_host_ids.length, 1);
});

test("saving the avatar leaves the voice profile as it was", async () => {
  const body = await withEditor({}, {}, (page) => dragAvatar(page, -20, 0));
  assert.equal(body.metadata.studio_tts_voice_profile_id, "voice-keep");
});

test("saving the avatar does not stamp a saved-at time", async () => {
  const body = await withEditor({}, {}, (page) => dragAvatar(page, -20, 0));
  assert.equal("studio_project_saved_at" in body.metadata, false);
});

test("saving the avatar sends no title", async () => {
  const body = await withEditor({}, {}, (page) => dragAvatar(page, -20, 0));
  assert.equal("title" in body, false);
});

test("the first drag of the order card starts from where it is drawn", async () => {
  const saved = await withEditor({}, {}, async (page) => {
    const frame = await frameBox(page);
    const tag = await page.locator(".livento-order-tag").boundingBox();
    const from = center(tag);
    await mouseDrag(page, from, { x: from.x, y: from.y - 0.15 * frame.height });
    await waitForCalls(page, "stream");
    return {
      saved: (await calls(page, "stream"))[0].body.metadata.studio_layout.order_tag,
      startY: ((from.y - frame.y) / frame.height) * 100,
    };
  });
  near(saved.saved.y_pct, saved.startY - 15, 0.5);
});

test("the order card is saved at its natural size of 60", async () => {
  const tag = await withEditor({}, {}, async (page) => {
    const from = center(await page.locator(".livento-order-tag").boundingBox());
    await mouseDrag(page, from, { x: from.x, y: from.y - 40 });
    await waitForCalls(page, "stream");
    return (await calls(page, "stream"))[0].body.metadata.studio_layout.order_tag;
  });
  assert.equal(tag.w_pct, 60);
});

test("the order card's own z of 70 is saved with it", async () => {
  const tag = await withEditor({}, {}, async (page) => {
    const from = center(await page.locator(".livento-order-tag").boundingBox());
    await mouseDrag(page, from, { x: from.x, y: from.y - 40 });
    await waitForCalls(page, "stream");
    return (await calls(page, "stream"))[0].body.metadata.studio_layout.order_tag;
  });
  assert.equal(tag.z, 70);
});

test("moving the order card keeps a saved avatar placement", async () => {
  const layout = await withEditor(
    { metadata: { studio_layout: { avatar: { x_pct: 30, y_pct: 70, w_pct: 50 } } } },
    {},
    async (page) => {
      const from = center(await page.locator(".livento-order-tag").boundingBox());
      await mouseDrag(page, from, { x: from.x, y: from.y - 40 });
      await waitForCalls(page, "stream");
      return (await calls(page, "stream"))[0].body.metadata.studio_layout;
    },
  );
  assert.equal(layout.avatar.x_pct, 30);
});

test("Đặt lại on the avatar removes its saved placement", async () => {
  const layout = await withEditor(
    { metadata: { studio_layout: { avatar: { x_pct: 30, y_pct: 70, w_pct: 50 } } } },
    {},
    async (page) => {
      await page
        .locator(".stage-toolbar-objects")
        .getByRole("button", { name: "Người dẫn AI" })
        .click();
      await button(page, /^Đặt lại:/).click();
      await waitForCalls(page, "stream");
      return (await calls(page, "stream"))[0].body.metadata.studio_layout;
    },
  );
  assert.equal(layout, undefined);
});

test("the avatar has no Gỡ button", async () => {
  const count = await withEditor({}, {}, async (page) => {
    await page
      .locator(".stage-toolbar-objects")
      .getByRole("button", { name: "Người dẫn AI" })
      .click();
    return button(page, /^Gỡ:/).count();
  });
  assert.equal(count, 0);
});

// While preparing (the API accepts layout and picture changes from draft through paused) --------

test("while preparing the avatar can be dragged and is saved", async () => {
  const count = await withEditor({ state: "preparing" }, {}, async (page) => {
    const frame = await frameBox(page);
    const from = center(await objectBox(page, "avatar"));
    await mouseDrag(page, from, { x: from.x - 0.2 * frame.width, y: from.y });
    await waitForCalls(page, "stream");
    return (await calls(page, "stream")).length;
  });
  assert.equal(count, 1);
});

test("while preparing the order card can be dragged and is saved", async () => {
  const count = await withEditor({ state: "preparing" }, {}, async (page) => {
    const from = center(await page.locator(".livento-order-tag").boundingBox());
    await mouseDrag(page, from, { x: from.x, y: from.y - 60 });
    await waitForCalls(page, "stream");
    return (await calls(page, "stream")).length;
  });
  assert.equal(count, 1);
});

test("while preparing no note says the frame is locked", async () => {
  const count = await withEditor({ state: "preparing" }, {}, (page) =>
    page.locator(".stage-editor-note").count(),
  );
  assert.equal(count, 0);
});

test("while preparing a sticker can be dragged", async () => {
  const layout = await withEditor({ ...withSticker(), state: "preparing" }, {}, (page) =>
    dragSticker(page, 20, 0),
  );
  near(layout.x_pct, 60, 0.3);
});

test("while preparing pictures can be added", async () => {
  const count = await withEditor({ state: "preparing" }, {}, (page) =>
    page.getByRole("button", { name: /Thêm sticker/ }).count(),
  );
  assert.equal(count, 1);
});

// A failed save ---------------------------------------------------------------------------------

test("a failed save puts the sticker back where it was", async () => {
  const shift = await withEditor(withSticker(), {}, async (page) => {
    await page.evaluate(() => (window.fixtureFail = true));
    const before = center(await objectBox(page, STICKER.id));
    const frame = await frameBox(page);
    await mouseDrag(page, before, { x: before.x + 0.2 * frame.width, y: before.y });
    await page
      .getByText(/thất bại/)
      .first()
      .waitFor();
    const after = center(await objectBox(page, STICKER.id));
    return Math.hypot(after.x - before.x, after.y - before.y);
  });
  near(shift, 0, 1);
});

test("a failed save shows the error", async () => {
  const text = await withEditor(withSticker(), {}, async (page) => {
    await page.evaluate(() => (window.fixtureFail = true));
    const from = center(await objectBox(page, STICKER.id));
    await mouseDrag(page, from, { x: from.x + 60, y: from.y });
    return page
      .getByText(/Máy chủ từ chối/)
      .first()
      .innerText();
  });
  assert.match(text, /Máy chủ từ chối/);
});

test("a failed avatar save puts the avatar back", async () => {
  const shift = await withEditor({}, {}, async (page) => {
    await page.evaluate(() => (window.fixtureFail = true));
    const before = center(await objectBox(page, "avatar"));
    const frame = await frameBox(page);
    await mouseDrag(page, before, { x: before.x - 0.2 * frame.width, y: before.y });
    await page
      .getByText(/thất bại/)
      .first()
      .waitFor();
    const after = center(await objectBox(page, "avatar"));
    return Math.hypot(after.x - before.x, after.y - before.y);
  });
  near(shift, 0, 1);
});

// Touch on a phone ---------------------------------------------------------------------------------

test("a touch drag moves a sticker on a phone", async () => {
  const layout = await withEditor(
    withSticker(),
    { width: 390, height: 844, touch: true },
    async (page, context) => {
      const frame = await frameBox(page);
      const from = center(await objectBox(page, STICKER.id));
      await touchDrag(context, page, from, 0.15 * frame.width);
      await waitForCalls(page, "update");
      return (await calls(page, "update"))[0].playback.layout;
    },
  );
  near(layout.x_pct, 55, 0.5);
});

test("the editor does not widen the page on a phone", async () => {
  const overflow = await withEditor(
    withSticker(),
    { width: 390, height: 844, touch: true },
    (page) =>
      page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      ),
  );
  assert.equal(overflow, false);
});

test("every button of the editor is at least 44px on a phone", async () => {
  const small = await withEditor(withSticker(), { width: 390, height: 844, touch: true }, (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll(".session-object-editor button")]
        .filter((el) => el.getBoundingClientRect().width > 0)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height < 43.5 || r.width < 43.5;
        })
        .map((el) => el.textContent.trim()),
    ),
  );
  assert.deepEqual(small, []);
});

// Adding pictures -------------------------------------------------------------------------------

async function addFromLibrary(page, buttonName, imageName) {
  await page.getByRole("button", { name: buttonName }).click();
  await page.getByRole("button", { name: `Dùng ${imageName}` }).click();
  await waitForCalls(page, "attach");
  return (await calls(page, "attach"))[0];
}

test("Thêm sticker attaches an overlay", async () => {
  const attach = await withEditor({}, {}, (page) =>
    addFromLibrary(page, "Thêm sticker", "nen-cu.png"),
  );
  assert.equal(attach.role, "overlay");
});

test("a new sticker starts in the middle at 30 percent on z 40", async () => {
  const attach = await withEditor({}, {}, (page) =>
    addFromLibrary(page, "Thêm sticker", "nen-cu.png"),
  );
  assert.deepEqual(attach.playback.layout, {
    kind: "sticker",
    x_pct: 50,
    y_pct: 50,
    w_pct: 30,
    rotation_deg: 0,
    z: 40,
  });
});

test("a new sticker keeps the usual overlay playback fields", async () => {
  const attach = await withEditor({}, {}, (page) =>
    addFromLibrary(page, "Thêm sticker", "nen-cu.png"),
  );
  assert.deepEqual([attach.playback.autoplay, attach.playback.loop], [true, false]);
});

test("the second sticker sits one layer above the first", async () => {
  const attach = await withEditor(withSticker(), {}, (page) =>
    addFromLibrary(page, "Thêm sticker", "khung-ban.png"),
  );
  assert.equal(attach.playback.layout.z, 41);
});

test("Thêm ảnh attaches a larger picture of kind image", async () => {
  const attach = await withEditor({}, {}, (page) =>
    addFromLibrary(page, "Thêm ảnh", "nhan-giam-gia.png"),
  );
  assert.deepEqual([attach.playback.layout.kind, attach.playback.layout.w_pct], ["image", 60]);
});

test("a picture that was just added is selected", async () => {
  const pressed = await withEditor({}, {}, async (page) => {
    await addFromLibrary(page, "Thêm sticker", "nen-cu.png");
    return page
      .locator(".stage-toolbar-objects")
      .getByRole("button", { name: "Sticker 1" })
      .getAttribute("aria-pressed");
  });
  assert.equal(pressed, "true");
});

test("adding the same picture twice shows a friendly message", async () => {
  const text = await withEditor(withSticker(), {}, async (page) => {
    await page.getByRole("button", { name: "Thêm sticker" }).click();
    await page.getByRole("button", { name: "Dùng nen-cu.png" }).click();
    return page.getByRole("alert").innerText();
  });
  assert.match(text, /Ảnh này đã có trong phiên/);
});

test("adding the same picture twice makes no API call", async () => {
  const count = await withEditor(withSticker(), {}, async (page) => {
    await page.getByRole("button", { name: "Thêm sticker" }).click();
    await page.getByRole("button", { name: "Dùng nen-cu.png" }).click();
    await settle(page);
    return (await calls(page, "attach")).length;
  });
  assert.equal(count, 0);
});

test("uploading a picture uploads then attaches it as a sticker", async () => {
  const ops = await withEditor({}, {}, async (page) => {
    await page
      .getByTestId("picture-upload")
      .setInputFiles({ name: "moi.png", mimeType: "image/png", buffer: PNG });
    await waitForCalls(page, "attach");
    return page.evaluate(() => window.fixtureCalls.map((c) => c.op));
  });
  assert.deepEqual(ops, ["upload", "attach"]);
});

test("a GIF is refused with a plain message", async () => {
  const text = await withEditor({}, {}, async (page) => {
    await page
      .getByTestId("picture-upload")
      .setInputFiles({ name: "chuyen-dong.gif", mimeType: "image/gif", buffer: PNG });
    return page.getByRole("alert").innerText();
  });
  assert.match(text, /Chỉ nhận ảnh JPG, PNG hoặc WebP/);
});

test("the Lớp phủ slot's Gỡ leaves the stickers", async () => {
  const detached = await withEditor({ ...withSticker(), flatOverlay: true }, {}, async (page) => {
    await page.getByRole("button", { name: "Gỡ lớp phủ" }).click();
    await waitForCalls(page, "detach");
    await settle(page);
    return (await calls(page, "detach")).map((c) => c.id);
  });
  assert.deepEqual(detached, ["att-flat"]);
});

// Background music --------------------------------------------------------------------------------

async function attachMusic(page) {
  await page.getByRole("button", { name: "Chọn từ thư viện" }).last().click();
  await page.getByRole("button", { name: "nhac-1.mp3" }).click();
  await waitForCalls(page, "attach");
  return (await calls(page, "attach"))[0];
}

const MUSIC = {
  volume: 0.36,
  loop: true,
  autoplay: true,
  ducking_enabled: true,
  ducking_level: 0.28,
  fade_ms: 320,
};

test("choosing music attaches an audio_track", async () => {
  const attach = await withEditor({}, {}, attachMusic);
  assert.equal(attach.role, "audio_track");
});

test("new music starts at volume 0.36 with ducking to 0.28", async () => {
  const attach = await withEditor({}, {}, attachMusic);
  assert.deepEqual(attach.playback, MUSIC);
});

test("the music slider starts at 60% and says how loud it is under speech", async () => {
  const text = await withEditor({}, {}, async (page) => {
    await attachMusic(page);
    return page.locator(".stage-music-volume").innerText();
  });
  assert.match(text, /60%[\s\S]*Khi người dẫn nói: ~10% \(−20 dB\)/);
});

test("100% on the slider saves volume 0.6", async () => {
  const playback = await withEditor({ music: MUSIC }, {}, async (page) => {
    await page.locator(".stage-music-volume input[type=range]").fill("100");
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback;
  });
  assert.equal(playback.volume, 0.6);
});

test("a volume change keeps the ducking settings", async () => {
  const playback = await withEditor({ music: MUSIC }, {}, async (page) => {
    await page.locator(".stage-music-volume input[type=range]").fill("100");
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback;
  });
  assert.deepEqual([playback.ducking_enabled, playback.ducking_level], [true, 0.28]);
});

test("moving the slider saves once, after it settles", async () => {
  const count = await withEditor({ music: MUSIC }, {}, async (page) => {
    const slider = page.locator(".stage-music-volume input[type=range]");
    await slider.fill("70");
    await slider.fill("80");
    await slider.fill("90");
    await waitForCalls(page, "update");
    await settle(page);
    return (await calls(page, "update")).length;
  });
  assert.equal(count, 1);
});

test("turning ducking off holds the volume at 0.24", async () => {
  const playback = await withEditor({ music: { ...MUSIC, volume: 0.6 } }, {}, async (page) => {
    await page.getByRole("checkbox", { name: /Tự hạ nhạc khi người dẫn nói/ }).uncheck();
    await waitForCalls(page, "update");
    return (await calls(page, "update"))[0].playback;
  });
  assert.deepEqual([playback.ducking_enabled, playback.volume], [false, 0.24]);
});

test("with ducking off the slider tops out at 40%", async () => {
  const max = await withEditor(
    { music: { ...MUSIC, ducking_enabled: false, volume: 0.24 } },
    {},
    (page) => page.locator(".stage-music-volume input[type=range]").getAttribute("max"),
  );
  assert.equal(max, "40");
});

test("replacing the music attaches the new track then detaches the old one", async () => {
  const ops = await withEditor({ music: MUSIC }, {}, async (page) => {
    await page.getByRole("button", { name: "Chọn từ thư viện" }).last().click();
    await page.getByRole("button", { name: "nhac-2.mp3" }).click();
    await waitForCalls(page, "detach");
    return page.evaluate(() => window.fixtureCalls.map((c) => `${c.op}:${c.role || c.id}`));
  });
  assert.deepEqual(ops, ["attach:audio_track", "detach:att-music"]);
});

test("Gỡ nhạc nền detaches the track", async () => {
  const detached = await withEditor({ music: MUSIC }, {}, async (page) => {
    await page.getByRole("button", { name: "Gỡ nhạc nền" }).click();
    await waitForCalls(page, "detach");
    return (await calls(page, "detach"))[0].id;
  });
  assert.equal(detached, "att-music");
});

test("a video file is refused as music", async () => {
  const text = await withEditor({}, {}, async (page) => {
    await page
      .getByTestId("music-upload")
      .setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: PNG });
    return page.getByRole("alert").innerText();
  });
  assert.match(text, /MP3, WAV, OGG hoặc M4A/);
});

test("uploaded music is attached as an audio_track with the quiet defaults", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await page
      .getByTestId("music-upload")
      .setInputFiles({ name: "nhac-moi.wav", mimeType: "audio/wav", buffer: WAV });
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.playback.volume, 0.36);
});

test("Nghe thử plays the track and shows it as pressed", async () => {
  const pressed = await withEditor({ music: MUSIC }, {}, async (page) => {
    await page.getByRole("button", { name: "Nghe thử" }).click();
    await page.getByRole("button", { name: "Nghe thử", pressed: true }).waitFor();
    return page.getByRole("button", { name: "Nghe thử" }).getAttribute("aria-pressed");
  });
  assert.equal(pressed, "true");
});

test("the preview plays at the slider's volume", async () => {
  const volume = await withEditor({ music: MUSIC }, {}, async (page) => {
    await page.getByRole("button", { name: "Nghe thử" }).click();
    await page.waitForFunction(() => !document.querySelector(".stage-music audio").paused);
    return page.evaluate(() => document.querySelector(".stage-music audio").volume);
  });
  near(volume, 0.6, 0.001);
});

// WYSIWYG: the editor against the real egress page -----------------------------------------------

const PORTRAIT = { width: 1080, height: 1920 };
const VIDEO = { width: 987, height: 1594 };
const KEY = "#04FB04";
const MANIFEST_PATH = "/api/v1/studio-layout/fake-manifest";
const OVERLAY_ID = "fake-overlay";
const LIVE_URL = `${origin}/studio-layout.html#${new URLSearchParams({
  url: "ws://127.0.0.1:1",
  token: "fixture",
  manifest: MANIFEST_PATH,
})}`;

async function liveRect(manifest, selector, { avatar = false } = {}) {
  const context = await browser.newContext({ viewport: PORTRAIT });
  try {
    await context.route(`**${MANIFEST_PATH}`, (r) =>
      r.fulfill({
        json: {
          success: true,
          data: {
            stream_session_id: "s-1",
            title: "Phiên livestream thử",
            canvas_format: "portrait",
            cast: [{ ai_host_id: "h-1", role: "primary", position: 0 }],
            ...manifest,
          },
          request_id: "x",
        },
      }),
    );
    await context.route(`**/api/v1/studio-layout/${OVERLAY_ID}/overlay`, (r) =>
      r.fulfill({ json: { v: 1, code: "A12", seq: 1 } }),
    );
    const page = await context.newPage();
    await page.goto(LIVE_URL);
    await page.addStyleTag({ content: ".livento-output-status{display:none!important}" });
    await page.locator(".livento-output-cast").waitFor();
    if (avatar) {
      await page.evaluate(async (v) => {
        const source = document.createElement("canvas");
        source.width = v.width;
        source.height = v.height;
        const ctx = source.getContext("2d");
        const paint = () => {
          ctx.fillStyle = "#04fb04";
          ctx.fillRect(0, 0, v.width, v.height);
          ctx.fillStyle = "rgb(200,140,110)";
          ctx.fillRect(300, 400, 390, 800);
        };
        paint();
        setInterval(paint, 66);
        const element = document.createElement("video");
        element.className = "livento-output-participant-video";
        element.muted = true;
        element.autoplay = true;
        element.playsInline = true;
        element.srcObject = source.captureStream(15);
        document.querySelector(".livento-output-cast").appendChild(element);
        await element.play();
      }, VIDEO);
      await page
        .locator('.livento-output-cast[data-chroma-state="ready"]')
        .waitFor({ timeout: 15000 });
    }
    if (selector === ".livento-order-tag") {
      await page.waitForFunction(() => {
        const el = document.querySelector(".livento-order-tag");
        return el?.getAttribute("data-state") === "visible" && el.getAnimations().length === 0;
      });
    }
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    const box = await page.locator(selector).first().boundingBox();
    return {
      cx: ((box.x + box.width / 2) / PORTRAIT.width) * 100,
      cy: ((box.y + box.height / 2) / PORTRAIT.height) * 100,
      w: (box.width / PORTRAIT.width) * 100,
      h: (box.height / PORTRAIT.height) * 100,
    };
  } finally {
    await context.close();
  }
}

async function editorRect(fixture, selector) {
  return withEditor(fixture, {}, async (page) => {
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await settle(page);
    const frame = await frameBox(page);
    const box = await page.locator(selector).first().boundingBox();
    return {
      cx: ((box.x + box.width / 2 - frame.x) / frame.width) * 100,
      cy: ((box.y + box.height / 2 - frame.y) / frame.height) * 100,
      w: (box.width / frame.width) * 100,
      h: (box.height / frame.height) * 100,
    };
  });
}

const liveSticker = (layout) => ({
  assets: [
    {
      attachment_id: "att-s1",
      role: "overlay",
      sort_order: 0,
      type: "image",
      url: WIDE,
      playback: { layout },
    },
  ],
});
const SPOT = { kind: "sticker", x_pct: 35, y_pct: 70, w_pct: 45, rotation_deg: 0, z: 40 };
const stickerSelector = `.livento-stage-object[data-stage-id="att-s1"]`;
const editorSticker = (layout) => ({
  stickers: [
    {
      id: "att-s1",
      artifact: "m1",
      x: layout.x_pct,
      y: layout.y_pct,
      w: layout.w_pct,
      rot: layout.rotation_deg,
      z: layout.z,
    },
  ],
});
const AVATAR_AT = { x_pct: 30, y_pct: 60, w_pct: 50, rotation_deg: 0, z: 30 };
const TAG_AT = { x_pct: 50, y_pct: 20, w_pct: 60, rotation_deg: 0, z: 70 };

test("WYSIWYG: a sticker's centre x is the same on the live page", async () => {
  const live = await liveRect(liveSticker(SPOT), stickerSelector);
  const edit = await editorRect(editorSticker(SPOT), stickerSelector);
  near(edit.cx, live.cx, 0.5);
});

test("WYSIWYG: a sticker's centre y is the same on the live page", async () => {
  const live = await liveRect(liveSticker(SPOT), stickerSelector);
  const edit = await editorRect(editorSticker(SPOT), stickerSelector);
  near(edit.cy, live.cy, 0.5);
});

test("WYSIWYG: a sticker's width is the same on the live page", async () => {
  const live = await liveRect(liveSticker(SPOT), stickerSelector);
  const edit = await editorRect(editorSticker(SPOT), stickerSelector);
  near(edit.w, live.w, 0.5);
});

test("WYSIWYG: a sticker's height is the same on the live page", async () => {
  const live = await liveRect(liveSticker(SPOT), stickerSelector);
  const edit = await editorRect(editorSticker(SPOT), stickerSelector);
  near(edit.h, live.h, 0.5);
});

test("WYSIWYG: a rotated sticker covers the same box on the live page", async () => {
  const turned = { ...SPOT, rotation_deg: 30 };
  const live = await liveRect(liveSticker(turned), stickerSelector);
  const edit = await editorRect(editorSticker(turned), stickerSelector);
  near(edit.w, live.w, 0.5);
});

test("WYSIWYG: the avatar's centre x is the same on the live page", async () => {
  const live = await liveRect(
    { chroma: { key: KEY }, layout: { avatar: AVATAR_AT } },
    "canvas.livento-output-chroma-avatar",
    { avatar: true },
  );
  const edit = await editorRect(
    { metadata: { studio_layout: { avatar: AVATAR_AT } } },
    `.livento-stage-object[data-stage-id="avatar"]`,
  );
  near(edit.cx, live.cx, 0.5);
});

test("WYSIWYG: the avatar's height is the same on the live page", async () => {
  const live = await liveRect(
    { chroma: { key: KEY }, layout: { avatar: AVATAR_AT } },
    "canvas.livento-output-chroma-avatar",
    { avatar: true },
  );
  const edit = await editorRect(
    { metadata: { studio_layout: { avatar: AVATAR_AT } } },
    `.livento-stage-object[data-stage-id="avatar"]`,
  );
  near(edit.h, live.h, 0.5);
});

test("WYSIWYG: the default avatar sits where the live page puts it", async () => {
  const live = await liveRect({ chroma: { key: KEY } }, "canvas.livento-output-chroma-avatar", {
    avatar: true,
  });
  const edit = await editorRect({}, `.livento-stage-object[data-stage-id="avatar"]`);
  near(edit.cy, live.cy, 0.5);
});

test("WYSIWYG: a placed order card is where the live page puts it", async () => {
  const live = await liveRect(
    { overlay_token: OVERLAY_ID, layout: { order_tag: TAG_AT } },
    ".livento-order-tag",
  );
  const edit = await editorRect(
    { metadata: { studio_layout: { order_tag: TAG_AT } } },
    ".livento-order-tag",
  );
  near(edit.cy, live.cy, 0.5);
});

test("WYSIWYG: a placed order card is as wide as on the live page", async () => {
  const live = await liveRect(
    { overlay_token: OVERLAY_ID, layout: { order_tag: TAG_AT } },
    ".livento-order-tag",
  );
  const edit = await editorRect(
    { metadata: { studio_layout: { order_tag: TAG_AT } } },
    ".livento-order-tag",
  );
  near(edit.w, live.w, 0.5);
});

test("WYSIWYG: the default order card sits on the avatar's head like the live page", async () => {
  const live = await liveRect(
    { chroma: { key: KEY }, overlay_token: OVERLAY_ID },
    ".livento-order-tag",
    { avatar: true },
  );
  const edit = await editorRect({}, ".livento-order-tag");
  near(edit.cy, live.cy, 0.5);
});

test("WYSIWYG: a scaled order card is as tall as on the live page", async () => {
  const small = { ...TAG_AT, w_pct: 30 };
  const live = await liveRect(
    { overlay_token: OVERLAY_ID, layout: { order_tag: small } },
    ".livento-order-tag",
  );
  const edit = await editorRect(
    { metadata: { studio_layout: { order_tag: small } } },
    ".livento-order-tag",
  );
  near(edit.h, live.h, 0.5);
});
