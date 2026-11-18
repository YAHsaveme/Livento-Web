// Browser regression of the real App, with local API fixtures and delayed preparation reads.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46191";
const html = `<!doctype html><html lang="vi"><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('/src/styles.scss'); await import('/src/studio-experience.scss');
await import('/src/components/studio/guided-studio.scss');
const draft = new URL(location.href).searchParams.has('draft');
const failure = new URL(location.href).searchParams.get('failure');
const tenant = data.workspaces[0].id;
const stream = {...data.streams[0], id:'recovered-session', tenant_id:tenant, platform:'facebook', platform_connection_id:'conn-1', external_session_id:'facebook-live', status:draft?'preparing':'ready', metadata:{ai_host_ids:[data.aiHosts[0].id]}};
const preparation = {id:'saved-set',product_ids:['P'],merchant_scope:{tenant_id:tenant,business_session_id:stream.id,fact_source:'approved-catalog',product_facts_version:'facts1',promotion_version:'promotion1'},items:{P:{state:draft?'DRAFT':'APPROVED',approved_version_id:draft?'':'v1',current_version_id:'v1',current_version:{id:'v1',display_text:'Script đã tạo từ trước',spoken_text:'Script đã tạo từ trước'}}}};
const runtime = {id:'gen1',tenant_id:tenant,stream_session_id:stream.id,ai_session_id:'rt1',status:'active',metadata:{execution_generation:'gen1',merchant_binding:{generation:'gen1',runtime_session_id:'rt1',script_set_id:preparation.id,approved_versions:{P:'v1'}}}};
if(failure) {stream.status='failed';stream.failure_reason='execution_failed:runtime_error';runtime.status='failed';runtime.metadata.execution_contract='p0.execution.v1'};
window.fixtureCalls=[];
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listStreams:[stream],listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},getAIRuntimeSession:runtime,listAIRuntimeAvatars:[],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:[],listSessionAssets:[],mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getStream:stream,getProduct:{name:'Sản phẩm',price_vnd:100000,claims:[]},getMerchantScriptGeneration:{status:'succeeded',products:[]},getFacebookLiveBinding:{state:'bound',external_session_id:stream.external_session_id},getStreamReadiness:{session_id:stream.id,status:stream.status,preparation_mode:'merchant_preparation_required',dependency_ready:true,runtime:{status:'active',merchant_binding_verified:!draft},platform:{platform:'facebook',live_bound:true,live_binding_state:'bound'},media_ready:false,viewer_ready:false,blockers:[],evidence_source:'server_verified'}};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
api.getMerchantPreparation=async()=>{window.fixtureCalls.push('read-script');await new Promise(r=>setTimeout(r,500));return preparation};
api.getAIRuntimeExecution=async()=>{window.fixtureCalls.push('read-execution');if(failure==='ttl-delayed'&&window.fixtureCalls.filter(x=>x==='read-execution').length<9)return {state:{tenant_id:tenant,business_session_id:stream.id,runtime_session_id:'rt1',generation:'gen1',sequence:3,phase:'failed',runtime_ready:true,first_ai_broadcast:false},capabilities:{},opening_media:null};throw new Error(failure?.startsWith('ttl')?'AI runtime returned HTTP 404: RUNTIME_READY_TTL_EXPIRED: Phiên chuẩn bị hết thời gian chờ lên sóng':failure==='credit'?'AI runtime returned HTTP 502: LEMONSLICE_CREDIT_EXHAUSTED: LemonSlice hết credit':'unknown_session')};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
let output = "";
const preview = path.join(studio, "tools/.session-recovery-preview.html");
fs.writeFileSync(preview, html);
const server = spawn(
  process.execPath,
  [
    path.join(studio, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46191",
    "--strictPort",
  ],
  { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
server.stdout.on("data", (chunk) => (output += chunk));
server.stderr.on("data", (chunk) => (output += chunk));
(async () => {
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error(output);
      try {
        if ((await fetch(origin)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(ready, output);
    browser = await chromium.launch({ headless: true });
    for (const width of [1440, 390])
      for (const draft of [false, true]) {
        const context = await browser.newContext({ viewport: { width, height: 1000 } });
        const page = await context.newPage();
        const errors = [];
        const forbidden = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await context.route("**/*", async (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== origin) {
            forbidden.push(url.origin);
            return route.abort();
          }
          if (url.pathname === "/studio")
            return route.fulfill({
              response: await route.fetch({
                url: origin + "/tools/.session-recovery-preview.html",
              }),
            });
          if (url.pathname.startsWith("/api/"))
            return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
          return route.continue();
        });
        await context.addInitScript(() => {
          sessionStorage.setItem("livento.studio.open-session", "recovered-session");
        });
        await page.goto(origin + "/studio" + (draft ? "?draft=1" : ""));
        const rail = page.getByRole("navigation", { name: "Các bước chuẩn bị livestream" });
        await rail
          .getByText(draft ? "Bước 2 / 3" : "Bước 3 / 3", { exact: true })
          .waitFor({ timeout: 10000 })
          .catch(async (error) => {
            console.error(await page.locator("body").innerText(), errors);
            throw error;
          });
        if (!draft)
          await rail.getByRole("button", { name: "Nội dung, đã hoàn thành", exact: true }).click();
        const script = page.locator(".merchant-script textarea").first();
        await script.waitFor();
        await page.waitForFunction(
          () =>
            document.querySelector(".merchant-script textarea")?.value === "Script đã tạo từ trước",
        );
        if (draft) {
          await script.fill("Bản nháp chưa lưu của Anh");
          await page.reload();
          await page.waitForFunction(
            () =>
              document.querySelector(".merchant-script textarea")?.value ===
              "Bản nháp chưa lưu của Anh",
          );
        } else {
          await page.reload();
          await rail.getByText("Bước 3 / 3", { exact: true }).waitFor();
          // Opening the same saved ready project from the launcher must also restore the final step.
          await page.getByRole("button", { name: "Danh sách phiên", exact: true }).click();
          await page.locator(".studio-project-card-main").first().click();
          await rail.getByText("Bước 3 / 3", { exact: true }).waitFor();
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(forbidden, []);
        assert.ok((await page.evaluate(() => window.fixtureCalls)).includes("read-script"));
        const dir = path.resolve(studio, "../../output/playwright/session-recovery");
        fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({
          path: path.join(dir, (draft ? "draft" : "ready") + "-" + width + ".png"),
          fullPage: true,
        });
        await context.close();
      }
    for (const failure of ["ttl", "ttl-delayed", "credit", "unknown"]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 1000 } });
      const page = await context.newPage();
      const errors = [];
      if (failure === "ttl-delayed") await page.clock.install();
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/studio")
          return route.fulfill({
            response: await route.fetch({ url: origin + "/tools/.session-recovery-preview.html" }),
          });
        if (url.pathname.startsWith("/api/"))
          return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
        return route.continue();
      });
      await page.goto(origin + "/studio?failure=" + failure);
      await page.waitForFunction(() => window.fixtureCalls?.includes("read-execution"));
      if (failure === "ttl-delayed") {
        for (let n = 0; n < 8; n++) {
          await page.clock.fastForward(10_000);
          await page.waitForFunction(
            (count) => window.fixtureCalls.filter((x) => x === "read-execution").length >= count,
            n + 2,
          );
        }
      }
      if (failure.startsWith("ttl")) {
        await page
          .getByRole("alert")
          .filter({ hasText: "Phiên chuẩn bị đã hết hạn sau 10 phút không lên sóng" })
          .waitFor();
      } else if (failure === "credit") {
        await page
          .getByRole("alert")
          .filter({ hasText: "Nhà cung cấp avatar đã hết hạn mức" })
          .waitFor();
      } else {
        assert.equal(
          await page
            .getByText(/Phiên chuẩn bị đã hết hạn sau 10 phút|Nhà cung cấp avatar đã hết hạn mức/)
            .count(),
          0,
        );
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log(
      "PASS: real App restores delayed ready/script snapshots, reopen and unsaved drafts at desktop/mobile widths; no provider calls.",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
    fs.unlinkSync(preview);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
