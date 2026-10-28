// Run from repository root: node --test apps/studio/tests/platformAdminCustomerReveal.test.mjs
// Before running, navigate the dedicated Livento browser to http://127.0.0.1:5179/__w7a
// once the local server starts. Installed Vite and Playwright are resolved from Studio.
// Connects only to the dedicated Livento CDP browser; all contacts are synthetic.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const root = resolve(process.cwd(), "apps/studio");
const require = createRequire(pathToFileURL(`${root}/package.json`));
const { createServer } = await import(pathToFileURL(require.resolve("vite")).href);
const { chromium } = require("playwright");
const origin = "http://127.0.0.1:5179";
const raw = "w7a-synthetic@example.invalid";
const entry = `
import React, {useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {CustomerDetailPanel, customerDetailError} from '/src/features/platform-admin/views/CustomerDetailPanel.tsx';
import {platformSession,hasPlatformClaim} from '/src/features/platform-admin/session.ts';
import {PlatformReadError,readDashboard} from '/src/features/platform-admin/client.ts';
import {readAdminCustomerDetail,readTenantCreditSummary} from '/src/features/platform-admin/mockData.ts';
import {PlatformAdminDashboard} from '/src/features/platform-admin/PlatformAdminDashboard.tsx';
const root=createRoot(document.getElementById('root'));
window.brandShell=(theme,auth)=>{localStorage.setItem('livento.platform_admin.theme',theme);platformSession.set(auth?token():'');flushSync(()=>root.render(React.createElement(PlatformAdminDashboard,{key:theme+'|'+auth})));};
const A='71000000-0000-4000-8000-000000000010', B='71000000-0000-4000-8000-000000000011';
let id=A, mounted=true, pending=[], calls=[], modes={}, revision=0;
function token(subject='synthetic-a',exp=Math.floor(Date.now()/1000)+600,nonce='a') {
 return 'synthetic.'+btoa(JSON.stringify({sub:subject,exp,nonce,role:'platform_admin',token_type:'platform_admin',iss:'livento-platform-admin',aud:'livento-platform-admin-api'}))+'.unsigned';
}
async function readData(id){const d=await readAdminCustomerDetail('',id);d.customer.name=id===A?'Synthetic A':'Synthetic B';d.customer.workspaces=d.customer.workspaces.slice(0,1).map(w=>({...w,id:id===A?A:B,name:id===A?'Workspace A':'Workspace B'}));return d;}
function remote(kind,key,signal,make){calls.push({kind,key,signal});if(modes[kind]==='defer')return new Promise((res,rej)=>pending.push({kind,key,res,rej,signal,make}));if(kind==='reveal'&&modes.error)return Promise.reject(new PlatformReadError(modes.error));return Promise.resolve().then(make);}
const api={read:(id,s)=>remote('read',id,s,()=>readData(id)),credit:(id,s)=>remote('credit',id,s,async()=>({...await readTenantCreditSummary('',id),balance_ms:id===A?111*60000:222*60000})),reveal:(id,input,s)=>remote('reveal',id,s,()=>({customer_id:id,field:input.field,value:'${raw}',disclosed_at:'2026-10-26T00:00:00Z',disclosure_id:'synthetic'}))};
function App(){const t=useSyncExternalStore(platformSession.subscribe,platformSession.read);return mounted&&hasPlatformClaim(t)?React.createElement(CustomerDetailPanel,{key:t+'|'+id,customerId:id,api,onClose:()=>{mounted=false;render();}}):React.createElement('p',null,'Masked / expired');}
function render(){flushSync(()=>root.render(React.createElement(App)));}
window.w7a={A,B,token,reset(initialModes={}){pending=[];calls=[];modes=initialModes;id=A;mounted=true;platformSession.set(token('synthetic-a',undefined,String(++revision)));render();},select(next){id=next;render();},mode(k,v){modes[k]=v;},async settle(kind){for(const p of pending.filter(p=>p.kind===kind)){p.res(await p.make());}pending=pending.filter(p=>p.kind!==kind);},aborted(kind){return calls.filter(c=>c.kind===kind).map(c=>c.signal.aborted);},count(kind){return calls.filter(c=>c.kind===kind).length;},session(subject,exp,nonce){platformSession.set(subject===''?'':token(subject,exp,nonce));render();},mount(value){mounted=value;render();},error:status=>customerDetailError(new PlatformReadError(status),'reveal'),async lock(){let count=0;const saved=window.fetch;window.fetch=()=>{count++;throw Error('HTTP forbidden');};try{await readDashboard(token(),{from:'2026-10-05T00:00:00Z',to:'2026-10-06T00:00:00Z',limit:25,offset:0},new AbortController().signal);return {status:200,count};}catch(e){return {status:e.status,count};}finally{window.fetch=saved;}}};
window.w7a.reset();`;

