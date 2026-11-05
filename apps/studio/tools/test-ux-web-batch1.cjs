const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const fixture = path.join(cwd, "tools/.ux-web-batch1.html");
const output = path.resolve(cwd, "../../output/playwright/ux-web-batch1");
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module">
import React, {useEffect,useState} from 'react'; import {createRoot} from 'react-dom/client';
// Same stylesheet stack and order as src/main.tsx, so the assistant is positioned as in the product.
import '@livento/web-contract/tokens.scss'; import '/src/styles.scss'; import '/src/studio-experience.scss'; import '/src/site/site.scss'; import '/src/styles/_p1-console.scss'; import '/src/styles/_customer-ready.scss'; import '/src/styles/_ui-polish.scss'; import '@livento/web-contract/brand.scss';
import {api} from '/src/api.ts'; import {ActionToast} from '/src/components/ActionToast.tsx';
import {StudioAnalyticsConsent} from '/src/components/StudioAnalyticsConsent.tsx';
import {readStudioAnalyticsPreference,createProductUsageCollector,syncStudioAnalyticsConsent} from '/src/analytics/productUsage.ts';
import {SupportDock} from '/src/site/support/SupportDock.tsx';
import {CustomerFeedbackDialog} from '/src/components/CustomerFeedbackDialog.tsx';
import {PlatformIntegrationCatalog} from '/src/components/platform/PlatformIntegrationCatalog.tsx';
import {ModerationPanel} from '/src/components/ModerationPanel.tsx';
import {Sidebar} from '/src/components/layout.tsx';
const USER='11111111-1111-4111-8111-111111111111',TENANT='22222222-2222-4222-8222-222222222222';
api.setTokens({access_token:'h.'+btoa(JSON.stringify({user_id:USER,exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:900});
const item={platform:{id:'facebook',name:'Facebook',capabilities:{}},state:'requires_partner_approval',active_connection_count:1,configured:true,partner_approved:false,live_control_available:false};
function Harness(){const [notice,setNotice]=useState('Đã lưu'),[error,setError]=useState(false),[feedback,setFeedback]=useState(false),[pref,setPref]=useState(()=>readStudioAnalyticsPreference(USER)),[gate,setGate]=useState('checking');
useEffect(()=>{let live=true;syncStudioAnalyticsConsent(api).then(g=>{if(live){setGate(g);setPref(readStudioAnalyticsPreference(USER))}});return()=>{live=false}},[]);
useEffect(()=>{const open=()=>setFeedback(true); window.addEventListener('livento:open-feedback',open);return()=>window.removeEventListener('livento:open-feedback',open)},[]);
useEffect(()=>{if(gate!=='on')return;const collector=createProductUsageCollector({userID:USER,initialRouteKey:'live-studio',flushDelayMs:0,send:events=>api.request('/workspaces/'+TENANT+'/analytics/product-usage/events',{method:'POST',body:{events},optional:true}).catch(()=>setGate('off'))});return()=>collector.destroy()},[pref,gate]);
return React.createElement(React.Fragment,null,React.createElement('main',{style:{padding:16,paddingBottom:90,maxWidth:'100%'}},
React.createElement(ActionToast,{message:notice,error,onClose:()=>setNotice('')}),
React.createElement('button',{onClick:()=>{setError(true);setNotice('Chưa lưu được. Thử lại')}},'Tạo lỗi'),
React.createElement('button',{onClick:()=>{setNotice('');setError(false)}},'Đổi phiên'),
gate==='on'&&React.createElement(StudioAnalyticsConsent,{preference:pref,client:api,onUnavailable:()=>setGate('off'),onPreferenceChange:()=>setPref(readStudioAnalyticsPreference(USER))}),gate==='on'&&pref==='granted'&&React.createElement(StudioAnalyticsConsent,{mode:'settings',preference:pref,client:api,onUnavailable:()=>setGate('off'),onPreferenceChange:()=>setPref(readStudioAnalyticsPreference(USER))}),
React.createElement(PlatformIntegrationCatalog,{items:[item],selected:'facebook',onSelect:()=>{}}),
React.createElement(ModerationPanel,{items:[],approvalEvents:{},text:'',result:null,busyAction:null,onText:()=>{},onEvaluate:()=>{},onApprove:()=>{}})),
React.createElement(SupportDock),React.createElement(CustomerFeedbackDialog,{open:feedback,tenantID:'fixture',onClose:()=>setFeedback(false)}),
React.createElement('div',{hidden:true},React.createElement(Sidebar,{activeModule:'live-studio',connection:'connected',canOperate:false,onSelect:()=>{}})))}
createRoot(document.getElementById('root')).render(React.createElement(Harness));</script>`;

(async () => {
  const servers = [];
  let browser;
  try {
    fs.writeFileSync(fixture, html);
    fs.mkdirSync(output, { recursive: true });
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
    });
    for (const enabled of [false, true]) {
      const port = enabled ? 46231 : 46230;
      const origin = `http://127.0.0.1:${port}`;
      const server = spawn(
        process.execPath,
        [
          "node_modules/vite/bin/vite.js",
          "--host",
          "127.0.0.1",
          "--port",
          String(port),
          "--strictPort",
        ],
        {
          cwd,
          windowsHide: true,
          stdio: "ignore",
          env: {
            ...process.env,
            VITE_LIVENTO_PRODUCT_USAGE_ENABLED: String(enabled),
            VITE_LIVENTO_SUPPORT_CHAT_ENABLED: "false",
          },
        },
      );
      servers.push(server);
      for (let i = 0; i < 100; i++) {
        try {
          if ((await fetch(origin)).ok) break;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      for (const width of [390, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        let consentCalls = 0,
          eventCalls = 0,
          fail = true,
          unauthenticated = 0;
        const consentMethods = [];
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.route("**/api/v1/**", async (route) => {
          const url = route.request().url();
          const bearer = /^Bearer h\./.test(route.request().headers().authorization || "");
          if (url.endsWith("/analytics/product-usage/consent")) {
            consentCalls++;
            consentMethods.push(route.request().method());
            if (!bearer) unauthenticated++;
            if (route.request().method() === "GET")
              return route.fulfill({ json: { success: true, data: { status: "unset" } } });
            await new Promise((resolve) => setTimeout(resolve, 150));
            return route.fulfill({ status: fail ? 503 : 204, body: "" });
          }
          if (url.endsWith("/analytics/product-usage/events")) {
            eventCalls++;
            if (!bearer) unauthenticated++;
            return route.fulfill({ json: { success: true, data: { accepted: 1 } } });
          }
          return route.fulfill({ status: 401, json: { success: false } });
        });
        await page.route(origin + "/studio?fixture", async (route) =>
          route.fulfill({
            response: await route.fetch({ url: origin + "/tools/.ux-web-batch1.html" }),
          }),
        );
        await page.goto(origin + "/studio?fixture");
        await page.getByText("Facebook · 1 tài khoản đã kết nối", { exact: true }).waitFor();
        await page.getByText("Phát live: Cần hoàn tất cấu hình", { exact: true }).waitFor();
        await page.getByText("Không có bình luận chờ duyệt.", { exact: true }).waitFor();
        assert.equal(await page.getByText("Tự động chặn", { exact: true }).count(), 0);
        await page.waitForTimeout(5100);
        assert.equal(await page.locator(".action-toast").count(), 0);
        await page.getByRole("button", { name: "Tạo lỗi", exact: true }).click();
        await page.waitForTimeout(5100);
        assert.equal(await page.locator(".action-toast[role=alert]").count(), 1);
        await page
          .locator(".action-toast")
          .getByRole("button", { name: "Đóng", exact: true })
          .click();
        assert.equal(await page.locator(".action-toast").count(), 0);
        // Help is the LIVENTO AI assistant (SupportDock). The old "Trợ giúp" menu button is gone and
        // must not come back; the assistant is the single accessible help entry.
        assert.equal(await page.getByRole("button", { name: "Trợ giúp", exact: true }).count(), 0);
        const assistant = page.getByRole("complementary", {
          name: "Trợ lý AI LIVENTO",
          exact: true,
        });
        const launcher = assistant.getByRole("button", {
          name: "Mở Trợ lý AI LIVENTO",
          exact: true,
        });
        const panel = page.getByRole("region", { name: "Trợ lý AI LIVENTO", exact: true });
        assert.equal(await launcher.getAttribute("aria-expanded"), "false");
        assert.equal(await launcher.getAttribute("aria-controls"), "studio-assistant-panel");
        assert.equal(await panel.count(), 0, "assistant starts collapsed");
        // Keyboard: Enter on the focused launcher opens it and moves focus to the composer.
        await launcher.focus();
        await page.keyboard.press("Enter");
        await panel.waitFor();
        // While open, the launcher and the panel's own close button share the close label.
        const closeLauncher = assistant.locator("button.assistant-launcher");
        assert.equal(await closeLauncher.getAttribute("aria-expanded"), "true");
        const composer = panel.getByRole("textbox", { name: "Câu hỏi của bạn", exact: true });
        await page.waitForFunction(() => document.activeElement?.id === "support-message");
        assert.equal(await composer.evaluate((el) => el === document.activeElement), true);
        // Escape closes and returns focus to the control that opened it.
        await page.keyboard.press("Escape");
        await panel.waitFor({ state: "detached" });
        await page.waitForFunction(() =>
          document.activeElement?.matches('.assistant-launcher[aria-expanded="false"]'),
        );
        assert.equal(await launcher.getAttribute("aria-expanded"), "false");
        assert.equal(await launcher.evaluate((el) => el === document.activeElement), true);
        // Reopen, ask: the fixture API refuses, so the real fallback must offer a human route.
        await page.keyboard.press("Enter");
        await panel.waitFor();
        await page.waitForFunction(() => document.activeElement?.id === "support-message");
        await page.keyboard.type("Tôi cần hỗ trợ");
        await page.keyboard.press("Enter");
        const fallback = panel.getByRole("alert");
        await fallback.waitFor();
        assert.equal(
          await fallback
            .getByRole("link", { name: "Gửi yêu cầu hỗ trợ", exact: true })
            .getAttribute("href"),
          "/lien-he",
        );
        assert.equal(
          await fallback
            .getByRole("link", { name: "Email LIVENTO", exact: true })
            .getAttribute("href"),
          "mailto:support@livento.id.vn",
        );
        await fallback.getByRole("button", { name: "Thử lại", exact: true }).waitFor();
        // The question stays in the composer so the person does not retype it.
        assert.equal(await composer.inputValue(), "Tôi cần hỗ trợ");
        // The panel's own close button also restores focus to the opener.
        await panel.getByRole("button", { name: "Thu nhỏ Trợ lý AI LIVENTO", exact: true }).click();
        await panel.waitFor({ state: "detached" });
        await page.waitForFunction(() =>
          document.activeElement?.matches('.assistant-launcher[aria-expanded="false"]'),
        );
        // Feedback keeps its own dialog (opened by the app-level feedback event) and Escape closes it.
        await page.evaluate(() => window.dispatchEvent(new Event("livento:open-feedback")));
        await page.getByRole("dialog").waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "detached" });
        // A pointer press outside the open assistant collapses it.
        await launcher.click();
        await panel.waitFor();
        await page.locator("main").click({ position: { x: 1, y: 1 } });
        await panel.waitFor({ state: "detached" });
        assert.equal(await launcher.getAttribute("aria-expanded"), "false");
        if (enabled) {
          await page.getByRole("button", { name: "Cho phép", exact: true }).waitFor();
          assert.deepEqual(consentMethods, ["GET"], "server consent is read before any prompt");
          assert.equal(eventCalls, 0, "no events before consent");
          await page.getByRole("button", { name: "Cho phép", exact: true }).click();
          await page.getByRole("button", { name: "Đang lưu…", exact: true }).waitFor();
          await page
            .getByRole("alert")
            .filter({ hasText: "Chưa lưu được lựa chọn. Thử lại" })
            .waitFor();
          assert.equal(eventCalls, 0);
          fail = false;
          await page.getByRole("button", { name: "Cho phép", exact: true }).click();
          await page.waitForFunction(
            () =>
              localStorage.getItem(
                "livento.studio.analytics.preference.11111111-1111-4111-8111-111111111111",
              ) === "granted",
          );
          await page.waitForTimeout(200);
          assert.ok(eventCalls > 0);
          assert.equal(unauthenticated, 0, "every consent/event request carries the Bearer JWT");
          // Withdrawal stops events immediately.
          await page.getByRole("button", { name: "Không cho phép", exact: true }).click();
          await page.waitForTimeout(300);
          const afterWithdraw = eventCalls;
          await page.waitForTimeout(1200);
          assert.equal(eventCalls, afterWithdraw, "no events after withdrawal");
        } else {
          assert.equal(await page.getByText("Giúp cải thiện Studio", { exact: true }).count(), 0);
          assert.equal(consentCalls, 0);
          assert.equal(eventCalls, 0);
        }
        if (enabled && width === 1280) {
          // API switched off: one silent GET, no prompt, no POST/events, no toast.
          const off = await browser.newPage({ viewport: { width, height: 900 } });
          const seen = [];
          await off.route("**/api/v1/**", (route) => {
            seen.push(route.request().method() + " " + new URL(route.request().url()).pathname);
            return route.fulfill({
              status: 503,
              json: { success: false, error: { code: "PRODUCT_USAGE_DISABLED", message: "off" } },
            });
          });
          await off.route(origin + "/studio?fixture", async (route) =>
            route.fulfill({
              response: await route.fetch({ url: origin + "/tools/.ux-web-batch1.html" }),
            }),
          );
          await off.goto(origin + "/studio?fixture");
          await off.getByText("Facebook · 1 tài khoản đã kết nối", { exact: true }).waitFor();
          await off.waitForTimeout(1500);
          assert.equal(await off.getByText("Giúp cải thiện Studio", { exact: true }).count(), 0);
          assert.deepEqual(seen, ["GET /api/v1/analytics/product-usage/consent"]);
          await off.close();
        }
        for (const theme of ["light", "dark"]) {
          await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
          await launcher.click();
          await panel.waitFor();
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
          );
          await page.screenshot({
            path: path.join(output, `${enabled ? "on" : "off"}-${width}-${theme}.png`),
            fullPage: true,
          });
          await page.keyboard.press("Escape");
          await panel.waitFor({ state: "detached" });
        }
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          `PASS UX flag=${enabled} width=${width}: consent, toast, help keyboard/focus, connected account, empty moderation, overflow`,
        );
      }
      for (const loggedIn of [true, false]) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        await page.route("**/api/v1/auth/refresh", (route) =>
          route.fulfill({
            status: loggedIn ? 200 : 401,
            json: {
              success: loggedIn,
              data: loggedIn ? { access_token: "fixture", expires_in: 900 } : null,
            },
          }),
        );
        await page.goto(origin + "/tro-giup");
        const header = page.locator(".site-header-actions");
        if (loggedIn) await header.getByRole("link", { name: "Vào Studio", exact: true }).waitFor();
        else {
          const login = header.getByRole("link", { name: "Đăng nhập", exact: true });
          await login.waitFor();
          assert.equal(
            new URL(await login.getAttribute("href"), origin).searchParams.get("returnTo"),
            "/studio",
          );
        }
        await page.close();
      }
    }
  } finally {
    await browser?.close();
    for (const server of servers) server.kill();
    if (fs.existsSync(fixture)) fs.unlinkSync(fixture);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
