const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46212";
const fixture = path.join(__dirname, ".review-studio.html");
const html = `<!doctype html><html lang="vi"><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {StudioProjectEditor} from '/src/components/studio/StudioProjectEditor.tsx';
import {StudioOnAirRoom} from '/src/components/studio/StudioOnAirRoom.tsx';
import {RescueControls} from '/src/components/RescueControls.tsx';
import {api} from '/src/api.ts';
await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/components/studio/guided-studio.scss');
api.listProducts=async()=>[]; api.getSessionProducts=async()=>({product_ids:[],locked:false});
Object.defineProperty(api,'userID',{get:()=>new URLSearchParams(location.search).get('uid')||'user-A'});
const noop=()=>{}, yes=async(x)=>{(window.saves=window.saves||[]).push(x);return true};
const stream={id:'review-session',tenant_id:'tenant-A',title:'Tên đã lưu',status:'draft',platform:'facebook',metadata:{studio_script:'Gợi ý đã lưu'}};
const defaults=new Proxy({},{get:()=>noop});
window.commands=[]; let held=false;
api.getAIRuntimeExecution=async()=>({state:{tenant_id:stream.tenant_id,business_session_id:stream.id,runtime_session_id:'rt1',generation:'1',sequence:1,phase:'selling',hold:{held}},capabilities:{version:'p0.execution.v1',available:location.search.includes('nohold')?[]:held?['command.resume']:['command.hold']}});
function Fixture(){const [open,setOpen]=React.useState(true);const [tenant,setTenant]=React.useState('tenant-A');const [metadata,setMetadata]=React.useState({});
if(location.search.includes('live')) return React.createElement(StudioOnAirRoom,{stream:{...stream,status:'live'},hostName:'KOL',media:[],sessionAssets:[],canOperate:true,busyAction:null,events:[],realtimeState:'connected',moderationItems:[],integrations:[],egress:[],commentRelayGrants:[],runtimeActive:true,directInputDisabled:true,...Object.fromEntries(['onInterrupt','onTransition','onOpenModeration','onOpenPlatforms','onStopRuntime','onNarrate'].map(x=>[x,noop])),executionControls:React.createElement(RescueControls,{tenantID:stream.tenant_id,stream:{...stream,status:'live'},canOperate:true,busyAction:null,merchantOutcomes:false,onForceEmergencyStop:noop,onCommand:async(command,generation,onOutcome)=>{window.commands.push(command);held=command==='hold';onOutcome({outcome:{command,status:'applied'}})}})});
return React.createElement(React.Fragment,null,React.createElement('nav',null,React.createElement('button',{onClick:()=>setOpen(x=>!x)},open?'Rời nội dung':'Quay lại nội dung'),React.createElement('button',{onClick:()=>setTenant(x=>x==='tenant-A'?'tenant-B':'tenant-A')},'Đổi workspace'),React.createElement('button',{onClick:()=>setMetadata({poll:Date.now()})},'Làm mới dữ liệu')),open&&React.createElement(StudioProjectEditor,{key:tenant,stream:{...stream,tenant_id:tenant,metadata:{...stream.metadata,...metadata}},hosts:[],hostID:'host',hostName:'KOL',mediaLibrary:[],sessionAssets:[],voiceProfiles:[],voiceProfilesState:'ready',selectedVoiceProfileID:'',runtimeActive:false,canOperate:true,busyAction:null,onSave:yes,onManageProducts:()=>setOpen(false),onContinue:noop,...Object.fromEntries(['onResumeMerchantScript','onSelectVoiceProfile','onRefreshVoiceProfiles'].map(x=>[x,noop]))}));}
createRoot(document.getElementById('root')).render(React.createElement(Fixture));
</script></body></html>`;
fs.writeFileSync(fixture, html);
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46212",
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
(async () => {
  try {
    for (let n = 0; n < 100; n++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      let confirms = 0;
      page.on("dialog", async (d) => {
        confirms++;
        await d.accept();
      });
      await page.goto(origin + "/tools/.review-studio.html");
      const title = page.getByRole("textbox", { name: "Tên phiên", exact: true });
      const prompt = page.getByPlaceholder(
        "Ví dụ: Chào khách, giới thiệu ưu đãi, trả lời câu hỏi...",
      );
      await title.fill("Tên chưa lưu");
      await prompt.fill("Gợi ý mới chưa lưu");
      await page.getByRole("button", { name: "Làm mới dữ liệu", exact: true }).click();
      assert.equal(await title.inputValue(), "Tên chưa lưu");
      await page.getByRole("button", { name: "Rời nội dung", exact: true }).click();
      await page.getByRole("button", { name: "Quay lại nội dung", exact: true }).click();
      assert.equal(await title.inputValue(), "Tên chưa lưu");
      assert.equal(await prompt.inputValue(), "Gợi ý mới chưa lưu");
      assert.ok(confirms >= 2, "unsaved navigation must warn");
      await page.reload();
      assert.equal(await title.inputValue(), "Tên chưa lưu");
      // Another account on the same tab/workspace/session never receives the draft.
      await page.goto(origin + "/tools/.review-studio.html?uid=user-B");
      assert.equal(await title.inputValue(), "Tên đã lưu");
      await page.goto(origin + "/tools/.review-studio.html");
      assert.equal(await title.inputValue(), "Tên chưa lưu");
      await page.getByRole("button", { name: "Đổi workspace", exact: true }).click();
      assert.equal(await title.inputValue(), "Tên đã lưu");
      await page.getByRole("button", { name: "Đổi workspace", exact: true }).click();
      assert.equal(await title.inputValue(), "Tên chưa lưu");
      await page.getByRole("button", { name: "Lưu", exact: true }).click();
      await page.getByText("Có thay đổi chưa lưu.", { exact: false }).waitFor({ state: "hidden" });
      const sent = await page.evaluate(() => window.saves.at(-1));
      assert.equal("canvasFormat" in sent, false, "only edited fields are sent");
      assert.equal(sent.title, "Tên chưa lưu");
      const before = confirms;
      await page.getByRole("button", { name: "Rời nội dung", exact: true }).click();
      assert.equal(confirms, before, "successful save removes warning");
      await page.goto(origin + "/tools/.review-studio.html?live");
      assert.equal(await page.getByRole("button", { name: "Tạm dừng", exact: true }).count(), 0);
      await page.getByRole("button", { name: "Tạm giữ AI", exact: true }).click();
      await page.getByRole("button", { name: "Tiếp tục AI", exact: true }).click();
      assert.deepEqual(await page.evaluate(() => window.commands), ["hold", "resume"]);
      await page
        .getByText("tín hiệu Facebook Live vẫn tiếp tục phát và phút live", { exact: false })
        .waitFor();
      await page.goto(origin + "/tools/.review-studio.html?live&nohold");
      const unavailable = page.getByRole("button", { name: "Tạm giữ AI", exact: true });
      try {
        await unavailable.waitFor();
      } catch (error) {
        throw new Error(
          `No-capability rescue control missing: ${JSON.stringify({ errors, body: (await page.locator("body").innerText()).slice(0, 2000) })}`,
          { cause: error },
        );
      }
      assert.equal(await unavailable.isDisabled(), true, "no capability means no AI command");
      assert.deepEqual(await page.evaluate(() => window.commands), []);
      assert.deepEqual(errors, []);
      const out = path.resolve(cwd, "../../output/playwright/review-studio");
      fs.mkdirSync(out, { recursive: true });
      await page.screenshot({ path: path.join(out, "hold-" + width + ".png"), fullPage: true });
      await page.close();
    }
    console.log(
      "Studio review regressions passed: drafts, warnings, refresh, workspace isolation, save, Hold/Resume at 390/1280px",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
    fs.rmSync(fixture, { force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
