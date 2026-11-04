// M7 7.2: Studio fault isolation, against the real App with local API fixtures.
// - each optional start-up API answering 500 -> Studio still opens, only that part shows its own card
// - a render error inside one panel -> other panels keep working
// - realtime feed lost while the session is alive -> a notice, no blank screen
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46192;
const origin = "http://127.0.0.1:" + port;
const html = `<!doctype html><html lang="vi"><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx'; import {rootErrorOptions} from '/src/studio/faultLog.ts';
await import('/src/styles.scss'); await import('/src/studio-experience.scss');
await import('/src/components/studio/guided-studio.scss');
const fail = (new URL(location.href).searchParams.get('fail')||'').split(',').filter(Boolean);
const tenant = data.workspaces[0].id;
const stream = {...data.streams[0], id:'s1', tenant_id:tenant, platform:'facebook', status:new URL(location.href).searchParams.has('live')?'live':'ready', metadata:{ai_host_ids:[data.aiHosts[0].id]}};
window.fixtureCalls=[];
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listStreams:(new URL(location.href).searchParams.has('switch')||new URL(location.href).searchParams.has('retryswitch'))?[stream,{...stream,id:'s2',title:'Phiên thứ hai'}]:[stream],listProducts:[],getSessionProducts:{session_id:'s1',product_ids:[]},listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,listPlatformIntegrations:{items:[]},listInvitations:[],getAIRuntimeHealth:{ok:true},listAIRuntimeAvatars:[],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:[],listSessionAssets:[],mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],listStreamEvents:[],getAnalyticsOverview:data.analyticsOverview,getAnalyticsTimeSeries:data.analyticsTimeSeries,getAnalyticsUsage:data.analyticsUsage,getAnalyticsPlatforms:data.analyticsPlatforms,getAnalyticsViewers:data.analyticsViewers,getAnalyticsLatency:data.analyticsLatency,getAnalyticsCost:data.analyticsCost,getAnalyticsWebTraffic:null,getLiveCreditSummary:{kind:'off'}};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
const analytics500=['getAnalyticsOverview','getAnalyticsTimeSeries','getAnalyticsUsage','getAnalyticsPlatforms','getAnalyticsViewers','getAnalyticsLatency','getAnalyticsCost'];
const wire={moderation:['listModerationQueue'],budget:['getBudgetSummary'],integrations:['listPlatformIntegrations'],analytics:analytics500};
// A failing API recovers after window.recovered is set, so the retry path is covered too.
window.recovered=false;
if(new URL(location.href).searchParams.has('retryswitch')) {
  // Start-up read of s1 fails; the "Thử lại" read of s1 is held back until released.
  const gate=new Promise(r=>{window.releaseS1=()=>r(data.analyticsCost)});
  let s1Calls=0;
  api.getAnalyticsCost=async(t,sid)=>{window.fixtureCalls.push('cost:'+sid); if(sid!=='s1') return data.analyticsCost; s1Calls++; if(s1Calls===1) throw new Error('HTTP 500'); return gate};
}
if(new URL(location.href).searchParams.has('switch')) {
  window.releaseS1=()=>{};
  const gate=new Promise(r=>{window.releaseS1=()=>r(data.analyticsCost)});
  api.getAnalyticsCost=async(t,sid)=>{window.fixtureCalls.push('cost:'+sid); return sid==='s1'?gate:data.analyticsCost};
}
for(const key of fail) for(const name of (wire[key]||[])) {const good=api[name]; api[name]=async(...a)=>{window.fixtureCalls.push(name); if(window.recovered) return good(...a); throw new Error('AI runtime returned HTTP 500: secret-internal-detail')}};
if(fail.includes('panel-throw')) api.getBudgetSummary=async()=>({get current_action(){return null.x}});
if(fail.includes('render-secret')) api.getBudgetSummary=async()=>new Proxy({}, {get(_t,k){if(k==='then')return undefined;throw new Error('SECRET-RENDER-xyz')}});
if(fail.includes('essential500')) api.listStreams=async()=>{throw new Error('HTTP 500 SECRET-ESSENTIAL-xyz at https://api.internal/x?token=abc')};
for(const key of fail) if(key.startsWith('hang-')) for(const name of (wire[key.slice(5)]||[])) api[name]=()=>new Promise(()=>{});
api.getAIRuntimeSession=async()=>{throw new Error('none')};
api.getSessionCommentReadiness=async()=>null; api.getMerchantPreparation=async()=>null;
api.getStreamReadiness=async()=>{throw new Error('none')};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root'), rootErrorOptions).render(React.createElement(App));
</script></body></html>`;
let output = "";
const preview = path.join(studio, "tools/.fault-isolation-preview.html");
fs.writeFileSync(preview, html);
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
server.stdout.on("data", (chunk) => (output += chunk));
server.stderr.on("data", (chunk) => (output += chunk));
const shots = path.resolve(studio, "../../output/playwright/fault-isolation");
const results = [];

