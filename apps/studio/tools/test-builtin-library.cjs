// Real-App browser check of the built-in library (public/library) in "Bước 2 Nội dung": the
// "Thư viện có sẵn" picker of the Hình nền slot, of the sticker panel and of the Nhạc nền slot. The
// picture and audio files are the real ones served from public/, fetched by the browser; only the
// API is stubbed and every call is recorded in window.fixtureCalls. Picking an item must go through
// the ordinary upload + attach, reuse an earlier upload of the same item, and refuse a duplicate.
// Run: node tools/test-builtin-library.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_BUILTIN_LIBRARY_PORT || "46261";
const origin = `http://127.0.0.1:${port}`;
const libraryFile = (relative) => path.join(studio, "public/library", relative);
const sizeOf = (relative) => fs.statSync(libraryFile(relative)).size;
// 0.1 s of silence: the stub for the audio that is already attached to a session.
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
const WIDE = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#c0392b"/></svg>').toString("base64")}`;

const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const fx = window.__fixture || {};
const tenant = data.workspaces[0].id;
let current = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform:'facebook', platform_connection_id:'conn-1', external_session_id:'facebook-live', status:fx.state==='preparing'?'preparing':'draft', metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'portrait', studio_tts_voice_profile_id:'voice-keep'}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const wide=${JSON.stringify(WIDE)};
const image=(id,name)=>({id,tenant_id:tenant,type:'image',url:wide,status:'ready',metadata:{file_name:name}});
const audio=(id,name)=>({id,tenant_id:tenant,type:'audio',url:'/__tone.wav',status:'ready',metadata:{file_name:name}});
// fx.earlier: artifacts the workspace already holds from an earlier pick of a built-in item.
const library=[image('m1','nen-cu.png'),audio('au1','nhac-1.mp3'),...(fx.earlier||[]).map((x)=>x.type==='audio'?audio(x.id,x.name):image(x.id,x.name))];
window.fixtureCalls=[]; window.fixtureFail=false;
const attachment=(id,artifactID,role,playback)=>({id,tenant_id:tenant,session_id:'s-1',artifact_id:artifactID,role,sort_order:0,playback_config:playback,artifact:library.find(x=>x.id===artifactID)});
window.fixtureAssets=(fx.attached||[]).map((a)=>attachment(a.id,a.artifact,a.role,a.playback||{autoplay:true}));
let serial=0;
const names=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao'];
const products=names.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:library,mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeSession:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listSessionAssets=async()=>[...window.fixtureAssets];
api.uploadStudioMedia=async(_t,file)=>{window.fixtureCalls.push({op:'upload',name:file.name,type:file.type,size:file.size});const id='up-'+(++serial);return file.type.startsWith('audio/')?audio(id,file.name):image(id,file.name)};
api.attachSessionAsset=async(_t,_s,artifact,role,playback)=>{window.fixtureCalls.push({op:'attach',role,artifact:artifact.id,playback});const item={id:'att-'+(++serial),tenant_id:tenant,session_id:'s-1',artifact_id:artifact.id,role,sort_order:0,playback_config:playback,artifact};window.fixtureAssets.push(item);return item};
api.updateSessionAsset=async(_t,_s,att,playback)=>{window.fixtureCalls.push({op:'update',id:att.id,playback});return {...att,playback_config:playback}};
api.detachSessionAsset=async(_t,_s,id)=>{window.fixtureCalls.push({op:'detach',id});window.fixtureAssets=window.fixtureAssets.filter(x=>x.id!==id);return true};
api.listStreams=async()=>[current];
api.getStream=async()=>current;
api.updateStream=async(_t,_i,body)=>{current={...current,...body};return current};
api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>({session_id:'s-1',status:current.status,blockers:[],evidence_source:'server_verified'});
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.builtin-library-app-preview.html");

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

async function openEditor(fixture = {}, { width = 1280, height = 1000 } = {}) {
  const touch = width < 600;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("pageerror:", error.message));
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
const allCalls = (page) => page.evaluate(() => window.fixtureCalls.map((c) => c.op));
const waitForCalls = (page, op, count = 1) =>
  page.waitForFunction(
    ([o, n]) => window.fixtureCalls.filter((c) => c.op === o).length >= n,
    [op, count],
    { timeout: 8000 },
  );
const settle = (page) => page.waitForTimeout(500);

