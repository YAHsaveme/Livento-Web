const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46219";
const fixture = path.join(__dirname, ".mobile-livestream-audit.html");
const output = path.resolve(studio, "../../output/playwright/mobile-livestream");
const browserPath =
  process.env.LIVENTO_BROWSER_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find((candidate) => fs.existsSync(candidate));

const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {StudioOnAirRoom} from '/src/components/studio/StudioOnAirRoom.tsx';
import {RescueControls} from '/src/components/RescueControls.tsx';
import {SupportDock} from '/src/site/support/SupportDock.tsx';
import {api} from '/src/api.ts';
await import('@livento/web-contract/tokens.scss');
await import('/src/styles.scss');
await import('/src/styles/_ui-polish.scss');
await import('/src/studio-experience.scss');
await import('/src/components/studio/guided-studio.scss');
await import('/src/site/site.scss');
const h=React.createElement;
const stream={id:'mobile-live',tenant_id:'tenant-mobile',title:'Facebook Live kiểm tra giao diện mobile với tiêu đề dài',status:'live',platform:'facebook',metadata:{}};
const fx=window.__fx={held:false,seq:1,commands:[],transitions:[]};
api.getAIRuntimeExecution=async()=>({state:{tenant_id:stream.tenant_id,business_session_id:stream.id,runtime_session_id:'rt-mobile',generation:'1',sequence:fx.seq,phase:'selling',hold:{held:fx.held}},capabilities:{version:'p0.execution.v1',available:['command.hold','command.resume','command.interrupt','command.end','command.emergency_end']}});
function App(){
 const controls=h(RescueControls,{tenantID:stream.tenant_id,stream,canOperate:true,busyAction:null,merchantOutcomes:false,onForceEmergencyStop:()=>{},onCommand:async(command,generation,setLast)=>{fx.commands.push(command);if(command==='hold')fx.held=true;if(command==='resume')fx.held=false;fx.seq+=1;setLast&&setLast({outcome:{command,status:'accepted'}});}});
 return h('div',{className:'studio-workspace-layout','data-lv-theme':'dark'},
   h('main',{className:'app-shell-studio mobile-audit-shell'},
     h('div',{className:'app-main'},
       h('div',{className:'content-grid'},
         h('section',{className:'module-band studio-surface-band'},
           h('div',{className:'guided-studio'},
             h(StudioOnAirRoom,{
               stream,hostName:'KOL',media:[],sessionAssets:[],isLiveAvatarActive:false,canOperate:true,busyAction:null,events:[],realtimeState:'connected',realtimeDetail:'',viewerCount:12,peakViewerCount:31,moderationItems:[],integrations:[],egress:[],commentRelayGrants:[],commentReadiness:null,commentRelayIngestURL:'',runtimeActive:true,directInputDisabled:true,executionControls:controls,
               onNarrate:()=>{},onSay:()=>{},onInterrupt:()=>{},onTransition:(action)=>{fx.transitions.push(action)},onOpenModeration:()=>{},onOpenPlatforms:()=>{},onOpenPreview:()=>{},onStopRuntime:()=>{},onStopEgress:()=>{},onStartRecording:()=>{},onCopyOBSBrowserSource:()=>{},onCreateCommentRelay:async()=>null,onRevokeCommentRelay:async()=>true
             })
           )
         )
       )
     )
   ),
   h(SupportDock)
 );
}
createRoot(document.getElementById('root')).render(h(App));
</script></body></html>`;

function intersects(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

async function rect(locator) {
  return locator.evaluate((element) => element.getBoundingClientRect().toJSON());
}

async function assertContainedAndReachable(page, width) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  assert.equal(overflow, false, `${width}px: document overflows horizontally`);
  const controls = page.locator(
    'button,a[href],input,select,textarea,summary,[role="button"],[role="tab"]',
  );
  const count = await controls.count();
  for (let index = 0; index < count; index++) {
    const control = controls.nth(index);
    if (!(await control.isVisible())) continue;
    await control.evaluate((element) =>
      element.scrollIntoView({ block: "center", inline: "nearest" }),
    );
    await page.waitForTimeout(20);
    const metrics = await control.evaluate((element) => {
      const r = element.getBoundingClientRect();
      const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
      const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(x, y);
      return {
        text: (element.getAttribute("aria-label") || element.textContent || element.tagName)
          .trim()
          .slice(0, 80),
        disabled: Boolean(element.disabled),
        rect: r.toJSON(),
        viewport: { width: innerWidth, height: innerHeight },
        hitSelf: Boolean(hit && (hit === element || element.contains(hit))),
      };
    });
    assert.ok(
      metrics.rect.left >= -1 && metrics.rect.right <= width + 1,
      `${width}px: control clipped ${JSON.stringify(metrics)}`,
    );
    if (
      !metrics.disabled &&
      metrics.rect.top >= 0 &&
      metrics.rect.bottom <= metrics.viewport.height
    )
      assert.equal(
        metrics.hitSelf,
        true,
        `${width}px: control center obstructed ${JSON.stringify(metrics)}`,
      );
  }
}

// A critical live command must be fully inside the viewport, at least 44x44 CSS px, and win the
// hit test at its centre (nothing, including the assistant orb or the dock, may cover it).
async function criticalControl(page, locator, label, width) {
  await locator.evaluate((element) =>
    element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }),
  );
  await page.waitForTimeout(30);
  const metrics = await locator.evaluate((element) => {
    const r = element.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      rect: r.toJSON(),
      viewport: { width: innerWidth, height: innerHeight },
      hitSelf: Boolean(hit && (hit === element || element.contains(hit))),
      disabled: Boolean(element.disabled),
    };
  });
  assert.equal(metrics.disabled, false, `${label}: disabled ${JSON.stringify(metrics)}`);
  assert.ok(
    metrics.rect.width >= 44 && metrics.rect.height >= 44,
    `${label}: touch target < 44px ${JSON.stringify(metrics)}`,
  );
  assert.ok(
    metrics.rect.left >= -1 &&
      metrics.rect.right <= width + 1 &&
      metrics.rect.top >= -1 &&
      metrics.rect.bottom <= metrics.viewport.height + 1,
    `${label}: outside viewport ${JSON.stringify(metrics)}`,
  );
  assert.equal(metrics.hitSelf, true, `${label}: obscured ${JSON.stringify(metrics)}`);
}

async function runWidth(browser, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin + "/tools/.mobile-livestream-audit.html", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Facebook Live kiểm tra giao diện mobile/ }).waitFor();

  await assertContainedAndReachable(page, width);

  const stage = page.locator(".studio-onair-stage");
  const dock = page.locator(".studio-broadcast-dock");
  await stage.scrollIntoViewIfNeeded();
  await page.waitForTimeout(60);
  const stageRect = await rect(stage);
  const dockRect = await rect(dock);
  assert.equal(
    intersects(stageRect, dockRect),
    false,
    `${width}px: live control dock covers the preview ${JSON.stringify({ stageRect, dockRect })}`,
  );

  const launcher = page.locator(".assistant-launcher");
  assert.equal(
    await launcher.isVisible(),
    false,
    `${width}px: closed Studio assistant launcher must not float over livestream content`,
  );

  await page.evaluate(() => window.dispatchEvent(new Event("livento:open-support")));
  const panel = page.locator(".assistant-panel");
  await panel.waitFor();
  const panelRect = await rect(panel);
  assert.ok(
    panelRect.left >= -1 && panelRect.right <= width + 1,
    `${width}px: assistant panel clipped horizontally`,
  );
  assert.ok(
    panelRect.top >= -1 && panelRect.bottom <= height + 1,
    `${width}px: assistant panel clipped vertically`,
  );
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached" });

  await page.screenshot({
    path: path.join(output, `onair-${width}x${height}.png`),
    fullPage: true,
  });
  assert.deepEqual(errors, [], `${width}px: page errors ${JSON.stringify(errors)}`);
  await page.close();
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(fixture, html);
  let server,
    browser,
    log = "";
  try {
    server = spawn(
      process.execPath,
      [
        path.join(studio, "node_modules/vite/bin/vite.js"),
        "--host",
        "127.0.0.1",
        "--port",
        "46219",
        "--strictPort",
      ],
      { cwd: studio, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    server.stdout.on("data", (d) => (log += d));
    server.stderr.on("data", (d) => (log += d));
    for (let n = 0; n < 100; n++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({ headless: true, executablePath: browserPath });
    for (const viewport of [
      { width: 320, height: 700 },
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 430, height: 860 },
    ])
      await runWidth(browser, viewport.width, viewport.height);
    console.log("PASS mobile livestream audit: 320/360/390/430");
  } finally {
    await browser?.close();
    server?.kill();
    fs.rmSync(fixture, { force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