async function open(browser, fail, width = 1440, extra = "", clock = false) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const logs = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => logs.push(message.text()));
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/studio")
      return route.fulfill({
        response: await route.fetch({ url: origin + "/tools/.fault-isolation-preview.html" }),
      });
    if (url.pathname.startsWith("/api/"))
      return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return route.continue();
  });
  if (clock) await page.clock.install();
  await page.goto(origin + "/studio?fail=" + fail.join(",") + extra);
  if (!fail.includes("essential500"))
    await page.getByRole("navigation", { name: "Điều hướng Studio LIVENTO" }).waitFor({
      timeout: 15000,
    });
  return { context, page, errors, logs };
}

async function go(page, label) {
  if (label === "Kết quả" || label === "Sản phẩm")
    return page.getByRole("button", { name: label, exact: true }).first().click();
  const advanced = page.locator(".advanced-nav");
  const open = await advanced.evaluate((node) => node.open);
  if (!open) await advanced.locator("summary").first().click();
  await advanced.getByRole("button", { name: label, exact: true }).click();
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
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });

    // 1) Each optional API answering 500: Studio opens, only that part reports it, retry recovers.
    const cases = [
      ["moderation", "Bình luận cần duyệt", "hàng chờ duyệt bình luận"],
      // budget: the credit page no longer renders a budget failure card (balance has its own error state), so it is not an optional card here.
      ["analytics", "Kết quả", "số liệu thống kê"],
    ];
    for (const [key, label, card] of cases) {
      const { context, page, errors } = await open(browser, [key]);
      assert.equal(await page.getByText("Studio tạm thời chưa sẵn sàng").count(), 0, key);
      await go(page, label);
      await page.getByText("Chưa tải được " + card, { exact: true }).waitFor();
      await page.screenshot({ path: path.join(shots, "optional-" + key + ".png") });
      // A neighbouring module is unaffected.
      await go(page, "Sản phẩm");
      await page.locator("main.content-grid").waitFor();
      assert.equal(await page.getByText("Chưa tải được", { exact: false }).count(), 0, key);
      assert.equal(await page.getByText("Có lỗi, thử lại").count(), 0, key);
      await go(page, label);
      await page.getByText("Chưa tải được " + card, { exact: true }).waitFor();
      await page.evaluate(() => (window.recovered = true));
      await page.getByRole("button", { name: "Thử lại" }).first().click();
      await page
        .getByText("Chưa tải được " + card, { exact: true })
        .waitFor({ state: "detached", timeout: 10000 });
      const body = await page.locator("body").innerText();
      assert.equal(body.includes("secret-internal-detail"), false, "no internal detail on screen");
      assert.deepEqual(errors, [], key);
      results.push({ case: key, studioOpen: true, recovered: true });
      await context.close();
    }

    // 1b) Integrations 500: Studio opens and the platform module shows its own card.
    {
      const { context, page, errors } = await open(browser, ["integrations"]);
      assert.equal(await page.getByText("Studio tạm thời chưa sẵn sàng").count(), 0);
      await go(page, "Nền tảng livestream");
      await page.getByText("Chưa tải được danh sách kênh bán", { exact: true }).waitFor();
      await page.screenshot({ path: path.join(shots, "optional-integrations.png") });
      assert.deepEqual(errors, []);
      results.push({ case: "integrations", studioOpen: true });
      await context.close();
    }

    // 2) Every optional API failing at once still opens Studio.
    {
      const { context, page, errors } = await open(browser, [
        "moderation",
        "budget",
        "integrations",
        "analytics",
      ]);
      assert.equal(await page.getByText("Studio tạm thời chưa sẵn sàng").count(), 0);
      await page.screenshot({ path: path.join(shots, "all-optional-fail.png") });
      assert.deepEqual(errors, []);
      results.push({ case: "all-optional", studioOpen: true });
      await context.close();
    }

    // 3) A render error in one panel is confined to that panel.
    for (const width of [1440, 390]) {
      const { context, page, errors, logs } = await open(browser, ["panel-throw"], width);
      await go(page, "Credit & sử dụng");
      await page.getByText("Có lỗi, thử lại", { exact: true }).waitFor();
      await page.screenshot({ path: path.join(shots, "panel-throw-" + width + ".png") });
      const body = await page.locator("body").innerText();
      assert.equal(/TypeError|at \w+ \(|\.tsx/.test(body), false, "no stack for customer");
      assert.equal(
        logs.some((line) => line.includes("[studio] lỗi hiển thị")),
        true,
        "controlled log",
      );
      // The rest of Studio still runs: sidebar works and another panel renders.
      await go(page, "Bình luận cần duyệt");
      await page.getByText("Có lỗi, thử lại", { exact: true }).waitFor({ state: "detached" });
      await go(page, "Sản phẩm");
      await page.locator("main.content-grid").waitFor();
      await go(page, "Credit & sử dụng");
      await page.getByRole("button", { name: "Thử lại" }).waitFor();
      results.push({ case: "panel-throw", width, isolated: true, pageErrors: errors.length });
      await context.close();
    }

    // 3b) Render error carrying a secret: not on screen, not in the console (React default logging
    // is replaced by the approved root handlers).
    {
      const { context, page, errors, logs } = await open(browser, ["render-secret"]);
      await go(page, "Credit & sử dụng");
      await page.getByText("Có lỗi, thử lại", { exact: true }).waitFor();
      const body = await page.locator("body").innerText();
      // Vite dev-client chatter (websocket blocked in this sandbox) is dev tooling, not app output.
      const consoleText = logs.filter((line) => !/vite/i.test(line)).join("\n");
      assert.equal(body.includes("SECRET-RENDER"), false, "secret on screen");
      assert.equal(consoleText.includes("SECRET-RENDER"), false, "secret in console");
      assert.equal(
        /\n\s+at /.test(consoleText),
        false,
        "stack frame in console: " + consoleText.slice(0, 1500),
      );
      assert.equal(/The above error occurred|component stack/i.test(consoleText), false);
      assert.equal(consoleText.includes("[studio] lỗi hiển thị"), true);
      assert.equal(
        errors.some((e) => e.includes("SECRET-RENDER")),
        false,
      );
      results.push({ case: "render-secret", screenClean: true, consoleClean: true });
      await context.close();
    }

    // 3c) Essential API failing with a secret in its text: fixed friendly sentence only.
    {
      const { context, page, logs } = await open(browser, ["essential500"]);
      await page.getByText("Không thể tải dữ liệu Studio. Vui lòng thử lại sau ít phút.").waitFor();
      const body = await page.locator("body").innerText();
      assert.equal(body.includes("SECRET-ESSENTIAL"), false, "secret on screen");
      assert.equal(body.includes("api.internal"), false);
      assert.equal(logs.join("\n").includes("SECRET-ESSENTIAL"), false, "secret in console");
      await page.screenshot({ path: path.join(shots, "essential-error.png") });
      results.push({ case: "essential500", fixedSentence: true });
      await context.close();
    }

    // 3d) Optional requests that never answer: Studio opens at once, then the card appears.
    for (const [key, label, card] of [
      ["moderation", "Bình luận cần duyệt", "hàng chờ duyệt bình luận"],
      // budget: the credit page no longer renders a budget failure card (balance has its own error state), so it is not an optional card here.
      ["integrations", "Nền tảng livestream", "danh sách kênh bán"],
      ["analytics", "Kết quả", "số liệu thống kê"],
    ]) {
      const { context, page, errors } = await open(browser, ["hang-" + key], 1440, "", true);
      assert.equal(await page.getByText("Studio tạm thời chưa sẵn sàng").count(), 0, key);
      await go(page, label);
      await page.getByText("Đang tải " + card, { exact: true }).waitFor();
      // Other parts do not wait for the hanging one.
      await go(page, "Sản phẩm");
      await page.locator("main.content-grid").waitFor();
      await go(page, label);
      await page.clock.fastForward(13000);
      await page.getByText("Chưa tải được " + card, { exact: true }).waitFor();
      await page.getByRole("button", { name: "Thử lại" }).first().waitFor();
      await page.screenshot({ path: path.join(shots, "hang-" + key + ".png") });
      assert.deepEqual(errors, [], key);
      results.push({ case: "hang-" + key, openedWhilePending: true, cardAfterTimeout: true });
      await context.close();
    }

    // 3e) Stream switched while analytics start-up is still loading: the old stream's late answer is
    // dropped and the reports are re-read for the stream now selected.
    {
      const { context, page, errors } = await open(browser, [], 1440, "&switch=1");
      await go(page, "Sản phẩm");
      await page.locator(".products-session-picker select").selectOption("s2");
      await page.evaluate(() => window.releaseS1());
      await page.waitForFunction(() => window.fixtureCalls.includes("cost:s2"), null, {
        timeout: 10000,
      });
      await go(page, "Kết quả");
      await page.getByText("Chưa tải được số liệu thống kê").waitFor({ state: "detached" });
      assert.deepEqual(errors, []);
      results.push({ case: "switch-stream", refetchedForS2: true });
      await context.close();
    }

    // 3f) Start-up analytics failed for s1, the person presses "Thử lại", then switches to s2 before
    // it answers: the s1 answer neither writes nor clears the error; reports are re-read for s2.
    {
      const { context, page, errors } = await open(browser, [], 1440, "&retryswitch=1");
      await go(page, "Kết quả");
      await page.getByText("Chưa tải được số liệu thống kê", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Thử lại" }).first().click();
      await page.waitForFunction(
        () => window.fixtureCalls.filter((c) => c === "cost:s1").length >= 2,
      );
      await go(page, "Sản phẩm");
      await page.locator(".products-session-picker select").selectOption("s2");
      await page.evaluate(() => window.releaseS1());
      await page.waitForFunction(() => window.fixtureCalls.includes("cost:s2"), null, {
        timeout: 10000,
      });
      await go(page, "Kết quả");
      await page.getByText("Chưa tải được số liệu thống kê").waitFor({ state: "detached" });
      assert.deepEqual(errors, []);
      results.push({ case: "retry-then-switch", refetchedForS2: true });
      await context.close();
    }

    // 4) Realtime feed lost (fixture API answers 503). Not live: neutral sentence. Live: "vẫn đang chạy".
    for (const live of [false, true]) {
      const { context, page, errors } = await open(browser, [], 1440, live ? "&live=1" : "");
      const notice = page.getByRole("status").filter({ hasText: "Mất kết nối cập nhật trực tiếp" });
      await notice.waitFor({ timeout: 15000 });
      const text = await notice.innerText();
      assert.equal(/vẫn đang chạy/.test(text), live, "live claim only when live: " + text);
      assert.equal(await page.getByText("Studio tạm thời chưa sẵn sàng").count(), 0);
      await page.screenshot({
        path: path.join(shots, "realtime-lost-" + (live ? "live" : "ready") + ".png"),
      });
      assert.deepEqual(errors, []);
      results.push({ case: "realtime-lost", live, notice: true });
      await context.close();
    }
    console.log(JSON.stringify(results));
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(preview, { force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
