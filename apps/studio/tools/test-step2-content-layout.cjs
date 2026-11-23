// Real-App browser check of "Bước 2 Nội dung" (GuidedLiveStudio step 1, StudioProjectEditor).
// Local fixtures only, no provider calls. Screenshots: STEP2_SHOT_PREFIX=before|after, STEP2_SHOT_DIR.
// Asserts: no horizontal overflow, aligned button rows, hidden (not backed) features stay hidden,
// legacy draft content still renders, touch targets >= 44px, and Tab follows the visible cards.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46241;
const origin = `http://127.0.0.1:${port}`;
const prefix = process.env.STEP2_SHOT_PREFIX || "after";
const dir =
  process.env.STEP2_SHOT_DIR || path.resolve(studio, "../../output/playwright/step2-content");
const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const params = new URL(location.href).searchParams;
const legacyMedia = params.has('media');
const state = params.get('state') || 'preparing';
const tenant = data.workspaces[0].id;
const base = {...data.streams[0], id:'s-1', tenant_id:tenant, title:'Phiên livestream thử', platform:'facebook', platform_connection_id:'conn-1', external_session_id:'facebook-live', status:state==='draft'?'draft':'preparing', metadata:{ai_host_ids:[data.aiHosts[0].id], studio_canvas_format:'landscape'}, cast:[{ai_host_id:data.aiHosts[0].id, ai_host_config_id:data.aiConfigs[0].id, avatar_catalog_id:'av-1', voice_id:'vo-1', role:'primary', position:0}]};
if (legacyMedia) base.metadata.studio_script = 'Nội dung gợi ý đã lưu từ phiên cũ.';
const pixel='data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAACAkQBADs=';
const media={id:'m1',tenant_id:tenant,type:'image',url:pixel,metadata:{file_name:'nen-cu.png'}};
const asset={id:'a1',role:'background',artifact:media,playback_config:{}};
window.fixtureCalls=[];
const names=['Áo sơ mi cotton tay dài Livento Classic','Giày sneaker trắng basic nữ đế cao','Túi đeo chéo da mềm dáng hộp nhỏ'];
const products=names.map((name,i)=>({id:'p'+i,tenant_id:tenant,name,status:'active',price_vnd:150000+i*1000,stock:5,approved_claims:25,pending_claims:0,claims:[]}));
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listAvatarCatalog:[{id:'av-1',slug:'av-1',display_name:'Trúc Ly Thử',gender:'female',language:'vi',sample_line:'Xin chào',tier:'standard',eligible:true,suggested_voice_id:'vo-1'}],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:legacyMedia?[media]:[],listSessionAssets:legacyMedia?[asset]:[],mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:products[0],listProducts:products,getSessionProducts:{session_id:'s-1',product_ids:products.map(p=>p.id),locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeSession:null,getAIRuntimeExecution:null};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.listStreams=async()=>[base];
api.getStream=async()=>base;
api.updateStream=async(_t,_i,body)=>{window.fixtureCalls.push('save');return {...base,...body}};
api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>({session_id:'s-1',status:base.status,blockers:[],evidence_source:'server_verified'});
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.step2-app-preview.html");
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

