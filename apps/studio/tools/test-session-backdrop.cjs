// Real-App browser check of "Hình nền và lớp phủ" in "Bước 2 Nội dung" (SessionBackdropSlots).
// Local fixtures only, no provider calls: the media API is stubbed and every call is recorded in
// window.fixtureCalls. Asserts both slots render, upload/library pick attach with the roles
// `background` / `overlay`, replacing detaches the old attachment after attaching the new one,
// remove detaches, a wrong file type is refused, read-only sessions only preview, and phone layout.
// Run: node tools/test-session-backdrop.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46251;
const origin = `http://127.0.0.1:${port}`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const params = new URL(location.href).searchParams;
const state = params.get('state') || 'draft';
const tenant = data.workspaces[0].id;
const base = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform:'facebook', platform_connection_id:'conn-1', external_session_id:'facebook-live', status:state==='draft'?'draft':'preparing', metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'portrait'}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
const pixel='data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAACAkQBADs=';
const image=(id,name)=>({id,tenant_id:tenant,type:'image',url:pixel,status:'ready',metadata:{file_name:name}});
const library=[image('m1','nen-cu.png'),image('m2','khung-ban.png'),{id:'v1',tenant_id:tenant,type:'video',url:pixel,status:'ready',metadata:{file_name:'clip.mp4'}},{id:'au1',tenant_id:tenant,type:'audio',url:pixel,status:'ready',metadata:{file_name:'nhac.mp3'}}];
window.fixtureCalls=[];
window.fixtureAssets=params.has('legacy')?[{id:'a-old',tenant_id:tenant,session_id:'s-1',artifact_id:'m1',role:'background',sort_order:0,playback_config:{},artifact:library[0]}]:[];
let serial=0;
const names=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao'];
const products=names.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:library,mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeSession:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listSessionAssets=async()=>[...window.fixtureAssets];
api.uploadStudioMedia=async(_t,file)=>{window.fixtureCalls.push('upload:'+file.name);return image('up-'+(++serial),file.name)};
api.attachSessionAsset=async(_t,_s,artifact,role)=>{window.fixtureCalls.push('attach:'+role+':'+artifact.id);const item={id:'att-'+(++serial),tenant_id:tenant,session_id:'s-1',artifact_id:artifact.id,role,sort_order:0,playback_config:{},artifact};window.fixtureAssets.push(item);return item};
api.detachSessionAsset=async(_t,_s,id)=>{window.fixtureCalls.push('detach:'+id);window.fixtureAssets=window.fixtureAssets.filter(x=>x.id!==id);return true};
api.listStreams=async()=>[base];
api.getStream=async()=>base;
api.updateStream=async(_t,_i,body)=>({...base,...body});
api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>({session_id:'s-1',status:base.status,blockers:[],evidence_source:'server_verified'});
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.backdrop-app-preview.html");
fs.writeFileSync(htmlFile, appHtml);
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
  { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
server.stdout.on("data", (c) => (output += c));
server.stderr.on("data", (c) => (output += c));

async function open(browser, query, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("**/*", async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== origin) return r.abort();
    if (url.pathname === "/studio")
      return r.fulfill({
        response: await r.fetch({ url: origin + "/tools/" + path.basename(htmlFile) }),
      });
    if (url.pathname.startsWith("/api/"))
      return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return r.continue();
  });
  await context.addInitScript(() => sessionStorage.setItem("livento.studio.open-session", "s-1"));
  await page.goto(origin + "/studio" + query);
  await page.locator(".studio-editor").waitFor({ timeout: 20000 });
  await page.locator(".session-products-list li").first().waitFor();
  return { context, page, errors };
}

const calls = (page) => page.evaluate(() => window.fixtureCalls);
const waitCalls = (page, count) =>
  page.waitForFunction((n) => window.fixtureCalls.length >= n, count, { timeout: 8000 });
const slot = (page, role) => page.locator(`.session-backdrop-slot[data-role="${role}"]`);

