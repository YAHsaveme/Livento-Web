// Browser regression of the real App for live re-entry: Page labels, the "Đang live ... Vào phòng live"
// banner on every module, F5 inside a live room, and the parallel-session warning.
// Screenshots go to SHOTS (default: output/playwright/live-reentry) as live-reentry-<name>-<width>.png.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46193";
const shots = process.env.SHOTS || path.resolve(studio, "../../output/playwright/live-reentry");
const html = `<!doctype html><html lang="vi"><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const tenant = data.workspaces[0].id;
const title = 'Phiên livestream 11/11';
const base = {...data.streams[0], tenant_id: tenant, platform: 'facebook', title, metadata: {ai_host_ids: [data.aiHosts[0].id]}};
const A = {...base, id: 'live-a-0001', status: 'live', platform_connection_id: 'conn-a', platform_account_id: 'page-a-1111', actual_start_at: '2026-11-11T07:05:00Z', created_at: '2026-11-11T06:50:00Z', external_session_id: 'fb-a'};
const B = {...base, id: 'draft-b-0002', status: 'draft', platform_connection_id: 'conn-b', platform_account_id: 'page-b-2222', created_at: '2026-11-11T08:20:00Z'};
const params = new URL(location.href).searchParams;
const list = params.has('plain') ? [A, B] : [A, B];
window.fixtureCalls = [];
window.connectionsFail = params.has('noNames');
window.listFail = false;
for (const name of Object.keys(api)) if (typeof api[name] === 'function') api[name] = async () => { throw new Error('Unconfigured fixture: ' + name) };
const runtime = {id:'gen1',tenant_id:tenant,stream_session_id:A.id,ai_session_id:'rt1',status:'active',metadata:{}};
const mocks = {listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},getAIRuntimeSession:runtime,listAIRuntimeAvatars:[],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:[],listSessionAssets:[],mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getFacebookLiveBinding:{state:'bound',external_session_id:'fb-a'}};
for (const [name, result] of Object.entries(mocks)) api[name] = async () => result;
api.listStreams = async (t) => { window.fixtureCalls.push('list:' + t); if (t !== tenant) return [{...A, id: 'live-other-9', tenant_id: t, status: 'live'}]; window.fixtureCalls.push('list-streams'); if (window.listFail) throw new Error('slow'); return window.listOverride || list };
api.getStream = async (t, id) => list.find((s) => s.id === id) || A;
api.listPlatformConnections = async (t, platform) => { window.fixtureCalls.push('connections'); if (window.connectionsFail || platform !== 'facebook') throw new Error('no names'); return [{id:'conn-a',tenant_id:tenant,platform:'facebook',external_account_id:'page-a-1111',account_name:'Cửa hàng Minh Thy',status:'active'},{id:'conn-b',tenant_id:tenant,platform:'facebook',external_account_id:'page-b-2222',account_name:'Mỹ phẩm Hoa Sen',status:'active'}] };
api.getStreamReadiness = async (t, id) => ({session_id:id,status:'live',preparation_mode:'merchant_preparation_required',dependency_ready:true,runtime:{status:'active',merchant_binding_verified:true},platform:{platform:'facebook',live_bound:true,live_binding_state:'bound'},media_ready:false,viewer_ready:false,blockers:[],evidence_source:'server_verified'});
api.checkGateway = async () => { api.mode = 'connected'; return 'connected' };
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
let output = "";
const preview = path.join(studio, "tools/.live-reentry-preview.html");
fs.writeFileSync(preview, html);
const server = spawn(
  process.execPath,
  [
    path.join(studio, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46193",
    "--strictPort",
  ],
  { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
server.stdout.on("data", (chunk) => (output += chunk));
server.stderr.on("data", (chunk) => (output += chunk));

async function open(browser, width, query = "") {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const dialogs = [];
  let accept = false;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await (accept ? dialog.accept() : dialog.dismiss());
  });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/studio")
      return route.fulfill({
        response: await route.fetch({ url: origin + "/tools/.live-reentry-preview.html" + query }),
      });
    if (url.pathname.startsWith("/api/"))
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    return route.continue();
  });
  return { context, page, errors, dialogs, setAccept: (value) => (accept = value) };
}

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
    fs.mkdirSync(shots, { recursive: true });
    browser = await chromium.launch({ headless: true });
    for (const width of [1280, 390]) {
      const shot = (page, name) =>
        page.screenshot({ path: path.join(shots, `live-reentry-${name}-${width}.png`) });
      const { context, page, errors, dialogs, setAccept } = await open(browser, width);
      const banner = page.getByTestId("live-reentry-banner");
      const room = page.locator("section.studio-onair");
      await page.goto(origin + "/studio");

      // 1. No remembered room (new tab/device): launcher shows Page names + banner.
      await page.locator(".studio-project-card").first().waitFor({ timeout: 15000 });
      await banner.waitFor();
      assert.match(await banner.innerText(), /Đang live/);
      assert.match(await banner.innerText(), /Cửa hàng Minh Thy/);
      const cards = await page.locator(".studio-project-card").allInnerTexts();
      assert.ok(cards.some((text) => /Đang live/.test(text) && /Cửa hàng Minh Thy/.test(text)));
      assert.ok(cards.some((text) => /Mỹ phẩm Hoa Sen/.test(text)));
      await shot(page, "launcher");

      // 2. Banner enters the live room of A (page of the banner), then the room hides it.
      await banner.getByRole("button", { name: "Vào phòng live" }).click();
      await room.waitFor();
      assert.equal(await room.locator("h1").textContent(), "Phiên livestream 11/11");
      assert.equal(await banner.count(), 0);
      await shot(page, "room");

      // 3. F5 inside a live room returns to the live room.
      await page.reload();
      await room.waitFor({ timeout: 15000 });
      assert.equal(await banner.count(), 0);

      // 4. Other tab: banner is visible; its button returns to room A.
      await page
        .getByRole("button", { name: "Cài đặt", exact: true })
        .locator("visible=true")
        .first()
        .click();
      await banner.waitFor();
      assert.match(await banner.innerText(), /Cửa hàng Minh Thy/);
      await shot(page, "other-tab");
      await banner.getByRole("button", { name: "Vào phòng live" }).click();
      await room.waitFor();
      assert.equal(await banner.count(), 0);

      // 5. Session picker (toolbar) tells the sessions apart.
      const options = await page.locator(".studio-toolbar select option").allInnerTexts();
      assert.equal(options.length, 2);
      assert.match(options[0], /^Đang live · Phiên livestream 11\/11 · Cửa hàng Minh Thy · /);
      assert.match(options[1], /^Bản nháp · Phiên livestream 11\/11 · Mỹ phẩm Hoa Sen · /);

      // 6. "Phiên mới" while A is live: warning, Cancel keeps A's room, OK starts a new session.
      const expected =
        "Đang có phiên live trên Cửa hàng Minh Thy. Tạo phiên mới sẽ chạy song song và dùng chung số phút (trừ phút gấp đôi). Tiếp tục?";
      await page.getByRole("button", { name: "Phiên mới", exact: true }).click();
      assert.deepEqual(dialogs, [expected]);
      assert.equal(await room.count(), 1);
      setAccept(true);
      await page.getByRole("button", { name: "Phiên mới", exact: true }).click();
      assert.equal(dialogs.length, 2);
      await room.waitFor({ state: "detached" });
      // creating B while A is live: the banner is back (this is the confusing moment).
      await banner.waitFor();
      await shot(page, "creating-new");

      // 7. Slow/failed list refresh keeps what is on screen, no error banner.
      await page.evaluate(() => (window.listFail = true));
      await page.waitForTimeout(300);
      assert.equal(await banner.count(), 1);
      assert.deepEqual(errors, []);
      await context.close();
    }

    // 10. Workspace memory + live in another workspace (suggested, never switched automatically).
    for (const width of [1280, 390]) {
      const { context, page, errors } = await open(browser, width);
      const other = "tenant-fashion-002";
      await context.addInitScript((id) => {
        if (!localStorage.getItem("livento.studio.last-workspace.owner-test"))
          localStorage.setItem("livento.studio.last-workspace.owner-test", id);
      }, other);
      await page.goto(origin + "/studio");
      await page.waitForFunction(() => window.fixtureCalls?.some((c) => c.startsWith("list:")));
      const calls = await page.evaluate(() => window.fixtureCalls);
      assert.ok(calls.includes("list:" + other), "opens the workspace used last: " + calls);
      const elsewhere = page.getByTestId("live-elsewhere-banner");
      await elsewhere.waitFor({ timeout: 15000 });
      assert.match(await elsewhere.innerText(), /Đang có phiên live ở /);
      assert.equal(new URL(page.url()).searchParams.get("workspace"), null);
      await page.screenshot({ path: path.join(shots, `live-reentry-elsewhere-${width}.png`) });
      await elsewhere.getByRole("button", { name: "Ẩn" }).click();
      assert.equal(await elsewhere.count(), 0);
      assert.deepEqual(errors, []);
      await context.close();
    }

    // 11. F5 replays the chat: the stored resume point is dropped when the page holds no events.
    {
      const { context, page } = await open(browser, 1280);
      const requests = [];
      await context.route("**/realtime/workspaces/**", async (route) => {
        requests.push(route.request().url());
        await route.fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: "id: evt-1\nevent: message\ndata: {}\n\n",
        });
      });
      await page.goto(origin + "/studio");
      await page.getByTestId("live-reentry-banner").waitFor({ timeout: 15000 });
      await page.getByRole("button", { name: "Vào phòng live" }).click();
      await page.locator("section.studio-onair").waitFor({ timeout: 15000 });
      await page.evaluate(() =>
        sessionStorage.setItem("livento.realtime.last-event.tenant-demo-001.live-a-0001", "evt-9"),
      );
      requests.length = 0;
      await page.reload();
      await page.locator("section.studio-onair").waitFor({ timeout: 15000 });
      for (let i = 0; i < 50 && !requests.length; i++) await page.waitForTimeout(100);
      assert.ok(requests.length > 0, "stream opened after reload");
      assert.ok(!requests[0].includes("last_event_id"), "replays from the start: " + requests[0]);
      await context.close();
    }

    // 8. Names unavailable: label falls back to platform + last 4 characters.
    {
      const { context, page, errors } = await open(browser, 1280);
      await page.goto(origin + "/studio?noNames=1");
      const banner = page.getByTestId("live-reentry-banner");
      await banner.waitFor({ timeout: 15000 });
      assert.match(await banner.innerText(), /Facebook ·1111/);
      assert.deepEqual(errors, []);
      await context.close();
    }

    // 9. Polling is sparse: no list calls in the first 30 seconds.
    {
      const { context, page } = await open(browser, 1280);
      await page.clock.install();
      await page.goto(origin + "/studio");
      await page.getByTestId("live-reentry-banner").waitFor({ timeout: 15000 });
      const before = (await page.evaluate(() => window.fixtureCalls)).filter(
        (call) => call === "list-streams",
      ).length;
      await page.clock.fastForward(29_000);
      const after = (await page.evaluate(() => window.fixtureCalls)).filter(
        (call) => call === "list-streams",
      ).length;
      assert.equal(after, before);
      await page.clock.fastForward(20_000);
      await page.waitForFunction(
        (count) => window.fixtureCalls.filter((c) => c === "list-streams").length > count,
        before,
      );
      await context.close();
    }
    console.log("live reentry browser checks passed");
  } finally {
    if (browser) await browser.close();
    server.kill();
    fs.rmSync(preview, { force: true });
  }
})().catch((error) => {
  console.error(error);
  console.error(output.slice(-2000));
  process.exitCode = 1;
});