const BUILT_IN = "Thư viện có sẵn";
const regions = {
  background: (page) => page.locator('[data-role="background"]'),
  sticker: (page) => page.getByRole("group", { name: "Ảnh và sticker trên khung" }),
  music: (page) => page.getByRole("group", { name: "Nhạc nền", exact: true }),
};

async function openBuiltIn(page, which) {
  await regions[which](page).getByRole("button", { name: BUILT_IN }).click();
}

async function pickBackground(page, title) {
  await openBuiltIn(page, "background");
  await page.getByRole("button", { name: `Dùng nền ${title}` }).click();
}

async function pickSticker(page, title) {
  await openBuiltIn(page, "sticker");
  await page.getByRole("button", { name: `Dùng sticker ${title}` }).click();
}

async function pickSong(page, title) {
  await openBuiltIn(page, "music");
  await page.getByRole("button", { name: `Dùng bài này: ${title}` }).click();
}

const alertText = (page, which) => regions[which](page).getByRole("alert").innerText();

const SKY_BEFORE = { id: "lib-sky", name: "library-sky-blue.webp" };
const SALE_BEFORE = { id: "lib-gg", name: "library-giam-gia.png" };
const JAZZ_BEFORE = { id: "lib-jazz", name: "library-chill-jazz.mp3", type: "audio" };
const MUSIC = {
  volume: 0.36,
  loop: true,
  autoplay: true,
  ducking_enabled: true,
  ducking_level: 0.28,
  fade_ms: 320,
};

// Backgrounds -------------------------------------------------------------------------------------

test("the background picker lists the 6 portrait built-in backgrounds by their Vietnamese names", async () => {
  const names = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "background");
    return page
      .getByRole("group", { name: "Hình nền có sẵn của LIVENTO" })
      .getByRole("button")
      .evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")));
  });
  assert.deepEqual(names, [
    "Dùng nền Hồng đào",
    "Dùng nền Xanh trời",
    "Dùng nền Xanh navy sân khấu",
    "Dùng nền Xanh bạc hà",
    "Dùng nền Đèn lồng đỏ vàng",
    "Dùng nền Mega Sale 12.12 nước hoa",
  ]);
});

test("every background thumbnail really loads", async () => {
  const broken = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "background");
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".builtin-library img")].every((img) => img.complete),
    );
    return page.evaluate(
      () =>
        [...document.querySelectorAll(".builtin-library img")].filter((img) => !img.naturalWidth)
          .length,
    );
  });
  assert.equal(broken, 0);
});

test("picking a background uploads a file named library-<id>.webp", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.equal(upload.name, "library-peach-bokeh.webp");
});

test("the uploaded background is typed image/webp", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.equal(upload.type, "image/webp");
});

test("the uploaded background is the real file from public/library", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.equal(upload.size, sizeOf("backgrounds/peach-bokeh.webp"));
});

test("the uploaded background is then attached with the role background", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.role, "background");
});

test("the attach carries the artifact the upload returned", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.artifact, "up-1");
});

test("the slot names the chosen background by its title, not the file name", async () => {
  const state = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "attach");
    return regions.background(page).locator(".session-backdrop-state").innerText();
  });
  assert.equal(state, "Hồng đào");
});

test("choosing a background closes the picker", async () => {
  const open = await withEditor({}, {}, async (page) => {
    await pickBackground(page, "Hồng đào");
    await waitForCalls(page, "attach");
    return page.getByRole("group", { name: "Hình nền có sẵn của LIVENTO" }).count();
  });
  assert.equal(open, 0);
});

test("a background the workspace already holds is attached without a new upload", async () => {
  const ops = await withEditor({ earlier: [SKY_BEFORE] }, {}, async (page) => {
    await pickBackground(page, "Xanh trời");
    await waitForCalls(page, "attach");
    return allCalls(page);
  });
  assert.deepEqual(ops, ["attach"]);
});