test("W7a synthetic browser characterization", { timeout: 180000 }, async (t) => {
  const server = await createServer({
    root,
    configFile: false,
    // Source-route behavior only: CSS and PWA registration are outside this fixture.
    // This is not a production-build, contrast, or visual acceptance claim.
    plugins: [
      (await import(pathToFileURL(require.resolve("@vitejs/plugin-react")).href)).default(),
      {
        name: "w7a-fixture",
        enforce: "pre",
        resolveId(id) {
          if (id === "/__w7a-entry.js") return "\0w7a";
          if (/\.scss$/.test(id)) return "\0w7a-empty.js";
          if (id === "virtual:pwa-register") return "\0w7a-pwa";
        },
        load(id) {
          if (id === "\0w7a") return entry;
          if (id === "\0w7a-empty.js") return "export {}";
          if (id === "\0w7a-pwa") return "export const registerSW=()=>()=>Promise.resolve()";
        },
      },
    ],
    optimizeDeps: {
      include: ["react", "react-dom/client", "react-dom", "lucide-react"],
      entries: [],
      noDiscovery: true,
    },
    define: {
      "import.meta.env.VITE_P0_PLATFORM_ADMIN_ENABLED": "false",
      "import.meta.env.VITE_P0_PLATFORM_ADMIN_MOCK": "false",
    },
    server: { host: "127.0.0.1", port: 5179, strictPort: true, hmr: false },
  });
  server.middlewares.use(async (req, res, next) => {
    if (req.url !== "/__w7a") return next();
    res.setHeader("Content-Type", "text/html");
    res.end(
      await server.transformIndexHtml(
        req.url,
        '<!doctype html><html lang="vi"><head><title>W7a synthetic characterization</title></head><body><main id="root"></main><script type="module" src="/__w7a-entry.js"></script></body></html>',
      ),
    );
  });
  server.middlewares.stack.unshift(server.middlewares.stack.pop());
  await server.listen();
  let browser;
  try {
    browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
    let page;
    for (let attempt = 0; attempt < 100 && !page; attempt++) {
      page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().startsWith(origin));
      if (!page) await new Promise((done) => setTimeout(done, 250));
    }
    assert.ok(page, "First navigate the dedicated Livento browser to the exact fixture URL");
    // A previous Vite client's reconnect can reload once when this bounded server restarts.
    // Retry only interrupted setup navigation, never assertions or product operations.
    for (let attempt = 0; ; attempt++) {
      try {
        await page.goto(`${origin}/__w7a`, { waitUntil: "domcontentloaded" });
        break;
      } catch (error) {
        if (attempt >= 4 || !String(error).includes("interrupted by another navigation"))
          throw error;
        await new Promise((done) => setTimeout(done, 300));
      }
    }
    const ready = () => page.getByText("Synthetic A", { exact: true }).waitFor();
    const absent = async () => {
      const result = await page.evaluate(
        (value) => ({
          dom: document.documentElement.outerHTML.includes(value),
          local: JSON.stringify(localStorage).includes(value),
          session: JSON.stringify(sessionStorage).includes(value),
        }),
        raw,
      );
      assert.deepEqual(result, { dom: false, local: false, session: false });
    };
    const reset = async () => {
      await page.evaluate(() => window.w7a.reset());
      await ready();
    };
    const reveal = async () => {
      await page.locator("#customer-reveal-email-purpose").selectOption("customer_support");
      await page.getByRole("button", { name: "Xem email", exact: true }).click();
    };
    await ready();
    await t.test("AD-01 reveal then hide clears DOM/storage and resets purpose", async () => {
      await reveal();
      await page.getByText(raw, { exact: true }).waitFor();
      await page.getByRole("button", { name: "Ẩn email", exact: true }).click();
      await absent();
      assert.equal(await page.locator("#customer-reveal-email-purpose").inputValue(), "");
    });
    await t.test("AD-02 customer change remasks and aborts request scope", async () => {
      await reset();
      await reveal();
      await page.getByText(raw, { exact: true }).waitFor();
      await page.evaluate(() => window.w7a.select(window.w7a.B));
      await page.getByText("Synthetic B", { exact: true }).waitFor();
      await absent();
      assert.deepEqual(await page.evaluate(() => window.w7a.aborted("reveal")), [true]);
    });
    await t.test("AD-03 session subject, replacement token, expiry and logout remask", async () => {
      // Uses the real session store and the same token|customer key as the dashboard.
      const source = readFileSync(
        `${root}/src/features/platform-admin/PlatformAdminDashboard.tsx`,
        "utf8",
      );
      assert.match(source, /key=\{`\$\{token\}\|\$\{selectedCustomer\}`\}/);
      for (const change of ["subject", "replacement", "expiry", "logout"]) {
        await reset();
        await reveal();
        await page.getByText(raw, { exact: true }).waitFor();
        await page.evaluate((change) => {
          const w = window.w7a;
          if (change === "subject") w.session("synthetic-b");
          if (change === "replacement") w.session("synthetic-a", undefined, "b");
          if (change === "expiry") w.session("synthetic-a", 1);
          if (change === "logout") w.session("");
        }, change);
        if (change === "expiry" || change === "logout")
          await page.getByText("Masked / expired", { exact: true }).waitFor();
        else await ready();
        await absent();
        assert.ok((await page.evaluate(() => window.w7a.aborted("reveal"))).every(Boolean));
      }
    });
    await t.test("AD-04 late reveal after customer/session change is ignored", async () => {
      for (const change of ["customer", "session"]) {
        await reset();
        await page.evaluate(() => window.w7a.mode("reveal", "defer"));
        await reveal();
        await page.evaluate(
          (change) =>
            change === "customer"
              ? window.w7a.select(window.w7a.B)
              : window.w7a.session("synthetic-b"),
          change,
        );
        await page
          .getByText(change === "customer" ? "Synthetic B" : "Synthetic A", { exact: true })
          .waitFor();
        assert.deepEqual(await page.evaluate(() => window.w7a.aborted("reveal")), [true]);
        await page.evaluate(() => window.w7a.settle("reveal"));
        await absent();
      }
    });
    await t.test("AD-05 late detail and credit cannot overwrite customer B", async () => {
      for (const kind of ["read", "credit"]) {
        await page.evaluate((kind) => window.w7a.reset({ [kind]: "defer" }), kind);
        await page.waitForFunction((kind) => window.w7a.count(kind) >= 1, kind);
        await page.evaluate((kind) => {
          window.w7a.mode(kind, "normal");
          window.w7a.select(window.w7a.B);
        }, kind);
        await page.getByText("Synthetic B", { exact: true }).waitFor();
        assert.equal((await page.evaluate((kind) => window.w7a.aborted(kind), kind))[0], true);
        if (kind === "credit") await page.getByText(/: 222 credit$/).waitFor();
        await page.evaluate((kind) => window.w7a.settle(kind), kind);
        if (kind === "credit") {
          await page.getByText(/: 222 credit$/).waitFor();
          assert.equal(await page.getByText(/: 111 credit$/).count(), 0);
        }
        await page.getByText("Synthetic B", { exact: true }).waitFor();
        assert.equal(await page.getByText("Synthetic A", { exact: true }).count(), 0);
        assert.equal(await page.getByText("Workspace A", { exact: true }).count(), 0);
        await absent();
      }
    });
    await t.test("AD-06 purpose, errors and keyboard reveal/hide restore focus", async () => {
      await reset();
      assert.equal(
        await page.getByRole("button", { name: "Xem email", exact: true }).isDisabled(),
        true,
      );
      assert.equal(await page.evaluate(() => window.w7a.count("reveal")), 0);
      await absent();
      for (const status of [403, 404, 429, 500]) {
        await page.evaluate((status) => window.w7a.mode("error", status), status);
        await reveal();
        const expected = await page.evaluate((status) => window.w7a.error(status), status);
        await page.getByText(expected, { exact: true }).waitFor();
        await absent();
      }
      await reset();
      const select = page.locator("#customer-reveal-email-purpose");
      await select.focus();
      await page.keyboard.press("ArrowDown");
      assert.ok(
        ["customer_support", "account_security", "billing_support", "compliance"].includes(
          await select.inputValue(),
        ),
      );
      await page.waitForFunction(
        () => !document.querySelector(".platform-admin__customer-reveal button").disabled,
      );
      await page.keyboard.press("Tab");
      assert.equal(
        await page
          .getByRole("button", { name: "Xem email", exact: true })
          .evaluate((el) => el === document.activeElement),
        true,
      );
      await page.keyboard.press("Enter");
      await page.getByText(raw, { exact: true }).waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Ẩn email", exact: true })
          .evaluate((el) => el === document.activeElement),
        true,
      );
      await page.keyboard.press("Space");
      await page.locator("#customer-reveal-email-purpose").waitFor();
      await absent();
      assert.equal(await select.evaluate((el) => el === document.activeElement), true);
      assert.equal(await select.getAttribute("id"), "customer-reveal-email-purpose");
      assert.equal(await page.getByLabel("Mục đích xem email", { exact: true }).count(), 1);
    });
    await t.test(
      "AD-07 unmount/remount has no cached reveal; pending response aborted",
      async () => {
        await reset();
        await reveal();
        await page.getByText(raw, { exact: true }).waitFor();
        await page.evaluate(() => window.w7a.mount(false));
        await page.getByText("Masked / expired", { exact: true }).waitFor();
        await absent();
        await page.evaluate(() => window.w7a.mount(true));
        await ready();
        await absent();
        await page.evaluate(() => window.w7a.mode("reveal", "defer"));
        await reveal();
        await page.evaluate(() => window.w7a.mount(false));
        await page.getByText("Masked / expired", { exact: true }).waitFor();
        assert.ok((await page.evaluate(() => window.w7a.aborted("reveal"))).every(Boolean));
        await page.evaluate(() => window.w7a.settle("reveal"));
        await page.evaluate(() => window.w7a.mount(true));
        await ready();
        await absent();
      },
    );
    await t.test("L-036 dashboard denied with valid synthetic operator before HTTP", async () => {
      assert.deepEqual(await page.evaluate(() => window.w7a.lock()), { status: 404, count: 0 });
    });
    await t.test(
      "L-041 browser decodes official assets in both themes and both shells (CSS excluded)",
      async () => {
        await page.route(/\/platform-admin(?:\/|\?|$)/, (route) =>
          route.fulfill({ status: 503, contentType: "application/json", body: "{}" }),
        );
        try {
          for (const auth of [false, true])
            for (const theme of ["light", "dark"]) {
              await page.evaluate(({ theme, auth }) => window.brandShell(theme, auth), {
                theme,
                auth,
              });
              const img = page.locator(".platform-admin__brand img");
              await img.waitFor();
              const result = await img.evaluate(async (el) => {
                await el.decode();
                return {
                  path: new URL(el.src).pathname,
                  complete: el.complete,
                  width: el.naturalWidth,
                };
              });
              assert.equal(result.path, "/brand/official/livento-logoAsset-3.svg");
              assert.ok(result.complete && result.width > 0);
              console.log(
                "Rendered official brand:",
                auth ? "authenticated" : "login",
                theme,
                result.path,
              );
            }
        } finally {
          await page.unroute(/\/platform-admin(?:\/|\?|$)/);
        }
      },
    );
    await t.test("L-034a real flag-off route is not-found with ZERO Admin requests", async () => {
      const requests = [];
      const listen = (request) => {
        const path = new URL(request.url()).pathname;
        if (!path.startsWith("/src/") && /\/platform-admin(?:\/|\?|$)/.test(request.url()))
          requests.push(path);
      };
      page.on("request", listen);
      try {
        await page.goto(`${origin}/quan-tri-he-thong`);
        await page.getByRole("heading", { name: "Trang này chưa lên sóng." }).waitFor();
        await page.waitForLoadState("networkidle");
        assert.deepEqual(requests, []);
        console.log(
          "Flag-off /quan-tri-he-thong: not-found; Admin API requests =",
          requests.length,
        );
      } finally {
        page.off("request", listen);
      }
    });
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});

