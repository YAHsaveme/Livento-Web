const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const studio = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46218";
const fixture = path.join(__dirname, ".visual-studio-shell.html");
const screenshotDirectory = path.join(studio, "test-results", "studio-shell");
const installedBrowser = (environmentName, candidates) =>
  process.env[environmentName] || candidates.find((candidate) => fs.existsSync(candidate));
const chromePath = installedBrowser("LIVENTO_CHROME_PATH", [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
]);
const edgePath = installedBrowser("LIVENTO_EDGE_PATH", [
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
]);
const html = `<!doctype html><html lang="vi"><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {Sidebar, TopBar} from '/src/components/layout.tsx';
import {AccountControls} from '/src/components/AccountControls.tsx';
await import('/src/styles.scss');
await import('/src/studio-experience.scss');
await import('/src/site/site.scss');
await import('/src/styles/_p1-console.scss');
await import('/src/styles/_customer-ready.scss');
const h=React.createElement;
const workspace={id:'workspace-qa',name:'Workspace kiểm thử',slug:'workspace-qa'};
const member={id:'member-qa',tenant_id:workspace.id,user_id:'user-qa',role:'owner',email:'qa-shell@livento.test',full_name:'',is_active:true};
function App(){
  const sidebarAccount=h(AccountControls,{variant:'sidebar',member,workspaceName:workspace.name});
  const topbarAccount=h(AccountControls,{variant:'topbar',member,workspaceName:workspace.name,workspaces:[workspace],activeTenantID:workspace.id});
  return h('div',{className:'app-shell app-shell-studio'},
    h(Sidebar,{activeModule:'live-studio',onSelect:()=>{},connection:'connected',canOperate:true,accountControls:sidebarAccount}),
    h('div',{className:'app-main'},
      h(TopBar,{connection:'connected',onFeedback:()=>{},onRefresh:()=>{},accountControls:topbarAccount}),
      h('main',{id:'studio-main',className:'content-grid'},
        h('section',{className:'module-band studio-surface-band'},
          h('div',{className:'panel',style:{minHeight:'2200px',padding:'24px'}},
            h('h1',null,'Kiểm tra Studio dài'),
            h('div',{className:'button-row'},
              h('button',{className:'action-button',type:'button'},'Lưu thay đổi'),
              h('button',{className:'secondary-button',type:'button'},'Xem trước'),
              h('button',{className:'icon-action',type:'button','aria-label':'Tùy chọn'},'…')),
            h('div',{className:'command-actions',style:{marginTop:'24px'}},
              h('button',{className:'action-button',type:'button'},'Bắt đầu'),
              h('button',{className:'secondary-button',type:'button'},'Tạm dừng')))))));
}
createRoot(document.getElementById('root')).render(h(App));
</script></body></html>`;

function alignedAndContained(metrics, width) {
  assert.equal(
    metrics.documentOverflow,
    false,
    `${width}px: document must not overflow horizontally`,
  );
  for (const cluster of metrics.clusters) {
    for (let left = 0; left < cluster.length; left++) {
      for (let right = left + 1; right < cluster.length; right++) {
        const a = cluster[left];
        const b = cluster[right];
        const horizontalOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const verticalOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        assert.ok(horizontalOverlap <= 0 || verticalOverlap <= 0, `${width}px: controls overlap`);
        if (Math.abs(a.top - b.top) <= 1)
          assert.ok(Math.abs(a.center - b.center) <= 1, `${width}px: same-row centers differ`);
      }
    }
  }
}

async function inspectControls(page, width) {
  const metrics = await page.evaluate(() => ({
    documentOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    innerWidth: window.innerWidth,
    shellWidth: document.querySelector(".app-shell").getBoundingClientRect().width,
    mainWidth: document.querySelector(".app-main").getBoundingClientRect().width,
    sidebarWidth: document.querySelector(".sidebar").getBoundingClientRect().width,
    clusters: [...document.querySelectorAll(".button-row,.command-actions,.top-actions")].map(
      (row) =>
        [...row.querySelectorAll("button,a,select,summary")]
          .filter((control) => {
            const style = getComputedStyle(control);
            return style.display !== "none" && style.visibility !== "hidden";
          })
          .map((control) => {
            const rect = control.getBoundingClientRect();
            return {
              left: rect.left,
              right: rect.right,
              top: rect.top,
              bottom: rect.bottom,
              center: rect.top + rect.height / 2,
            };
          }),
    ),
  }));
  alignedAndContained(metrics, width);
  if (width <= 920) {
    assert.ok(
      Math.abs(metrics.shellWidth - metrics.innerWidth) <= 1,
      `${width}px: shell is narrow`,
    );
    assert.ok(
      Math.abs(metrics.mainWidth - metrics.innerWidth) <= 1,
      `${width}px: content is narrow`,
    );
    assert.ok(
      Math.abs(metrics.sidebarWidth - metrics.innerWidth) <= 1,
      `${width}px: navigation is narrow`,
    );
    const advancedSummary = await page.locator(".advanced-nav > summary").evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      textVisible: [...element.querySelectorAll("span")].some(
        (span) => getComputedStyle(span).display !== "none",
      ),
    }));
    assert.ok(
      Math.abs(advancedSummary.width - 44) <= 1,
      `${width}px: advanced control is not 44px`,
    );
    assert.equal(
      advancedSummary.textVisible,
      false,
      `${width}px: advanced label overlaps navigation`,
    );
  }
}