test("the reused background is the artifact the workspace already has", async () => {
  const attach = await withEditor({ earlier: [SKY_BEFORE] }, {}, async (page) => {
    await pickBackground(page, "Xanh trời");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.artifact, "lib-sky");
});

test("a background already on the session shows the friendly message", async () => {
  const text = await withEditor(
    {
      earlier: [SKY_BEFORE],
      attached: [{ id: "att-bg", artifact: "lib-sky", role: "background" }],
    },
    {},
    async (page) => {
      await pickBackground(page, "Xanh trời");
      return alertText(page, "background");
    },
  );
  assert.match(text, /Mục này đã có trong phiên/);
});

test("a background already on the session makes no API call", async () => {
  const ops = await withEditor(
    {
      earlier: [SKY_BEFORE],
      attached: [{ id: "att-bg", artifact: "lib-sky", role: "background" }],
    },
    {},
    async (page) => {
      await pickBackground(page, "Xanh trời");
      await settle(page);
      return allCalls(page);
    },
  );
  assert.deepEqual(ops, []);
});

test("the background in use is shown as pressed in the picker", async () => {
  const pressed = await withEditor(
    {
      earlier: [SKY_BEFORE],
      attached: [{ id: "att-bg", artifact: "lib-sky", role: "background" }],
    },
    {},
    async (page) => {
      await openBuiltIn(page, "background");
      return page.getByRole("button", { name: "Dùng nền Xanh trời" }).getAttribute("aria-pressed");
    },
  );
  assert.equal(pressed, "true");
});

test("choosing another background attaches it then detaches the old one", async () => {
  const ops = await withEditor(
    {
      earlier: [SKY_BEFORE],
      attached: [{ id: "att-bg", artifact: "lib-sky", role: "background" }],
    },
    {},
    async (page) => {
      await pickBackground(page, "Hồng đào");
      await waitForCalls(page, "detach");
      return page.evaluate(() => window.fixtureCalls.map((c) => c.op));
    },
  );
  assert.deepEqual(ops, ["upload", "attach", "detach"]);
});

test("a background that cannot be fetched shows a plain message", async () => {
  const text = await withEditor({}, {}, async (page, context) => {
    await context.route("**/library/backgrounds/sky-blue.webp", (r) => r.abort());
    await pickBackground(page, "Xanh trời");
    return alertText(page, "background");
  });
  assert.match(text, /Không tải được mục này từ thư viện/);
});

test("a background that cannot be fetched is not uploaded", async () => {
  const ops = await withEditor({}, {}, async (page, context) => {
    await context.route("**/library/backgrounds/sky-blue.webp", (r) => r.abort());
    await pickBackground(page, "Xanh trời");
    await settle(page);
    return allCalls(page);
  });
  assert.deepEqual(ops, []);
});

test("a missing file answered with the app page is not uploaded", async () => {
  const ops = await withEditor({}, {}, async (page, context) => {
    await context.route("**/library/backgrounds/sky-blue.webp", (r) =>
      r.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" }),
    );
    await pickBackground(page, "Xanh trời");
    await settle(page);
    return allCalls(page);
  });
  assert.deepEqual(ops, []);
});

test("a thumbnail can be chosen with the keyboard", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "background");
    await page.getByRole("button", { name: "Dùng nền Xanh trời" }).focus();
    await page.keyboard.press("Enter");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.role, "background");
});

test("the Lớp phủ slot lists the portrait built-in overlays", async () => {
  const names = await withEditor({}, {}, async (page) => {
    const slot = page.locator('[data-role="overlay"]');
    await slot.getByRole("button", { name: BUILT_IN }).click();
    return slot
      .getByRole("group", { name: "Lớp phủ có sẵn của LIVENTO" })
      .getByRole("button")
      .evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")));
  });
  assert.deepEqual(names, ["Dùng lớp phủ Kệ nước hoa", "Dùng lớp phủ Quầy quà Noel"]);
});

test("opening the workspace library closes the built-in one", async () => {
  const open = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "background");
    await regions.background(page).getByRole("button", { name: "Chọn từ thư viện" }).click();
    return page.getByRole("group", { name: "Hình nền có sẵn của LIVENTO" }).count();
  });
  assert.equal(open, 0);
});

// Stickers -----------------------------------------------------------------------------------------

test("the sticker picker lists the 8 built-in stickers", async () => {
  const count = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "sticker");
    return page
      .getByRole("group", { name: "Sticker có sẵn của LIVENTO" })
      .getByRole("button")
      .count();
  });
  assert.equal(count, 8);
});

test("every sticker thumbnail really loads", async () => {
  const broken = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "sticker");
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".builtin-library img")].every((img) => img.complete),
    );
    return page.evaluate(
      () =>
        [...document.querySelectorAll(".builtin-library img")].filter((img) => !img.naturalWidth)
          .length,
    );
  });
  assert.equal(broken, 0);
});

