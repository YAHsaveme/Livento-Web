// Real-App layout MEASUREMENT for the new-account screens (workspace wording, Facebook status, retry, no-minutes notice).
// Fixtures only. Screenshots go to NEWACCT_SHOT_DIR (default: 023-prep/.../screens when it exists).
// Collects layout findings per screen and width; NEWACCT_STRICT=1 (default) fails when any exist.
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const studio = path.resolve(__dirname, "..");
const port = 46251;
const origin = `http://127.0.0.1:${port}`;
const dir =
  process.env.NEWACCT_SHOT_DIR ||
  path.resolve(studio, "../../../023-prep/BUSINESS_MODEL_2026-11/screens");
const keep = Boolean(process.env.NEWACCT_SHOT_DIR) || fs.existsSync(dir);
const jwtBody = (claims) =>
  Buffer.from(JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + 900 })).toString(
    "base64url",
  );
const appHtml = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {api} from '/src/api.ts'; import * as data from '/src/mockData.ts';
import App from '/src/App.tsx';
await import('@livento/web-contract/tokens.scss'); await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/site/site.scss'); await import('/src/styles/_p1-console.scss'); await import('/src/styles/_customer-ready.scss'); await import('/src/styles/_ui-polish.scss'); await import('@livento/web-contract/brand.scss');
await import('/src/components/studio/guided-studio.scss');
const q = new URL(location.href).searchParams;
const conn = q.get('conn') || 'dev';
const tenant = data.workspaces[0].id;
const stream = {...data.streams[0], id:'s-1', tenant_id:tenant, platform:'facebook', external_session_id:'facebook-live', status:'draft', metadata:{ai_host_ids:[data.aiHosts[0].id]}};
for (const name of Object.keys(api)) if(typeof api[name]==='function') api[name]=async()=>{throw new Error('Unconfigured fixture: '+name)};
const access = {dev:{allowed:true,mode:'DEVELOPMENT_TEST'}, prod:{allowed:true,mode:'PRODUCTION'}, blocked:{allowed:false,mode:'DEVELOPMENT_TEST',blocked_reason:'required_permissions_missing',missing_permissions:['pages_read_user_content','pages_read_engagement','pages_manage_metadata']}}[conn];
const connection = {id:'c1',tenant_id:tenant,platform:'facebook',external_account_id:'1029384756',account_name:'Cửa hàng thời trang Livento Hà Nội',status:'active',facebook_comment_access:access,created_at:'2026-11-01T00:00:00Z',updated_at:'2026-11-01T00:00:00Z'};
const caps = new Proxy({}, {get:()=>true});
const integration = {platform:{id:'facebook',name:'Facebook',category:'social',access_level:'oauth',connection_modes:['oauth'],capabilities:caps},state:conn==='none'?'not_connected':'connected',configured:true,partner_approved:true,rtmp_enabled:true,webhook_configured:true,connection_count:conn==='none'?0:1,active_connection_count:conn==='none'?0:1,oauth_adapter_available:true,live_control_available:true};
const mocks={listWorkspaces:data.workspaces,listMembers:[{...data.members[0],user_id:'owner-test',role:'owner'}],listAIHosts:data.aiHosts,listAIConfigs:data.aiConfigs,listStreams:[stream],getStream:stream,listModerationQueue:{items:[]},getBudgetSummary:data.budgetSummary,
getLiveCreditSummary: q.get('credit')==='none' ? {kind:'ready',summary:{balance_ms:0,granted_ms:0,used_ms:0,outstanding_lease_ms:0,sessions:[],last_adjustment:null}} : {kind:'ready',summary:{balance_ms:3600000,granted_ms:3600000,used_ms:0,outstanding_lease_ms:0,sessions:[],last_adjustment:null}},
listPlatformIntegrations:{tenant_id:tenant,generated_at:'2026-11-01T00:00:00Z',items:[integration]},listPlatformConnections:conn==='none'?[]:[connection],listInvitations:[],getAIRuntimeHealth:{ok:true},getAIRuntimeSession:null,listAIRuntimeAvatars:[],listLiveKitEgress:[],listBroadcastDestinations:[],listCommentRelayGrants:[],getLiveAvatarHealth:null,getLiveAvatarSession:null,listStudioMedia:[],listSessionAssets:[],mintAIRuntimeMediaSources:{sources:[]},listTTSVoiceProfiles:[],getProduct:null,listProducts:[],getSessionProducts:{session_id:'s-1',product_ids:[],locked:false},getMerchantScriptGeneration:{status:'idle',products:[]},getFacebookLiveBinding:null,getAIRuntimeExecution:null,getMerchantPreparation:null,getStreamReadiness:{session_id:'s-1',status:'draft',blockers:[],evidence_source:'server_verified'}};
for(const [name,result] of Object.entries(mocks)) api[name]=async()=>result;
const setup=q.get('setup');
if(setup){api.listWorkspaces=async()=>setup==='onboarding'?[]:data.workspaces;if(setup!=='onboarding'){api.listAIHosts=async()=>[];api.listAIConfigs=async()=>[];api.listStreams=async()=>[];api.createAIHost=()=>setup==='preparing'?new Promise(()=>{}):Promise.reject(new Error('fixture'));}}
api.buildPlatformAuthorizationURL=async()=>{throw new Error('Request failed: app not active, feature unavailable')};
api.checkGateway=async()=>{api.mode='connected';return 'connected'};
api.setTokens({access_token:'h.'+btoa(JSON.stringify({sub:'owner-test',email_verified:true,legal_version:'2026-10-21',exp:Math.floor(Date.now()/1000)+3600}))+'.s',expires_in:3600});
createRoot(document.getElementById('root')).render(React.createElement(App));
</script></body></html>`;
const htmlFile = path.join(studio, "tools/.newacct-app-preview.html");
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
const findings = [];
const note = (screen, width, text) => {
  findings.push(`${screen} @${width}: ${text}`);
  console.log("FINDING", screen, width, text);
};

async function measure(page, screen, width, scope = "body") {
  const m = await page.evaluate(
    ({ scope }) => {
      const vw = document.documentElement.clientWidth;
      const root = document.querySelector(scope) || document.body;
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
      };
      const name = (el) =>
        (el.tagName + "." + String(el.className).split(" ").join(".")).slice(0, 60) +
        " '" +
        (el.textContent || "").trim().slice(0, 30) +
        "'";
      const wide = [...root.querySelectorAll("*")]
        .filter(visible)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.right > vw + 1 || r.left < -1;
        })
        .map(name);
      const small = [
        ...root.querySelectorAll("button, a[href], input:not([type=checkbox]), select"),
      ]
        .filter(visible)
        .filter((el) => !el.closest(".site-footer, footer"))
        .filter(
          (el) =>
            !/nav-item|studio-gate-brand|site-brand|auth-back-link/.test(String(el.className)),
        )
        .filter((el) => el.getBoundingClientRect().height < 43.5)
        .map((el) => name(el) + " h=" + Math.round(el.getBoundingClientRect().height));
      const clipped = [...root.querySelectorAll("label span, h1, h2, h3, button, small, p")]
        .filter(visible)
        .filter(
          (el) =>
            el.scrollWidth > el.clientWidth + 1 &&
            getComputedStyle(el).display !== "inline" &&
            getComputedStyle(el).textOverflow !== "ellipsis",
        )
        .map(name);
      return {
        overflow: document.documentElement.scrollWidth > vw + 1,
        wide: wide.slice(0, 5),
        small,
        clipped,
      };
    },
    { scope },
  );
  if (m.overflow) note(screen, width, "horizontal page overflow");
  if (m.wide.length) note(screen, width, "outside viewport: " + m.wide.join(" | "));
  if (width === 390 && m.small.length)
    note(screen, width, "tap target <44px: " + m.small.join(" | "));
  if (m.clipped.length) note(screen, width, "clipped text: " + m.clipped.join(" | "));
}
async function shot(page, name, width) {
  if (!keep) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `newacct-${name}-${width}.png`), fullPage: true });
}

(async () => {
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 300 && !ready; i++) {
      if (server.exitCode !== null) throw new Error(output);
      try {
        ready = (await fetch(origin)).ok;
      } catch {}
      if (!ready) await new Promise((r) => setTimeout(r, 100));
    }
    if (!ready) throw new Error(output);
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/src/site/site.scss", async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          body: (await response.text()).replaceAll("navigation: auto", "navigation: none"),
        });
      });
      const exchange = { platform: "facebook", connections: [] };
      await page.route("**/api/v1/**", async (route) => {
        const p = new URL(route.request().url()).pathname;
        const ok = (data) => route.fulfill({ json: { success: true, data } });
        if (p.endsWith("/auth/refresh"))
          return ok({
            access_token: `h.${jwtBody({ user_id: "owner-test", email_verified: true })}.f`,
            expires_in: 900,
          });
        if (p.endsWith("/oauth/exchange")) return ok(exchange);
        if (p.endsWith("/billing/entitlements"))
          return ok({
            tenant_id: "t",
            plan_code: "free",
            plan_catalog_version: 1,
            status: "active",
            provider: "none",
            plan_snapshot: {},
            entitlements_snapshot: {},
            updated_at: "2026-11-01T00:00:00Z",
          });
        return route.fulfill({
          status: 404,
          json: { success: false, error: { code: "NOT_FOUND", message: "x" } },
        });
      });
      await page.route(origin + "/studio**", async (route) => {
        const response = await route.fetch({ url: origin + "/tools/" + path.basename(htmlFile) });
        return route.fulfill({ response });
      });
      const step = async (label, fn) => {
        try {
          await fn();
        } catch (e) {
          note(label, width, "HARNESS: " + String(e.message).split("\n")[0].slice(0, 160));
        }
      };

      await step("register", async () => {
        await page.goto(origin + "/dang-ky", { waitUntil: "networkidle" });
        await page.getByLabel("Họ và tên").fill("Nguyễn Văn An");
        await page.getByLabel(/Email/).first().fill("an@example.vn");
        await page.locator("form button[type=submit]").first().click();
        await page.getByText("Vui lòng nhập tên không gian làm việc.").waitFor();
        await shot(page, "register", width);
        await measure(page, "register", width, "main");
        const lab = await page.evaluate(() => {
          const l = document.querySelector("label[for=register-workspace] span");
          const i = document.querySelector("#register-workspace");
          const a = l.getBoundingClientRect(),
            b = i.getBoundingClientRect();
          return {
            lines: Math.round(a.height / parseFloat(getComputedStyle(l).lineHeight)),
            left: Math.abs(a.left - b.left),
          };
        });
        if (lab.lines > 1 || lab.left > 1) note("register", width, "label " + JSON.stringify(lab));
      });

      const req = {
        tenantID: "71000000-0000-4000-8000-000000000001",
        platform: "facebook",
        state: "st1",
      };
      for (const [name, search] of [
        ["oauth-denied", "?error=access_denied&error_description=User+denied"],
        [
          "oauth-tester",
          "?error=access_denied&error_description=App+not+active+feature+unavailable",
        ],
        ["oauth-nopage", "?code=abc&state=st1"],
      ])
        await step(name, async () => {
          await page.evaluate(
            (r) =>
              sessionStorage.setItem(
                "livento.platform_oauth_request",
                JSON.stringify({ ...r, createdAt: Date.now() }),
              ),
            req,
          );
          await page.goto(origin + "/platforms/oauth/callback" + search, {
            waitUntil: "networkidle",
          });
          await page.getByRole("link", { name: "Thử lại", exact: true }).waitFor();
          await shot(page, name, width);
          await measure(page, name, width, "main");
        });

      const studioScreen = async (name, query, ready) =>
        step(name, async () => {
          await page.goto(origin + "/studio" + query, { waitUntil: "networkidle" });
          await ready();
          await page.waitForTimeout(300);
          await shot(page, name, width);
          await measure(page, name, width);
        });
      await studioScreen("onboarding", "?setup=onboarding", () =>
        page.getByRole("heading", { name: "Tạo không gian làm việc đầu tiên" }).waitFor(),
      );
      await studioScreen("firstrun-preparing", "?setup=preparing", () =>
        page.getByRole("heading", { name: /Đang chuẩn bị không gian làm việc/ }).waitFor(),
      );
      await studioScreen("firstrun-retry", "?setup=retry", () =>
        page.getByRole("button", { name: "Thử lại", exact: true }).waitFor(),
      );
      await studioScreen("workspace-summary", "?module=workspace", () =>
        page
          .getByText(/Không gian làm việc và nhóm làm việc/)
          .first()
          .waitFor(),
      );
      for (const c of ["dev", "prod", "blocked", "none"])
        await studioScreen(`platform-${c}`, `?module=platform&conn=${c}`, async () => {
          await page.getByRole("heading", { name: "Các nền tảng livestream" }).waitFor();
          const fb = page.getByRole("button", { name: /Facebook/ }).first();
          if (await fb.count()) await fb.click().catch(() => {});
          await page.waitForTimeout(300);
          const rows = await page.evaluate(() =>
            [...document.querySelectorAll(".platform-account-row")].map((row) => {
              const k = [...row.children].map((c) => c.getBoundingClientRect());
              const r = row.getBoundingClientRect();
              return {
                rowRight: Math.round(r.right),
                h: Math.round(r.height),
                kids: k.map((x) => [Math.round(x.left), Math.round(x.right), Math.round(x.top)]),
              };
            }),
          );
          if (c !== "none" && !rows.length)
            note(`platform-${c}`, width, "account row not rendered");
          console.log(`ROWS platform-${c}@${width}`, JSON.stringify(rows));
        });
      await step("platform-toast", async () => {
        await page.goto(origin + "/studio?module=platform&conn=none", { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "Các nền tảng livestream" }).waitFor();
        const fb = page.getByRole("button", { name: /Facebook/ }).first();
        if (await fb.count()) await fb.click().catch(() => {});
        await page.getByRole("button", { name: /^Kết nối Facebook/ }).click();
        await page.locator(".action-toast button", { hasText: "Thử lại" }).waitFor();
        await shot(page, "platform-toast", width);
        await measure(page, "platform-toast", width, ".action-toast");
        const t = await page.evaluate(() => {
          const el = document.querySelector(".action-toast");
          const toast = el.getBoundingClientRect();
          const next = el.nextElementSibling?.getBoundingClientRect();
          const prev = el.previousElementSibling?.getBoundingClientRect();
          const btns = [...el.querySelectorAll("button")].map((b) => {
            const r = b.getBoundingClientRect();
            return { top: Math.round(r.top), h: Math.round(r.height) };
          });
          return {
            coversNext: next ? toast.bottom > next.top + 1 : false,
            coversPrev: prev ? toast.top < prev.bottom - 1 : false,
            btns,
          };
        });
        if (t.coversNext || t.coversPrev)
          note("platform-toast", width, "toast overlaps neighbour " + JSON.stringify(t));
        if (new Set(t.btns.map((b) => b.top)).size > 1)
          note("platform-toast", width, "toast buttons not on one row " + JSON.stringify(t.btns));
      });
      await step("no-minutes", async () => {
        await page.goto(origin + "/studio?credit=none", { waitUntil: "networkidle" });
        await page.locator(".trial-notice[role=status]").first().waitFor({ timeout: 15000 });
        await page.waitForTimeout(300);
        await shot(page, "no-minutes", width);
        await measure(page, "no-minutes", width);
        const n = await page.evaluate(() => {
          const p = document.querySelector(".trial-notice[role=status]");
          const a = p.querySelector("a");
          const pr = p.getBoundingClientRect(),
            ar = a.getBoundingClientRect(),
            host = p.parentElement.getBoundingClientRect(),
            prev = p.previousElementSibling?.getBoundingClientRect(),
            next = p.nextElementSibling?.getBoundingClientRect();
          return {
            left: Math.round(pr.left - host.left),
            right: Math.round(host.right - pr.right),
            linkH: Math.round(ar.height),
            gapPrev: prev ? Math.round(pr.top - prev.bottom) : null,
            gapNext: next ? Math.round(next.top - pr.bottom) : null,
            border: getComputedStyle(p).borderTopWidth,
            maxWidth: getComputedStyle(p).maxWidth,
            hostW: Math.round(host.width),
            pW: Math.round(pr.width),
          };
        });
        console.log("NOMIN", width, JSON.stringify(n));
        if (width === 390 && n.linkH < 44)
          note("no-minutes", width, "link height " + n.linkH + "px (<44)");
        if (Math.abs(n.left - n.right) > 1)
          note("no-minutes", width, "notice not symmetric in its column " + JSON.stringify(n));
      });
      if (errors.length) note("all", width, "page errors: " + errors.slice(0, 2).join(" | "));
      await ctx.close();
    }
    console.log(
      findings.length ? `FINDINGS ${findings.length}` : "PASS new-account layout 390/1280",
    );
    if (findings.length && process.env.NEWACCT_STRICT !== "0") process.exitCode = 1;
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(htmlFile, { force: true });
  }
})();