test("L-041 both shells use resolved theme and the approved Asset 3 retains manifest integrity", async () => {
  const brand = readFileSync(root + "/src/features/platform-admin/livento-admin-brand.ts", "utf8");
  const shell = readFileSync(
    root + "/src/features/platform-admin/PlatformAdminDashboard.tsx",
    "utf8",
  );
  assert.doesNotMatch(brand + shell, /livento-admin-brand\.png|assets\/livento-logo\.png/);
  const mod = await import(
    "data:text/javascript," +
      encodeURIComponent(
        brand
          .replace('theme: "light" | "dark"', "theme")
          .replace("): string", ")")
          .replaceAll("import.meta.env.BASE_URL", JSON.stringify("/deployment/")),
      )
  );
  assert.equal(typeof mod.default, "function");
  for (const theme of ["light", "dark"]) {
    assert.equal(mod.default(theme), "/deployment/brand/official/livento-logoAsset-3.svg");
    const manifest = JSON.parse(
      readFileSync(resolve(root, "../../brand/derivatives.manifest.json"), "utf8"),
    );
    const path = "apps/studio/public/brand/official/livento-logoAsset-3.svg";
    const expected = manifest.officialCopies.find((row) => row.path === path);
    assert.ok(expected);
    assert.equal(
      createHash("sha256")
        .update(readFileSync(resolve(root, "../../", path)))
        .digest("hex"),
      expected.sha256,
    );
  }
  for (const state of ["login", "authenticated"]) {
    const start = shell.indexOf("platform-admin--" + state);
    assert.ok(start >= 0);
    const img = shell
      .slice(start)
      .match(/<img src=\{([^}]+)\} alt="" width=\{(\d+)\} height=\{(\d+)\}/);
    assert.ok(img);
    assert.equal(img[1], "liventoLogo(resolvedTheme)", state + " shell theme selection");
    assert.ok(Math.abs(Number(img[2]) / Number(img[3]) - 1232 / 1566) < 0.01);
  }
});