test("picking a sticker uploads library-giam-gia.png as image/png", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickSticker(page, "Giảm giá");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.deepEqual([upload.name, upload.type], ["library-giam-gia.png", "image/png"]);
});

test("the uploaded sticker is the real file from public/library", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickSticker(page, "Giảm giá");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.equal(upload.size, sizeOf("stickers/giam-gia.png"));
});

test("a built-in sticker is attached as an overlay", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await pickSticker(page, "Giảm giá");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.role, "overlay");
});

test("a built-in sticker starts like any new sticker", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await pickSticker(page, "Giảm giá");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.deepEqual(attach.playback.layout, {
    kind: "sticker",
    x_pct: 50,
    y_pct: 50,
    w_pct: 30,
    rotation_deg: 0,
    z: 40,
  });
});

test("a built-in sticker is added as a sticker even when Thêm ảnh was chosen last", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await page.getByRole("button", { name: "Thêm ảnh" }).click();
    await pickSticker(page, "Hot");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.playback.layout.kind, "sticker");
});

test("a sticker that was just added is selected in the editor", async () => {
  const pressed = await withEditor({}, {}, async (page) => {
    await pickSticker(page, "Giảm giá");
    await waitForCalls(page, "attach");
    return page
      .locator(".stage-toolbar-objects")
      .getByRole("button", { name: "Sticker 1" })
      .getAttribute("aria-pressed");
  });
  assert.equal(pressed, "true");
});

test("a sticker already on the session shows the existing duplicate message", async () => {
  const text = await withEditor(
    {
      earlier: [SALE_BEFORE],
      attached: [
        {
          id: "att-s1",
          artifact: "lib-gg",
          role: "overlay",
          playback: {
            autoplay: true,
            layout: { kind: "sticker", x_pct: 50, y_pct: 50, w_pct: 30, rotation_deg: 0, z: 40 },
          },
        },
      ],
    },
    {},
    async (page) => {
      await pickSticker(page, "Giảm giá");
      return alertText(page, "sticker");
    },
  );
  assert.match(text, /Ảnh này đã có trong phiên/);
});

test("a sticker already on the session is not attached again", async () => {
  const ops = await withEditor(
    {
      earlier: [SALE_BEFORE],
      attached: [
        {
          id: "att-s1",
          artifact: "lib-gg",
          role: "overlay",
          playback: {
            autoplay: true,
            layout: { kind: "sticker", x_pct: 50, y_pct: 50, w_pct: 30, rotation_deg: 0, z: 40 },
          },
        },
      ],
    },
    {},
    async (page) => {
      await pickSticker(page, "Giảm giá");
      await settle(page);
      return allCalls(page);
    },
  );
  assert.deepEqual(ops, []);
});

test("a sticker the workspace already holds is attached without a new upload", async () => {
  const ops = await withEditor({ earlier: [SALE_BEFORE] }, {}, async (page) => {
    await pickSticker(page, "Giảm giá");
    await waitForCalls(page, "attach");
    return allCalls(page);
  });
  assert.deepEqual(ops, ["attach"]);
});

test("a sticker already on the session is shown as pressed in the picker", async () => {
  const pressed = await withEditor(
    {
      earlier: [SALE_BEFORE],
      attached: [
        { id: "att-s1", artifact: "lib-gg", role: "overlay", playback: { autoplay: true } },
      ],
    },
    {},
    async (page) => {
      await openBuiltIn(page, "sticker");
      return page
        .getByRole("button", { name: "Dùng sticker Giảm giá" })
        .getAttribute("aria-pressed");
    },
  );
  assert.equal(pressed, "true");
});

// Music --------------------------------------------------------------------------------------------

test("the music picker lists the 4 songs with mood, length and credit", async () => {
  const rows = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    return page
      .locator(".builtin-music-text")
      .evaluateAll((nodes) => nodes.map((n) => n.innerText.replace(/\s+/g, " ")));
  });
  assert.deepEqual(rows, [
    "Nhạc nền nhẹ Nhẹ nhàng · 1:22 · Pro Sensory (Alex McCulloch), CC0",
    "Giai điệu êm Nhẹ nhàng · 4:09 · pmiller, CC0",
    "Chill jazz Jazz · 1:45 · Pro Sensory (Alex McCulloch), CC0",
    "Jazz ngẫu hứng Jazz · 2:12 · Pro Sensory (Alex McCulloch), CC0",
  ]);
});

