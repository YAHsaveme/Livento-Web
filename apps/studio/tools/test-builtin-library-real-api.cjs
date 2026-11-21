// Real-App check of picking a built-in background / sticker with the REAL api client: only the HTTP
// gateway (and the object-storage PUT) is stubbed, so the upload ticket, the complete call, the
// library refresh, the attach request and the asset list all run through src/api/media.ts.
// After a pick the stage editor must show it, and a failure must be visible under the control.
// Run: node tools/test-builtin-library-real-api.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_BUILTIN_REAL_API_PORT || "46263";
const origin = `http://127.0.0.1:${port}`;
const STORAGE = "https://objects.example.test/put";

const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const tenant = data.workspaces[0].id;
let current = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform:'facebook', platform_connection_id:'conn-1', external_session_id:'facebook-live', status:'draft', metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'portrait', studio_tts_voice_profile_id:'voice-keep'}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const names=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao'];
const products=names.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
const keep=new Set(['uploadStudioMedia','attachSessionAsset','updateSessionAsset','detachSessionAsset','listStudioMedia','listSessionAssets']);
for (const name of Object.keys(api)) if(typeof api[name]==='function' && !keep.has(name)) api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeSession:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listStreams=async()=>[current];
api.getStream=async()=>current;
api.updateStream=async(_t,_i,body)=>{current={...current,...body};return current};
api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>({session_id:'s-1',status:current.status,blockers:[],evidence_source:'server_verified'});
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.builtin-library-real-api-preview.html");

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
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
});

after(async () => {
  await browser?.close();
  server?.kill();
  fs.rmSync(htmlFile, { force: true });
});

const json = (route, data, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(status < 400 ? { success: true, data } : data),
  });

// A small gateway that behaves like stream-service for the studio-media and session-asset routes.
function gateway({ attach } = {}) {
  const state = { library: [], assets: [], calls: [], serial: 0 };
  const handler = async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "https://objects.example.test") {
      state.calls.push({ op: "put", type: request.headers()["content-type"] });
      return route.fulfill({ status: 200, body: "" });
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/studio")
      return route.fulfill({
        response: await route.fetch({ url: `${origin}/tools/${path.basename(htmlFile)}` }),
      });
    // The plain storage URL that session-asset responses carry: a private bucket refuses it.
    if (url.pathname.startsWith("/private-bucket/"))
      return route.fulfill({ status: 403, body: "" });
    if (!url.pathname.startsWith("/api/v1/")) return route.continue();
    const method = request.method();
    const route_ = url.pathname.replace(/^\/api\/v1\/workspaces\/[^/]+/, "");
    const body = request.postData() ? JSON.parse(request.postData()) : {};
    if (route_ === "/studio-media/library") return json(route, { items: state.library });
    if (route_ === "/studio-media/uploads" && method === "POST") {
      const id = `art-${++state.serial}`;
      state.calls.push({ op: "ticket", body });
      state.pending = { id, body };
      return json(route, {
        artifact_id: id,
        upload_url: STORAGE,
        headers: { "Content-Type": body.content_type },
      });
    }
    const complete = /^\/studio-media\/uploads\/([^/]+)\/complete$/.exec(route_);
    if (complete) {
      const artifact = {
        id: complete[1],
        tenant_id: "t",
        type: state.pending.body.type,
        url: `${origin}/library/backgrounds/peach-bokeh.webp?signature=1`,
        status: "ready",
        metadata: { file_name: state.pending.body.file_name, source: "studio_upload" },
      };
      state.library.unshift(artifact);
      state.calls.push({ op: "complete" });
      return json(route, artifact);
    }
    if (/^\/streams\/s-1\/assets\/?$/.test(route_)) {
      if (method === "GET") return json(route, { assets: state.assets });
      if (method === "POST") {
        state.calls.push({ op: "attach", body });
        if (attach) return attach(route, body, state);
        const artifact = state.library.find((item) => item.id === body.artifact_id);
        const item = {
          id: `att-${++state.serial}`,
          tenant_id: "t",
          session_id: "s-1",
          artifact_id: body.artifact_id,
          role: body.role,
          sort_order: 0,
          playback_config: body.playback_config,
          artifact: { ...artifact, url: `${origin}/private-bucket/${artifact.id}.webp` },
        };
        state.assets.push(item);
        return json(route, item, 201);
      }
    }
    return json(route, {}, 404);
  };
  return { state, handler };
}