async function inspectDesktopShell(page, width, height) {
  await page.locator(".advanced-nav > summary").click();
  const operatorTools = page.locator(".advanced-nav details > summary");
  if (await operatorTools.count()) await operatorTools.click();
  const sidebar = page.locator(".sidebar");
  const footer = page.locator(".sidebar-footer");
  const navigation = page.locator(".sidebar-navigation-region");
  for (const scrollTop of [0, 900, 1800]) {
    await page.evaluate((top) => window.scrollTo(0, top), scrollTop);
    await page.waitForTimeout(50);
    const geometry = await sidebar.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const shell = element.closest(".app-shell").getBoundingClientRect();
      const style = getComputedStyle(element);
      const bodyStyle = getComputedStyle(document.body);
      return {
        top: rect.top,
        height: rect.height,
        position: style.position,
        marginTop: style.marginTop,
        marginBottom: style.marginBottom,
        insetTop: style.top,
        insetBottom: style.bottom,
        bodyPaddingTop: bodyStyle.paddingTop,
        bodyPaddingBottom: bodyStyle.paddingBottom,
        innerHeight: window.innerHeight,
        shellTop: shell.top,
        shellBottom: shell.bottom,
        scrollY: window.scrollY,
        documentHeight: document.documentElement.scrollHeight,
      };
    });
    assert.equal(geometry.position, "sticky");
    assert.ok(
      Math.abs(geometry.top) <= 1,
      `${width}x${height}: sidebar top drifted ${JSON.stringify({ scrollTop, geometry })}`,
    );
    assert.ok(
      Math.abs(geometry.height - height) <= 1,
      `${width}x${height}: sidebar height drifted`,
    );
    assert.equal(await footer.isVisible(), true, `${width}x${height}: footer hidden`);
    const footerGeometry = await footer.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const sidebarRect = element.closest(".sidebar").getBoundingClientRect();
      return { bottomGap: sidebarRect.bottom - rect.bottom };
    });
    assert.ok(
      footerGeometry.bottomGap >= 0 && footerGeometry.bottomGap <= 24,
      `${width}x${height}: account footer is not pinned to the rail bottom ${JSON.stringify(footerGeometry)}`,
    );
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const before = await navigation.evaluate((element) => ({
    scrollTop: element.scrollTop,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    overflowY: getComputedStyle(element).overflowY,
  }));
  assert.ok(
    before.scrollHeight > before.clientHeight,
    `${width}x${height}: navigation is not scrollable`,
  );
  assert.equal(before.overflowY, "auto");
  await navigation.hover();
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(80);
  const after = await navigation.evaluate((element) => element.scrollTop);
  assert.ok(after > before.scrollTop, `${width}x${height}: navigation did not consume the wheel`);
  assert.equal(
    await page.evaluate(() => window.scrollY),
    0,
    `${width}x${height}: wheel moved document`,
  );
}

async function runBrowser(browser, name) {
  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 768, height: 900 },
    { width: 1000, height: 800 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(origin + "/tools/.visual-studio-shell.html", {
      waitUntil: "networkidle",
    });
    if ((await page.locator(".sidebar").count()) === 0)
      throw new Error(
        `${name} ${width}px fixture failed: ${JSON.stringify({ status: response?.status(), errors, body: await page.locator("body").innerText() })}`,
      );
    await inspectControls(page, width);
    assert.equal(
      await page.getByRole("button", { name: "Đăng xuất", exact: true }).isVisible(),
      true,
    );
    if (width === 1000)
      assert.equal(
        await page.locator(".sidebar-account-avatar").isVisible(),
        true,
        "compact avatar hidden",
      );
    if (width >= 1280) await inspectDesktopShell(page, width, height);
    assert.deepEqual(errors, [], `${name} ${width}px page errors`);
    if ([390, 1280, 1440].includes(width)) {
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        const navigation = document.querySelector(".sidebar-navigation-region");
        if (navigation) navigation.scrollTop = 0;
      });
      await page.screenshot({
        path: path.join(screenshotDirectory, `shell-${name.toLowerCase()}-${width}x${height}.png`),
        fullPage: true,
      });
    }
    await page.close();
  }
}

(async () => {
  fs.mkdirSync(screenshotDirectory, { recursive: true });
  fs.writeFileSync(fixture, html);
  const server = spawn(
    process.execPath,
    [path.join(studio, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", "46218"],
    { cwd: studio, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  server.stdout.on("data", (data) => (log += data));
  server.stderr.on("data", (data) => (log += data));
  const browsers = [];
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const chrome = await chromium.launch({ headless: true, executablePath: chromePath });
    browsers.push(chrome);
    await runBrowser(chrome, "Chromium");
    let edge = null;
    try {
      edge = await chromium.launch({
        headless: true,
        executablePath: edgePath,
        channel: edgePath ? undefined : "msedge",
      });
    } catch (error) {
      console.log(`Edge unavailable: ${error.message.split("\n")[0]}`);
    }
    if (edge) {
      browsers.push(edge);
      await runBrowser(edge, "Edge");
    }
    console.log(
      "Studio shell visual checks passed: 390/768/1000/1280/1440; long-page and independent navigation scroll at 1280x800 and 1440x900.",
    );
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
    server.kill();
    fs.rmSync(fixture, { force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
