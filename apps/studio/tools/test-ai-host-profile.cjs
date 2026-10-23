const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46224";
const fixture = path.join(__dirname, ".ai-host-profile.html");
fs.writeFileSync(
  fixture,
  `<!doctype html><html lang="vi"><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {AIHostPanel} from '/src/components/AIHostPanel.tsx';
import {canEditAIHost} from '/src/components/aiHostProfileRules.ts';
import {createHostsActions} from '/src/features/studio-actions/hosts.ts';
import {aiConfigs} from '/src/mockData.ts';
import {api} from '/src/api.ts';
await import('/src/styles.scss');
api.baseURL=location.origin+'/api/v1';
function Fixture(){
const [hosts,setHosts]=React.useState([{id:'host-test',tenant_id:'tenant-test',name:'Trúc Ly',description:'Mô tả cũ',avatar_url:'avatar.png',status:'active'}]);
const actions=createHostsActions({activeTenantID:'tenant-test',activeHost:hosts[0],setHosts});
window.hosts=hosts;
return React.createElement(AIHostPanel,{hosts,configs:[],activeHost:hosts[0],activeConfig:aiConfigs[0],volume:80,backgroundMusic:false,busyAction:null,canEdit:canEditAIHost(new URLSearchParams(location.search).get('role')||undefined),onUpdateHost:actions.updateAIHost,onVolume:()=>{},onBackgroundMusic:()=>{},onCreateHost:()=>{},onCreateConfig:()=>{},onActivateConfig:()=>{}});
}
createRoot(document.getElementById('root')).render(React.createElement(Fixture));
</script></body></html>`,
);
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46224",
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
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      let calls = 0,
        status = 0,
        release;
      await page.route("**/api/v1/workspaces/tenant-test/ai-hosts/host-test", async (route) => {
        calls++;
        assert.equal(route.request().method(), "PUT");
        const body = route.request().postDataJSON();
        assert.deepEqual(Object.keys(body).sort(), ["description", "name"]);
        if (status) return route.fulfill({ status, json: { error: "private backend detail" } });
        await new Promise((resolve) => (release = resolve));
        // ai-host-service omits an empty description in its response.
        const { description, ...fields } = body;
        return route.fulfill({
          json: {
            id: "host-test",
            tenant_id: "tenant-test",
            ...fields,
            ...(description ? { description } : {}),
          },
        });
      });
      for (const role of ["owner", "admin"]) {
        await page.goto(origin + "/tools/.ai-host-profile.html?role=" + role);
        await page.getByRole("button", { name: "Đổi tên", exact: true }).click();
        await page
          .getByText("Tên này dùng trong lời giới thiệu của người dẫn.", { exact: false })
          .waitFor();
        const validationCalls = calls;
        await page.getByLabel("Tên người dẫn", { exact: true }).fill(" A ");
        await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
        await page.getByRole("alert").filter({ hasText: "2 đến 120 ký tự" }).waitFor();
        assert.equal(calls, validationCalls);
        await page.getByLabel("Tên người dẫn", { exact: true }).fill("  Trúc Mai  ");
        await page.getByLabel("Mô tả ngắn", { exact: true }).fill("  Dẫn chương trình  ");
        const before = calls;
        await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
        const saving = page.getByRole("button", { name: "Đang lưu…", exact: true });
        await saving.waitFor();
        assert.equal(await saving.isDisabled(), true);
        await page.getByRole("form", { name: "Sửa hồ sơ người dẫn" }).evaluate((form) => {
          form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
          form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        });
        await page.waitForFunction(() => !!window.hosts);
        assert.equal(calls, before + 1);
        release();
        await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
        await page.getByRole("heading", { name: "Trúc Mai", exact: true }).waitFor();
        const host = await page.evaluate(() => window.hosts[0]);
        assert.equal(host.description, "Dẫn chương trình");
        assert.equal(host.avatar_url, "avatar.png");
        assert.equal(host.status, "active");
        await page.getByRole("button", { name: "Đổi tên", exact: true }).click();
        await page.getByLabel("Mô tả ngắn", { exact: true }).fill("");
        await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
        await saving.waitFor();
        release();
        await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
        assert.equal(await page.evaluate(() => window.hosts[0].description), "");
        await page.getByRole("button", { name: "Đổi tên", exact: true }).click();
        assert.equal(await page.getByLabel("Mô tả ngắn", { exact: true }).inputValue(), "");
        await page.getByRole("button", { name: "Hủy", exact: true }).click();
      }
      for (const code of [400, 403, 503]) {
        status = code;
        await page.getByRole("button", { name: "Đổi tên", exact: true }).click();
        await page.getByLabel("Tên người dẫn", { exact: true }).fill("Tên chưa lưu");
        await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
        const alert = page.getByRole("alert");
        await alert.waitFor();
        assert.match(await alert.innerText(), code === 403 ? /quyền/ : /Chưa lưu được/);
        assert.equal(
          await page.getByLabel("Tên người dẫn", { exact: true }).inputValue(),
          "Tên chưa lưu",
        );
        await page.getByRole("heading", { name: "Trúc Mai", exact: true }).waitFor();
        const out = path.resolve(cwd, "../../output/playwright/ai-host-profile");
        fs.mkdirSync(out, { recursive: true });
        await page.screenshot({ path: path.join(out, `${width}-${code}.png`), fullPage: true });
        await page.getByRole("button", { name: "Hủy", exact: true }).click();
      }
      for (const role of ["member", "viewer", "operator", "content", "moderator", ""]) {
        await page.goto(origin + "/tools/.ai-host-profile.html?role=" + role);
        await page.getByRole("heading", { name: "Trúc Ly", exact: true }).waitFor();
        assert.equal(await page.getByRole("button", { name: "Đổi tên", exact: true }).count(), 0);
        assert.equal(await page.getByRole("form", { name: "Sửa hồ sơ người dẫn" }).count(), 0);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log(
      "AI host profile journeys passed: owner/admin rename, preserved fields, duplicate submit, 400/403/503, read-only membership at 390/1280px",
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