async function open(browser, query, width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 500 && console.log("HTTP", r.status(), r.url()));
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
  return { context, page, errors };
}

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
    fs.mkdirSync(dir, { recursive: true });
    browser = await chromium.launch({ headless: true });
    for (const query of ["", "?media=1", "?state=draft&media=1"]) {
      for (const width of [1280, 390]) {
        const { context, page, errors } = await open(browser, query, width, 900);
        await page
          .locator(".studio-editor")
          .waitFor({ timeout: 20000 })
          .catch(async (e) => {
            await page.screenshot({ path: path.join(dir, "debug.png") });
            console.log(errors, (await page.locator("body").innerText()).slice(0, 400));
            throw e;
          });
        await page.locator(".session-products-list li").first().waitFor();
        await page.waitForTimeout(400);
        const tag = query.replace(/\W/g, "") || "base";
        await page.screenshot({
          path: path.join(dir, `step2-${prefix}-${tag}-${width}.png`),
          fullPage: true,
        });
        const m = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const text = document.querySelector(".studio-editor").innerText;
          const wide = [...document.querySelectorAll(".studio-editor *")].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.right > vw + 1 || r.left < -1);
          });
          // The stage preview is a picture of the live frame: its text and draggable objects scale
          // with the frame and are not interface text or tap targets.
          const inPreview = (el) => el.closest("[data-stage-editor]") !== null;
          const small = [
            ...document.querySelectorAll(
              ".studio-editor button, .studio-editor summary, .studio-editor input:not([type=checkbox]):not([type=file]), .studio-editor select",
            ),
          ]
            .filter((el) => el.getBoundingClientRect().width > 0 && !inPreview(el))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.height < 44 || r.width < 44;
            })
            .map((el) =>
              (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 30),
            );
          const sizes = [
            ...document.querySelectorAll(
              ".studio-editor textarea, .studio-editor p, .studio-editor small, .studio-editor span",
            ),
          ]
            .filter(
              (el) =>
                el.getBoundingClientRect().width > 0 && el.textContent.trim() && !inPreview(el),
            )
            .map((el) => [
              parseFloat(getComputedStyle(el).fontSize),
              el.className + ":" + el.textContent.trim().slice(0, 20),
            ]);
          const tiny = sizes.filter((s) => s[0] < 12).map((s) => s[1]);
          const radios = [
            ...document.querySelectorAll(
              '.studio-editor [aria-label="Tỷ lệ màn hình"] [role=radio]',
            ),
          ].map((el) => {
            const r = el.getBoundingClientRect();
            return [Math.round(r.top), Math.round(r.height)];
          });
          const scriptCopy = (
            document.querySelector(
              ".merchant-script-review, [aria-label='Soạn kịch bản cho Người dẫn AI']",
            ) || { innerText: "" }
          ).innerText;
          return {
            overflow: document.documentElement.scrollWidth > vw + 1,
            wide: wide.slice(0, 5).map((e) => e.className || e.tagName),
            small,
            minFont: Math.min(...sizes.map((s) => s[0])),
            tiny,
            radios,
            // "Thêm ảnh" is the stage editor's own button, not the hidden media composer; "Thư viện có sẵn"
            // opens the built-in backgrounds, stickers and music, which are backed by public/library.
            hasLibrary:
              /Nhập media|Thư viện(?! có sẵn)|Thêm video|Thêm âm thanh|Nền|Âm thanh|Timeline|TỰ ĐỘNG LẶP/.test(
                text,
              ),
            hasPreview: Boolean(document.querySelector(".studio-editor-preview")),
            hasHint: /Kịch bản gợi ý/.test(text),
            scriptWords: scriptCopy.split(/\s+/).filter(Boolean).length,
            text: text.length,
          };
        });
        console.log(width, tag, JSON.stringify(m));
        if (prefix === "after") {
          assert.equal(m.overflow, false, `${width}${query}: horizontal overflow ${m.wide}`);
          assert.deepEqual(m.wide, [], `${width}${query}: elements outside viewport`);
          assert.equal(m.hasLibrary, false, "unbacked media features must stay hidden");
          assert.equal(m.hasPreview, false, "fake preview must stay hidden");
          assert.equal(m.hasHint, false, "unused script hint must stay hidden");
          assert.equal(
            m.radios.length,
            query.includes("state=draft") ? 3 : 0,
            "frame picker (Khung phát) shows portrait, landscape, square only while the session is a draft",
          );
          assert.equal(
            await page.getByText("Giọng người dẫn", { exact: true }).count(),
            0,
            "voice panel (Giọng người dẫn) is hidden in step 2",
          );
          if (width === 390) assert.deepEqual(m.small, [], "tap targets >= 44px");
          assert.ok(m.minFont >= 12, `font too small (${m.minFont}px)`);
          assert.deepEqual(errors, []);
          const controls = page.locator(
            '.studio-editor-workspace :is(button, input, select, textarea, summary):visible:not(:disabled):not([tabindex="-1"])',
          );
          const expected = await controls.evaluateAll((elements) => {
            const cardSelector =
              ".session-products-summary, .studio-script-shortcut, .studio-voice-panel, .studio-canvas-toolbar";
            const cards = [...document.querySelectorAll(cardSelector)].sort(
              (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
            );
            return cards.flatMap((card) =>
              elements.filter((el) => card.contains(el)).map(() => card.className),
            );
          });
          // With the frame picker and voice panel hidden only the product summary remains; its
          // controls (if any are enabled in this fixture) must still follow visible order.
          if (expected.length === 0) {
            await context.close();
            continue;
          }
          await controls.first().focus();
          const tabOrder = [];
          for (let i = 0; i < expected.length; i++) {
            tabOrder.push(
              await page.evaluate(
                () =>
                  document.activeElement.closest(
                    ".session-products-summary, .studio-script-shortcut, .studio-voice-panel, .studio-canvas-toolbar",
                  )?.className ?? "outside workspace cards",
              ),
            );
            if (i + 1 < expected.length) await page.keyboard.press("Tab");
          }
          assert.deepEqual(tabOrder, expected, `${width}${query}: Tab follows visible card order`);
        }
        await context.close();
      }
    }
    console.log("step2 content layout: ok");
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