(async () => {
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 200 && !ready; i++) {
      if (server.exitCode !== null) throw new Error(output);
      try {
        ready = (await fetch(origin)).ok;
      } catch {}
      if (!ready) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, output);
    fs.mkdirSync(path.join(studio, "test-results"), { recursive: true });
    browser = await chromium.launch({ headless: true });

    // Layout: both slots, no overflow, 44px touch targets and 12px text on a phone and a desktop.
    for (const width of [1280, 390]) {
      const { context, page, errors } = await open(browser, "?state=draft", width);
      await page.locator(".session-backdrop").waitFor();
      const text = await page.locator(".session-backdrop").innerText();
      assert.match(text, /Hình nền và lớp phủ/);
      assert.match(text, /Ảnh nằm phía sau người dẫn, nên dùng ảnh dọc 9:16/);
      assert.match(text, /Ảnh PNG nền trong suốt.*phía trước người dẫn/);
      assert.equal(await slot(page, "background").count(), 1);
      assert.equal(await slot(page, "overlay").count(), 1);
      await slot(page, "background").getByRole("button", { name: "Chọn từ thư viện" }).click();
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const root = document.querySelector(".session-backdrop");
        const small = [...root.querySelectorAll("button")]
          .filter((el) => el.getBoundingClientRect().width > 0)
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.height < 44 || r.width < 44;
          })
          .map((el) => (el.textContent || el.getAttribute("aria-label")).trim());
        const tiny = [...root.querySelectorAll("small, strong, button")]
          .filter((el) => el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12)
          .map((el) => el.textContent.trim().slice(0, 20));
        return {
          overflow: document.documentElement.scrollWidth > vw + 1,
          outside: [...root.querySelectorAll("*")]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && (r.right > vw + 1 || r.left < -1);
            })
            .map((el) => el.className || el.tagName),
          small,
          tiny,
        };
      });
      assert.equal(m.overflow, false, `${width}: horizontal overflow`);
      assert.deepEqual(m.outside, [], `${width}: elements outside viewport`);
      assert.deepEqual(m.small, [], `${width}: tap targets >= 44px`);
      assert.deepEqual(m.tiny, [], `${width}: text >= 12px`);
      assert.deepEqual(errors, []);
      await page.screenshot({
        path: path.join(studio, `test-results/backdrop-${width}.png`),
        fullPage: true,
      });
      await context.close();
    }

    // Flow at phone width: upload, library pick, replace, remove, refused file.
    {
      const { context, page, errors } = await open(browser, "?state=draft", 390);
      const background = slot(page, "background");
      const overlay = slot(page, "overlay");
      assert.match(await background.innerText(), /Chưa có hình nền/);
      assert.match(await overlay.innerText(), /Chưa có lớp phủ/);

      await background
        .locator("input[type=file]")
        .setInputFiles({ name: "nen-moi.png", mimeType: "image/png", buffer: PNG });
      await waitCalls(page, 2);
      assert.deepEqual(await calls(page), ["upload:nen-moi.png", "attach:background:up-1"]);
      await background.locator(".session-backdrop-preview img").waitFor();
      assert.match(await background.innerText(), /nen-moi\.png/);

      // Library picker lists images only (the 2 fixture images plus the one just uploaded, no
      // video/audio), then attaches as overlay.
      await overlay.getByRole("button", { name: "Chọn từ thư viện" }).click();
      const picker = overlay.locator(".session-backdrop-picker button");
      assert.equal(await picker.count(), 3);
      await overlay.getByRole("button", { name: "Dùng nen-cu.png" }).click();
      await waitCalls(page, 3);
      assert.equal((await calls(page))[2], "attach:overlay:m1");
      await overlay.locator(".session-backdrop-preview img").waitFor();

      // Replacing the background attaches the new image first, then detaches the old attachment.
      await background.getByRole("button", { name: "Chọn từ thư viện" }).click();
      await background.getByRole("button", { name: "Dùng khung-ban.png" }).click();
      await waitCalls(page, 5);
      assert.deepEqual((await calls(page)).slice(3), ["attach:background:m2", "detach:att-2"]);
      assert.equal(
        await page.evaluate(
          () => window.fixtureAssets.filter((a) => a.role === "background").length,
        ),
        1,
        "exactly one background attachment",
      );

      // Remove the overlay.
      await overlay.getByRole("button", { name: "Gỡ lớp phủ" }).click();
      await waitCalls(page, 6);
      assert.match((await calls(page))[5], /^detach:att-\d+$/);
      await overlay.getByText("Chưa có lớp phủ.").waitFor();
      assert.equal(await overlay.getByRole("button", { name: "Gỡ lớp phủ" }).count(), 0);

      // A GIF is refused on the page: no upload, a plain message.
      const before = (await calls(page)).length;
      await overlay
        .locator("input[type=file]")
        .setInputFiles({ name: "chuyen-dong.gif", mimeType: "image/gif", buffer: PNG });
      await overlay.getByRole("alert").waitFor();
      assert.match(await overlay.getByRole("alert").innerText(), /Chỉ nhận ảnh JPG, PNG hoặc WebP/);
      assert.equal((await calls(page)).length, before, "refused file makes no API call");
      assert.deepEqual(errors, []);
      await context.close();
    }

    // Old session that already has a background: the slot shows it (draft) and can clear it.
    {
      const { context, page, errors } = await open(browser, "?state=draft&legacy=1", 1280);
      const background = slot(page, "background");
      await background.locator(".session-backdrop-preview img").waitFor();
      assert.match(await background.innerText(), /nen-cu\.png/);
      await background.getByRole("button", { name: "Gỡ hình nền" }).click();
      await waitCalls(page, 1);
      assert.deepEqual(await calls(page), ["detach:a-old"]);
      assert.deepEqual(errors, []);
      await context.close();
    }

    // Not editable (preparing): an existing background is previewed read-only, an empty session has no section.
    {
      const { context, page } = await open(browser, "?state=preparing&legacy=1", 1280);
      const background = slot(page, "background");
      await background.locator(".session-backdrop-preview img").waitFor();
      assert.equal(await page.locator(".session-backdrop-actions").count(), 0, "no controls");
      await context.close();
      const empty = await open(browser, "?state=preparing", 1280);
      assert.equal(await empty.page.locator(".session-backdrop").count(), 0);
      await empty.context.close();
    }
    console.log("session backdrop: ok");
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