test("picking a song uploads library-chill-jazz.mp3 as audio/mpeg", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickSong(page, "Chill jazz");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.deepEqual([upload.name, upload.type], ["library-chill-jazz.mp3", "audio/mpeg"]);
});

test("the uploaded song is the real file from public/library", async () => {
  const upload = await withEditor({}, {}, async (page) => {
    await pickSong(page, "Chill jazz");
    await waitForCalls(page, "upload");
    return (await calls(page, "upload"))[0];
  });
  assert.equal(upload.size, sizeOf("music/chill-jazz.mp3"));
});

test("a built-in song is attached as an audio_track", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await pickSong(page, "Chill jazz");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.role, "audio_track");
});

test("a built-in song starts at volume 0.36 with ducking to 0.28", async () => {
  const attach = await withEditor({}, {}, async (page) => {
    await pickSong(page, "Chill jazz");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.deepEqual(attach.playback, MUSIC);
});

test("the music slot names the chosen song by its title", async () => {
  const state = await withEditor({}, {}, async (page) => {
    await pickSong(page, "Chill jazz");
    await waitForCalls(page, "attach");
    return regions.music(page).locator(".session-backdrop-state").innerText();
  });
  assert.equal(state, "Chill jazz");
});

test("a song the workspace already holds is attached without a new upload", async () => {
  const ops = await withEditor({ earlier: [JAZZ_BEFORE] }, {}, async (page) => {
    await pickSong(page, "Chill jazz");
    await waitForCalls(page, "attach");
    return allCalls(page);
  });
  assert.deepEqual(ops, ["attach"]);
});

test("a song already on the session shows the friendly message", async () => {
  const text = await withEditor(
    {
      earlier: [JAZZ_BEFORE],
      attached: [{ id: "att-m", artifact: "lib-jazz", role: "audio_track", playback: MUSIC }],
    },
    {},
    async (page) => {
      await pickSong(page, "Chill jazz");
      return alertText(page, "music");
    },
  );
  assert.match(text, /Mục này đã có trong phiên/);
});

test("choosing another song attaches it then detaches the old one", async () => {
  const ops = await withEditor(
    {
      earlier: [JAZZ_BEFORE],
      attached: [{ id: "att-m", artifact: "lib-jazz", role: "audio_track", playback: MUSIC }],
    },
    {},
    async (page) => {
      await pickSong(page, "Nhạc nền nhẹ");
      await waitForCalls(page, "detach");
      return allCalls(page);
    },
  );
  assert.deepEqual(ops, ["upload", "attach", "detach"]);
});

const playButton = (page, title) => page.getByRole("button", { name: `Nghe thử ${title}` });
const previewAudio = (page) => page.locator(".builtin-music-audio");
const isPlaying = (page) => previewAudio(page).evaluate((el) => !el.paused);

test("the preview plays the real mp3 from the library", async () => {
  const src = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.waitForFunction(() => !document.querySelector(".builtin-music-audio").paused);
    return previewAudio(page).evaluate((el) => el.getAttribute("src"));
  });
  assert.equal(src, "/library/music/chill-jazz.mp3");
});

test("the playing preview shows its button as pressed", async () => {
  const pressed = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    return page
      .getByRole("button", { name: "Dừng nghe thử Chill jazz" })
      .getAttribute("aria-pressed");
  });
  assert.equal(pressed, "true");
});

test("the preview plays at the starting volume of the slider", async () => {
  const volume = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.waitForFunction(() => !document.querySelector(".builtin-music-audio").paused);
    return previewAudio(page).evaluate((el) => el.volume);
  });
  assert.equal(volume, 0.6);
});

test("listening makes no upload and no attach", async () => {
  const ops = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.waitForFunction(() => !document.querySelector(".builtin-music-audio").paused);
    return allCalls(page);
  });
  assert.deepEqual(ops, []);
});

test("pressing the same preview again stops it", async () => {
  const playing = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.getByRole("button", { name: "Dừng nghe thử Chill jazz" }).click();
    return isPlaying(page);
  });
  assert.equal(playing, false);
});

test("starting another preview stops the first one's button", async () => {
  const pressed = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.getByRole("button", { name: "Dừng nghe thử Chill jazz" }).waitFor();
    await playButton(page, "Jazz ngẫu hứng").click();
    await page.getByRole("button", { name: "Dừng nghe thử Jazz ngẫu hứng" }).waitFor();
    return playButton(page, "Chill jazz").getAttribute("aria-pressed");
  });
  assert.equal(pressed, "false");
});