async function open(gw) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("pageerror:", error.message));
  await context.addInitScript(() => sessionStorage.setItem("livento.studio.open-session", "s-1"));
  await context.route("**/*", gw.handler);
  await page.goto(`${origin}/studio`);
  await page.locator(".studio-editor").waitFor({ timeout: 20000 });
  await page.locator("[data-stage-editor]").waitFor();
  return { context, page };
}

const background = (page) => page.locator('[data-role="background"]');
const stickers = (page) => page.getByRole("group", { name: "Ảnh và sticker trên khung" });

const previewImages = (page) =>
  page.locator("[data-stage-editor] img.livento-output-background").count();
const control = (page, which) => (which === "background" ? background(page) : stickers(page));
const refused = (route) =>
  json(
    route,
    {
      success: false,
      error: { code: "SESSION_NOT_EDITABLE", message: "Phiên không còn chỉnh sửa được" },
    },
    409,
  );
const stageObjects = (page) => page.locator("[data-stage-object]");

test("a picked built-in background reaches the API and shows in the stage preview", async () => {
  const gw = gateway();
  const { context, page } = await open(gw);
  try {
    await background(page).getByRole("button", { name: "Thư viện có sẵn" }).click();
    await page.getByRole("button", { name: "Dùng nền Hồng đào" }).click();
    await page.waitForTimeout(1500);
    console.log(JSON.stringify(gw.state.calls));
    console.log("alerts:", await page.getByRole("alert").allInnerTexts());
    console.log("bg imgs:", await previewImages(page));
    assert.ok(gw.state.calls.some((c) => c.op === "attach"));
    assert.equal(await previewImages(page), 1);
    // The stage shows the library's signed URL, not the session asset's private-bucket URL.
    await page.waitForFunction(() => {
      const img = document.querySelector("[data-stage-editor] img.livento-output-background");
      return img && img.complete && img.naturalWidth > 0;
    });
  } finally {
    await context.close();
  }
});

test("a picked built-in sticker is attached with a layout and appears as a stage object", async () => {
  const gw = gateway();
  const { context, page } = await open(gw);
  try {
    const before = await stageObjects(page).count();
    await stickers(page).getByRole("button", { name: "Thư viện có sẵn" }).click();
    await page.locator(".builtin-library-item").first().click();
    await page.waitForTimeout(1500);
    console.log(JSON.stringify(gw.state.calls));
    console.log("alerts:", await page.getByRole("alert").allInnerTexts());
    console.log("objects:", before, await stageObjects(page).count());
    assert.equal(await stageObjects(page).count(), before + 1);
    await page.waitForFunction(() => {
      const img = document.querySelector(
        '[data-stage-editor] img.livento-output-placed-media[src*="signature=1"]',
      );
      return img && img.complete && img.naturalWidth > 0;
    });
  } finally {
    await context.close();
  }
});

// A refused attach or upload used to leave only a toast: the picker closed and nothing under the
// control said the pick had not gone through.
for (const which of ["background", "sticker"]) {
  const pick = async (page) => {
    await control(page, which).getByRole("button", { name: "Thư viện có sẵn" }).click();
    await page
      .getByRole("button", { name: which === "background" ? "Dùng nền Hồng đào" : /^Dùng sticker/ })
      .first()
      .click();
  };

  test(`a refused attach of a built-in ${which} is reported under the control`, async () => {
    const gw = gateway({ attach: refused });
    const { context, page } = await open(gw);
    try {
      await pick(page);
      const note = control(page, which)
        .getByRole("alert", { name: "" })
        .filter({
          hasText: /Chưa thêm được mục này vào phiên/,
        });
      await note.waitFor({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });

  test(`the built-in ${which} picker stays open after a refused attach so it can be retried`, async () => {
    const gw = gateway({ attach: refused });
    const { context, page } = await open(gw);
    try {
      await pick(page);
      await control(page, which)
        .getByText(/Chưa thêm được mục này/)
        .waitFor({ timeout: 5000 });
      assert.ok((await control(page, which).locator(".builtin-library").count()) > 0);
    } finally {
      await context.close();
    }
  });

  test(`a refused upload of a built-in ${which} is reported under the control`, async () => {
    const gw = gateway();
    const { context, page } = await open(gw);
    try {
      await context.route("**/studio-media/uploads", (route) =>
        route.request().method() === "POST" ? refused(route) : route.fallback(),
      );
      await pick(page);
      await control(page, which)
        .getByText(/Chưa tải được mục này lên/)
        .waitFor({ timeout: 5000 });
    } finally {
      await context.close();
    }
  });
}