test("starting another preview switches the one audio to the new song", async () => {
  const src = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.getByRole("button", { name: "Dừng nghe thử Chill jazz" }).waitFor();
    await playButton(page, "Jazz ngẫu hứng").click();
    await page.getByRole("button", { name: "Dừng nghe thử Jazz ngẫu hứng" }).waitFor();
    return previewAudio(page).evaluate((el) => el.getAttribute("src"));
  });
  assert.equal(src, "/library/music/jazz-improv-looped.mp3");
});

test("choosing a song that is already in use still stops the preview", async () => {
  const stopped = await withEditor(
    {
      earlier: [JAZZ_BEFORE],
      attached: [{ id: "att-m", artifact: "lib-jazz", role: "audio_track", playback: MUSIC }],
    },
    {},
    async (page) => {
      await openBuiltIn(page, "music");
      await playButton(page, "Chill jazz").click();
      await page.waitForFunction(() => !document.querySelector(".builtin-music-audio").paused);
      await page.getByRole("button", { name: "Dùng bài này: Chill jazz" }).click();
      await alertText(page, "music");
      return previewAudio(page).evaluate((el) => el.paused);
    },
  );
  assert.equal(stopped, true);
});

test("closing the picker stops the preview", async () => {
  const stopped = await withEditor({}, {}, async (page) => {
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    await page.waitForFunction(() => !document.querySelector(".builtin-music-audio").paused);
    const audio = await previewAudio(page).elementHandle();
    await openBuiltIn(page, "music");
    return audio.evaluate((el) => el.paused);
  });
  assert.equal(stopped, true);
});

test("a song whose file is missing says it cannot be previewed", async () => {
  const text = await withEditor({}, {}, async (page, context) => {
    await context.route("**/library/music/chill-jazz.mp3", (r) =>
      r.fulfill({ status: 404, body: "" }),
    );
    await openBuiltIn(page, "music");
    await playButton(page, "Chill jazz").click();
    return alertText(page, "music");
  });
  assert.match(text, /Không phát thử được bài nhạc này/);
});

// Read-only and phone ------------------------------------------------------------------------------------

test("past draft no built-in library is offered", async () => {
  const count = await withEditor({ state: "preparing" }, {}, (page) =>
    page.getByRole("button", { name: BUILT_IN }).count(),
  );
  assert.equal(count, 0);
});

const PHONE = { width: 390, height: 844 };

async function openAllOnPhone(fixture, fn) {
  return withEditor(fixture, PHONE, async (page) => {
    for (const which of ["background", "sticker", "music"]) await openBuiltIn(page, which);
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".builtin-library img")].every((img) => img.complete),
    );
    return fn(page);
  });
}

test("the three open pickers do not widen the page on a phone", async () => {
  const overflow = await openAllOnPhone({}, (page) =>
    page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    ),
  );
  assert.equal(overflow, false);
});

test("no picker element sticks out of the phone screen", async () => {
  const outside = await openAllOnPhone({}, (page) =>
    page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      return [...document.querySelectorAll(".builtin-library, .builtin-library *")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > vw + 1 || r.left < -1);
        })
        .map((el) => el.className || el.tagName);
    }),
  );
  assert.deepEqual(outside, []);
});

test("every button of the open pickers is at least 44px on a phone", async () => {
  const small = await openAllOnPhone({}, (page) =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".builtin-library button, .session-backdrop button, .session-object-editor button",
        ),
      ]
        .filter((el) => el.getBoundingClientRect().width > 0)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height < 43.5 || r.width < 43.5;
        })
        .map((el) => el.getAttribute("aria-label") || el.textContent.trim()),
    ),
  );
  assert.deepEqual(small, []);
});

test("no text in the open pickers is under 12px on a phone", async () => {
  const tiny = await openAllOnPhone({}, (page) =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".builtin-library small, .builtin-library strong, .builtin-library-title, .builtin-library button",
        ),
      ]
        .filter((el) => el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12)
        .map((el) => el.textContent.trim().slice(0, 20)),
    ),
  );
  assert.deepEqual(tiny, []);
});

test("a background can be picked on a phone", async () => {
  const attach = await withEditor({}, PHONE, async (page) => {
    await pickBackground(page, "Xanh bạc hà");
    await waitForCalls(page, "attach");
    return (await calls(page, "attach"))[0];
  });
  assert.equal(attach.role, "background");
});
