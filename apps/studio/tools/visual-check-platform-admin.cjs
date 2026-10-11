// P0-FB-028: real SiteRouter -> App -> dashboard, isolated flag-on/off Vite servers.
// API responses are test fixtures, not evidence of live-provider behavior.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const studio = path.resolve(__dirname, "..");
const output = path.resolve(studio, "../../output/playwright/028-platform-admin");
const port = Number(process.env.LIVENTO_PLATFORM_ADMIN_TEST_PORT || 4188);
const servers = [];
let browser;
const token = (
  sub = "operator-a",
  exp = Math.floor(Date.now() / 1000) + 600,
  role = "platform_admin",
) =>
  "header." +
  Buffer.from(
    JSON.stringify({
      sub,
      user_id: sub,
      exp,
      role,
      token_type: role === "platform_admin" ? "platform_admin" : "access",
      iss: "livento-platform-admin",
      aud: ["livento-platform-admin-api"],
    }),
  ).toString("base64url") +
  ".signature";
const metric = (id, category, value, availability = "available", unit = "count") => ({
  id,
  category,
  value,
  availability,
  unit,
  reason: availability === "available" ? null : "not_measured",
});
function response(url, count = 0, old = false) {
  const params = new URL(url).searchParams;
  return {
    generated_at: new Date(Date.now() - (old ? 120000 : 0)).toISOString(),
    measurement_scope: "local",
    window: { from: params.get("from"), to: params.get("to") },
    metrics: [
      metric("live_sessions_now", "operations", count),
      metric("terminal_ended", "operations", 0),
      metric("ingest_health", "live_quality", null, "unsupported", "percent"),
      metric("comment_to_speech_ms", "ai_quality", null, "unsupported", "ms"),
      metric("live_credit_minutes_used", "money", -0.5, "available", "minutes"),
      {
        ...metric("live_credit_adjustments", "money", 2),
        breakdown: [{ reason: "late_evidence_correction", value: 2 }],
      },
      metric("margin", "money", null, "unknown", "USD"),
      metric("viewers", "merchants", null, "unknown"),
    ],
    cost_inputs: [
      ["lemonslice_over_cap", 0],
      ["llm", 0.0123],
      ["gpu", null],
      ["livekit", null],
    ].map(([provider, value]) => ({
      provider,
      availability: value === null ? "unknown" : "available",
      value,
      unit: "USD/minute",
      provenance: "configured_estimate",
      reason:
        value === null
          ? "cost_input_not_configured"
          : "operator_configured_estimate_not_observed_spend",
    })),
    merchants: {
      limit: Number(params.get("limit")),
      offset: Number(params.get("offset")),
      has_more: params.get("offset") === "0",
      items: [
        {
          merchant_id: "11111111-1111-4111-8111-111111111111",
          sessions: metric("sessions", "merchants", 1),
          margin: metric("margin", "money", null, "unknown", "USD"),
        },
      ],
    },
  };
}
async function start(flag, serverPort, mock = false, production = false) {
  const child = spawn(
    process.execPath,
    [
      path.join(studio, "node_modules/vite/bin/vite.js"),
      ...(production ? ["preview"] : []),
      "--host",
      "127.0.0.1",
      "--port",
      String(serverPort),
      "--strictPort",
    ],
    {
      cwd: studio,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        VITE_P0_PLATFORM_ADMIN_ENABLED: flag ? "true" : "false",
        VITE_P0_PLATFORM_ADMIN_MOCK: mock ? "true" : "false",
        VITE_LIVENTO_ENABLE_DEMO_DATA: mock ? "false" : "true",
        VITE_LIVENTO_ENABLE_DEMO_AUTH: mock ? "false" : "true",
      },
    },
  );
  servers.push(child);
  let log = "";
  child.stdout.on("data", (chunk) => {
    log += chunk;
  });
  child.stderr.on("data", (chunk) => {
    log += chunk;
  });
  const base = `http://127.0.0.1:${serverPort}`;
  for (let index = 0; index < 100; index++) {
    if (child.exitCode !== null) throw new Error(`Vite failed: ${log}`);
    try {
      if ((await fetch(base)).ok) return base;
    } catch {}
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Vite did not start: ${log}`);
}
async function pageFor(base, width, adminToken, handler, ignoreCancellation = false) {
  const page = await browser.newPage({ viewport: { width, height: 1000 } });
  const errors = [];
  const requests = [];
  const dataRequests = [];
  page.on("request", (request) => {
    if (["fetch", "xhr"].includes(request.resourceType()))
      dataRequests.push(request.method() + " " + request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    ({ value, ignore }) => {
      if (value) sessionStorage.setItem("livento.platform_admin.access_token", value);
      if (ignore) {
        const originalFetch = window.fetch.bind(window);
        window.fetch = (input, init) =>
          originalFetch(
            input,
            String(input).includes("/platform-admin/dashboard")
              ? { ...init, signal: undefined }
              : init,
          );
      }
    },
    { value: adminToken, ignore: ignoreCancellation },
  );
  await page.route("**/api/v1/**", async (route) => {
    requests.push(route.request().method() + " " + route.request().url());
    if (handler) return handler(route);
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      body: '{"error":{"code":"NOT_MOCKED"}}',
    });
  });
  if (handler) await page.route("**/src/features/platform-admin/client.ts", async route => {
    const response = await route.fetch();
    const source = await response.text();
    assert.ok(source.includes('if (!verifiedAggregateRoutes.has("dashboard")) throw new PlatformReadError(404);'), 'fixture-only override must match the production privacy gate');
    await route.fulfill({ response, body: source.replace('if (!verifiedAggregateRoutes.has("dashboard")) throw new PlatformReadError(404);', '') });
  });
  await page.goto(`${base}/quan-tri-he-thong`);

  return { page, errors, requests, dataRequests };
}
const fulfill = (route, body, status = 200) => {
  const endpoint = new URL(route.request().url()).pathname;
  if (status === 200 && endpoint !== "/api/v1/platform-admin/dashboard")
    return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"UNVERIFIED_AGGREGATE_ROUTE"}}' });
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
};
async function noOverflow(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}

(async () => {
  try {
    const enabled = await start(true, port);
    const disabled = await start(false, port + 1);
    const mockPreview = await start(false, port + 4, true);
    browser = await chromium.launch({ headless: true });
    fs.mkdirSync(output, { recursive: true });
    for (const width of [390, 1440]) {
      const preview = await pageFor(mockPreview, width, "");
      const banner = preview.page.getByRole("note", { name: "Dữ liệu mẫu local preview" });
      await banner.waitFor();
      assert.match(await banner.textContent(), /DỮ LIỆU MẪU — LOCAL PREVIEW/);
      assert.equal(await preview.page.locator('.platform-admin__skip-link').evaluate(el => Boolean(el.compareDocumentPosition(document.querySelector('.platform-admin__mock-banner')) & Node.DOCUMENT_POSITION_FOLLOWING)), true);
      assert.ok((await banner.boundingBox()).height <= 64, 'Collapsed preview indicator must remain compact');
      if (width === 1440) {
        const sidebar = await preview.page.locator('.platform-admin__sidebar').boundingBox();
        const previewBounds = await banner.boundingBox();
        assert.ok(previewBounds.x >= sidebar.x + sidebar.width, 'Preview must not cover the sticky sidebar');
      }
      await banner.locator('summary').click();
      assert.match(await banner.textContent(), /Nguồn đo thực tế chưa được xác minh/);
      assert.doesNotMatch(await banner.textContent(), /2[.,]840/);
      await noOverflow(preview.page);
      await banner.locator('summary').click();
      assert.equal(await preview.page.locator('input[type="password"]').count(), 0);
      assert.equal(await preview.page.getByRole('button', { name: 'Đăng xuất', exact: true }).count(), 0);
      const range = preview.page.locator('.platform-admin__filters select');
      for (const preset of ["day", "7d", "31d", "12m"]) {
        await range.selectOption(preset);
        await preview.page.locator('.platform-admin__metric-card').first().waitFor();
        await noOverflow(preview.page);
      }
      const navigation = preview.page.locator('.platform-admin__navigation-compact select');
      const views = await navigation.locator('option').evaluateAll(options => options.map(o => o.value));
      for (const theme of ["light", "dark"]) {
        await preview.page.getByRole('button', { name: theme === "light" ? /^Sáng:/ : /^Tối:/ }).click();
        await preview.page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
        for (const view of views) {
          // Desktop navigation uses buttons; mobile uses the compact select.
          if (await navigation.isVisible()) await navigation.selectOption(view);
          else {
            const label = await navigation.locator(`option[value="${view}"]`).textContent();
            await preview.page.locator('.platform-admin__navigation-tabs').getByRole('button', { name: label, exact: true }).click();
          }
          if (view === "overview") {
            const hero = preview.page.locator('.platform-admin__overview-heading');
            await hero.waitFor({ state: 'visible' });
            await preview.page.evaluate(() => scrollTo(0, 0));
            const bounds = await hero.boundingBox();
            assert.ok(bounds && bounds.y >= 0 && bounds.y < (width === 1440 ? 400 : 700), 'Overview hero must appear without a blank top gap');
          }
          await preview.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
          const values = await preview.page.locator('.platform-admin__metric-card[data-availability="available"] .platform-admin__metric-card-value').evaluateAll(nodes => nodes.map(el => {
            const number = el.querySelector('.platform-admin__metric-number');
            const range = document.createRange(); range.selectNodeContents(number);
            return { fits: el.scrollWidth <= el.clientWidth, lines: range.getClientRects().length };
          }));
          assert.ok(values.every(value => value.fits && value.lines === 1), 'Available KPI values must fit without splitting numbers');
          assert.equal(await preview.page.locator('.platform-admin__stale, .platform-admin__overview-stale').count(), 0);
          await noOverflow(preview.page);
          assert.equal(await banner.isVisible(), true);
          await preview.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
          const bannerBounds = await banner.boundingBox();
          assert.ok(bannerBounds && bannerBounds.y >= 0 && bannerBounds.y + bannerBounds.height <= 1000,
            'Sample banner must remain within the viewport after scrolling');
          await preview.page.evaluate(() => scrollTo(0, 0));
          assert.equal(await preview.page.locator('.platform-admin__body [role="alert"]').count(), 0);
          await preview.page.screenshot({ path: path.join(output, `mock-${view}-${theme}-${width}.png`), fullPage: true });
        }
      }
      if (await navigation.isVisible()) await navigation.selectOption('overview');
      else await preview.page.locator('.platform-admin__navigation-tabs').getByRole('button', { name: 'Tổng quan', exact: true }).click();
      await preview.page.locator('.platform-admin__overview-heading').waitFor({ state: 'visible' });
      await preview.page.clock.install();
      await preview.page.clock.fastForward(65_000);
      assert.equal(await preview.page.locator('.platform-admin__stale, .platform-admin__overview-stale').count(), 0, 'Mock data must not become stale after 60 seconds');
      await preview.page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
      assert.equal(await preview.page.locator('.platform-admin__ocean-backdrop').evaluate(el => getComputedStyle(el).display), "none");
      await preview.page.locator('.platform-admin__skip-link').focus();
      await preview.page.keyboard.press("Enter");
      assert.equal(await preview.page.evaluate(() => document.activeElement?.id), "admin-content");
      await preview.page.keyboard.press("Tab");
      assert.equal(await preview.page.evaluate(() => document.activeElement !== document.body), true);
      await noOverflow(preview.page);
      await preview.page.screenshot({ path: path.join(output, `mock-forced-colors-${width}.png`), fullPage: true });
      assert.deepEqual(preview.requests, []);
      assert.deepEqual(preview.dataRequests, [], 'Mock preview must make zero fetch/XHR requests, including auth');
      assert.deepEqual(preview.errors, []);
      await preview.page.close();
    }
    for (const width of [390, 768, 1024, 1280, 1440, 1920, 2560]) {
      const shell = await pageFor(mockPreview, width, "");
      await shell.page.locator('.platform-admin__metric-card').first().waitFor();
      const geometry = await shell.page.evaluate(() => {
        const box = (selector) => document.querySelector(selector)?.getBoundingClientRect();
        const workspace = box('.platform-admin__workspace');
        const sidebar = box('.platform-admin__sidebar');
        const bar = box('.platform-admin__bar');
        const body = box('.platform-admin__body');
        return {
          vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth,
          workspaceX: workspace.x, workspaceW: workspace.width,
          sidebarW: sidebar.width, sidebarH: sidebar.height, sidebarRadius: getComputedStyle(document.querySelector('.platform-admin__sidebar')).borderTopLeftRadius,
          barRight: bar.right, bodyRight: body.right,
          sidebarPosition: getComputedStyle(document.querySelector(".platform-admin__sidebar")).position,
          columns: getComputedStyle(document.querySelector(".platform-admin__metric-grid")).gridTemplateColumns.split(" ").filter(track => parseFloat(track) > 0).length,
        };
      });
      assert.ok(geometry.scrollW <= geometry.vw, 'No horizontal overflow at ' + width);
      if (width >= 1024) {
        assert.equal(Math.round(geometry.workspaceW), geometry.vw, 'Workspace must span the full viewport at ' + width);
        assert.equal(geometry.workspaceX, 0);
        assert.equal(geometry.sidebarPosition, 'sticky');
        if (width >= 1600) assert.equal(geometry.columns, 5, 'five KPI cards fill wide grid');
        assert.ok(Math.abs(geometry.sidebarH - geometry.vh) <= 1, 'Sidebar rail must be full viewport height at ' + width);
        assert.equal(geometry.sidebarRadius, '0px', 'Sidebar must be an edge-to-edge rail');
        assert.ok(geometry.sidebarW >= 232 && geometry.sidebarW <= 288, 'Sidebar rail width stays within clamp at ' + width);
        if (width >= 1440) assert.ok(geometry.vw - geometry.bodyRight < Math.max(96, geometry.vw * 0.08), 'Content must not leave dead gutters at ' + width);
        await shell.page.evaluate(() => scrollTo(0, 600));
        const sticky = await shell.page.locator('.platform-admin__sidebar').boundingBox();
        assert.ok(Math.abs(sticky.y) <= 1, 'Sidebar stays pinned while scrolling at ' + width + ' (y=' + sticky.y + ')');
      }
      await shell.page.screenshot({ path: path.join(output, 'shell-' + width + '.png') });
      assert.deepEqual(shell.errors, []);
      await shell.page.close();
    }
    for (const [width, height, zoom] of [[1280,600,1],[1280,800,1],[1440,900,1],[1440,960,1],[1440,1100,1],[1440,1101,1],[1920,1200,1],[960,540,2]]) {
      const shell = await pageFor(mockPreview, width, "");
      await shell.page.setViewportSize({ width, height });
      await shell.page.locator('.platform-admin__metric-card').first().waitFor();
      if (zoom === 2) {
        // 1920x1080 physical pixels at 200%: 960x540 CSS pixels and DPR 2.
        // This verifies browser reflow; it does not simulate the browser toolbar.
        const cdp = await shell.page.context().newCDPSession(shell.page);
        await cdp.send('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:2,mobile:false});
        assert.deepEqual(await shell.page.evaluate(() => [innerWidth,innerHeight,devicePixelRatio]),[960,540,2]);
      }
      for (const theme of ['light','dark']) {
        await shell.page.locator('.platform-admin__theme-options button').nth(theme === 'dark' ? 1 : 0).click();
        await shell.page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
        for (const fraction of [0,.5,1]) {
          await shell.page.evaluate(f => scrollTo(0,(document.documentElement.scrollHeight-innerHeight)*f),fraction);
          await noOverflow(shell.page);
          const layout = await shell.page.evaluate(() => {
            const rail = document.querySelector('.platform-admin__sidebar');
            const header = document.querySelector('.platform-admin__bar');
            return { railPosition:getComputedStyle(rail).position, headerPosition:getComputedStyle(header).position, nested:[...document.querySelectorAll('main.platform-admin *')].filter(el => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight+1).map(el=>el.className) };
          });
          assert.deepEqual(layout.nested,[], 'document is the only vertical scroll owner');
          if (width >= 1024) assert.equal(await shell.page.locator('.platform-admin__navigation-compact').isVisible(), height <= 1100);
          const controls = await shell.page.locator('.platform-admin__sidebar button:visible, .platform-admin__sidebar select:visible').evaluateAll(nodes => nodes.map(el=>el.getBoundingClientRect().bottom));
          assert.ok(controls.length > 0 && controls.every(bottom => bottom <= (zoom === 2 ? 540 : height)), 'sidebar navigation remains within viewport at '+width+'x'+height+' controls='+controls);
          assert.equal(layout.headerPosition,'static','mock banner and header never stack sticky');
          await shell.page.screenshot({path:path.join(output,`acceptance-${width}x${height}-zoom${zoom}-${theme}-${fraction}.png`)});
        }
      }
      await shell.page.emulateMedia({reducedMotion:'reduce',forcedColors:'active'});
      await noOverflow(shell.page);
      await shell.page.locator('.platform-admin__skip-link').focus();
      await shell.page.keyboard.press('Enter');
      assert.equal(await shell.page.evaluate(()=>document.activeElement.id),'admin-content');
      assert.deepEqual(shell.dataRequests,[]);
      await shell.page.close();
    }
    const blocked = await pageFor(enabled,1280,token());
    await blocked.page.getByRole('heading',{name:'B\u1ea3ng qu\u1ea3n tr\u1ecb ch\u01b0a \u0111\u01b0\u1ee3c b\u1eadt'}).waitFor();
    assert.deepEqual(blocked.requests,[],'unverified/entity routes blocked before HTTP');
    await blocked.page.close();
    console.log("PASS: short-height, top/middle/bottom, light/dark, 200% zoom-equivalent reflow (960x540 CSS, DPR2), single scroll owner and production privacy gate.");
    console.log("PASS: full-viewport shell geometry at 390/768/1024/1280/1440/1920/2560px.");
    console.log("PASS: local mock preview without account/API; 14 views, D/W/M/Y, light/dark, 390/1440px, keyboard, reduced motion and forced colors.");
    const savedToken = token('sample-stored-operator');
    const storedSession = await pageFor(mockPreview, 390, savedToken);
    await storedSession.page.locator('.platform-admin__metric-card[data-availability="available"]').first().waitFor();
    await storedSession.page.getByRole('button', { name: 'Tải lại dữ liệu', exact: true }).click();
    await storedSession.page.locator('.platform-admin__metric-card[data-availability="available"]').first().waitFor();
    assert.equal(await storedSession.page.evaluate(() => sessionStorage.getItem('livento.platform_admin.access_token')), savedToken);
    assert.deepEqual(storedSession.dataRequests, []);
    assert.deepEqual(storedSession.errors, []);
    await storedSession.page.close();
    const production = await start(false, port + 3, true, true);
    const productionPage = await pageFor(production, 390, "");
    await productionPage.page.locator('h1').waitFor();
    assert.equal(await productionPage.page.getByRole('note', { name: 'Dữ liệu mẫu local preview' }).count(), 0);
    assert.equal(await productionPage.page.locator('.platform-admin__metric-card').count(), 0);
    assert.deepEqual(productionPage.dataRequests.filter(request => !request.includes('/healthz?connectivity=')), []);
    assert.deepEqual(productionPage.errors, []);
    await productionPage.page.close();
    console.log("PASS: built production Admin route cannot activate mock samples.");
    for (const width of [390, 1440]) {
      const ready = await pageFor(enabled, width, token(), (route) =>
        fulfill(route, response(route.request().url(), 0, true)),
      );
      await ready.page.getByRole("heading", { name: "Tổng quan", exact: true }).waitFor();
      await ready.page.getByText("Dữ liệu đã cũ.", { exact: false }).waitFor();
      assert.ok(await ready.page.getByText("Chưa có dữ liệu", { exact: true }).count() >= 5);
      assert.equal(await ready.page.locator('.platform-admin__metric[data-availability="unsupported"]').count(), 2);
      assert.equal(
        await ready.page
          .locator(".platform-admin__metric")
          .filter({ hasText: "Phiên có trạng thái kinh doanh đang live" })
          .locator("strong")
          .textContent(),
        "0",
      );
      assert.equal(
        await ready.page.getByText("Hiệu chỉnh bằng chứng đến muộn: 2", { exact: true }).count(),
        1,
      );
      assert.equal(
        await ready.page
          .locator(".platform-admin__scope")
          .textContent()
          .then((text) => text.includes("Local")),
        true,
      );
      const estimates = ready.page.locator(".platform-admin__estimates");
      assert.equal(await estimates.count(), 1);
      assert.match(await estimates.textContent(), /Ước tính cấu hình/);
      const estimate = (id) => estimates.locator(`[data-cost-input="${id}"]`).textContent();
      assert.match(await estimate("lemonslice_over_cap"), /^LemonSlice vượt hạn mức.*0USD\/phút/);
      assert.match(await estimate("llm"), /0,0123USD\/phút/);
      assert.match(await estimate("gpu"), /Chưa có dữ liệu/);
      assert.match(await estimate("livekit"), /Chưa có dữ liệu/);
      assert.equal(await ready.page.locator(".platform-admin__estimate").count(), 4);
      // Tabs: one group at a time, first group open by default.
      assert.equal(await ready.page.getByRole("tabpanel", { includeHidden: true }).count(), 5);
      assert.equal(await ready.page.getByRole("tabpanel", { includeHidden: false }).count(), 1);
      assert.equal(
        await ready.page
          .getByRole("tab", { selected: true })
          .textContent()
          .then((t) => t.startsWith("Vận hành")),
        true,
      );
      assert.ok(ready.requests.some((request) => request.includes("/platform-admin/dashboard")));
      assert.ok(
        ready.requests.every(
          (request) => request.startsWith("GET ") && request.includes("/api/v1/platform-admin/"),
        ),
      );
      assert.equal(
        ready.requests.some((request) =>
          /\/api\/v1\/platform-admin\/(?:users|feedback|survey-contacts)(?:\?|$)/.test(request),
        ),
        false,
        "Admin browser must not request individual customer, raw feedback, or survey-contact PII endpoints",
      );
      await noOverflow(ready.page);
      // Unsupported periods must remain keyboard-disabled.
      assert.equal(await ready.page.locator('option[value="12m"]').evaluate(el => el.disabled), true);
      // Skip link must be visible above the sticky header and transfer keyboard focus.
      await ready.page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); });
      await ready.page.locator('.platform-admin__skip-link').focus();
      await ready.page.keyboard.press('Shift+Tab');
      await ready.page.keyboard.press('Tab');
      assert.equal(await ready.page.locator('.platform-admin__skip-link').evaluate(el => getComputedStyle(el).opacity), "1");
      await ready.page.keyboard.press("Enter");
      assert.equal(await ready.page.evaluate(() => document.activeElement?.id), "admin-content");
      for (const theme of ["dark", "light"]) {
        await ready.page.locator('.platform-admin__theme-options button').nth(theme === "dark" ? 1 : 0).click();
        assert.equal(await ready.page.locator('main.platform-admin').getAttribute('data-theme'), theme);
        await noOverflow(ready.page);
        const ratios = await ready.page.evaluate(() => {
          const css = getComputedStyle(document.querySelector('main.platform-admin'));
          const luminance = name => {
            const hex = css.getPropertyValue(name).trim().replace('#', '');
            const channels = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
            return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
          };
          const ratio = (a,b) => { const x=luminance(a), y=luminance(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
          return [ratio('--pa-text', '--pa-surface'), ratio('--pa-text-muted', '--pa-surface'), ratio('--pa-action-fg', '--pa-action-bg')];
        });
        assert.ok(ratios.every(ratio => ratio >= 4.5), theme + " semantic text contrast: " + ratios);
        await ready.page.evaluate(() => scrollTo(0, 0));
        await ready.page.screenshot({ path: path.join(output, theme + '-' + width + '.png'), fullPage: true });
      }
      await ready.page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
      await noOverflow(ready.page);
      assert.equal(await ready.page.locator('.platform-admin__ocean-backdrop').evaluate(el => getComputedStyle(el).display), "none");
      await ready.page.emulateMedia({ reducedMotion: "reduce", forcedColors: "none" });
      await ready.page.setViewportSize({ width: Math.floor(width / 2), height: 700 });
      await noOverflow(ready.page); // 200% zoom-equivalent CSS viewport.
      await ready.page.setViewportSize({ width, height: 1000 });
      await ready.page.evaluate(() => scrollTo(0, 0));
      await ready.page.screenshot({
        path: path.join(output, `ready-${width}.png`),
        fullPage: true,
      });
      assert.deepEqual(ready.errors, []);
      await ready.page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
      await ready.page.getByRole("heading", { name: "Đăng nhập quản trị hệ thống" }).waitFor();
      assert.equal(await ready.page.locator(".platform-admin__metrics").count(), 0);
      await ready.page.close();
      // Real-handler PostgreSQL business metrics, unchanged. Adapt only the
      // transport window/page envelope to the browser request; these fixture
      // routes do not prove backend filtering (covered by PostgreSQL tests).
      const fixtureResponse = (route, fixture) => {
        const params = new URL(route.request().url()).searchParams;
        return fulfill(route, {
          ...fixture,
          window: { from: params.get("from"), to: params.get("to") },
          merchants: {
            ...fixture.merchants,
            limit: Number(params.get("limit")),
            offset: Number(params.get("offset")),
          },
        });
      };
      const businessFixture = JSON.parse(
        fs.readFileSync(
          path.join(studio, "tests/fixtures/platform-admin-business.golden.json"),
          "utf8",
        ),
      );
      const business = await pageFor(enabled, width, token(), (route) =>
        fixtureResponse(route, businessFixture),
      );
      await business.page.getByRole("tab", { name: /^Chỉ số kinh doanh/ }).click();
      await business.page
        .getByRole("heading", { name: "Chỉ số kinh doanh", exact: true })
        .waitFor();
      const businessMetric = (name) =>
        business.page
          .locator(".platform-admin__metric")
          .filter({ has: business.page.locator("dt").filter({ hasText: name }) })
          .locator("strong");
      assert.equal(
        await businessMetric("Ước tính cấu hình: chênh lệch doanh thu và chi phí").textContent(),
        "186",
      );
      assert.equal(
        await businessMetric("Tỷ lệ ví được cấp credit dưới ngưỡng").textContent(),
        "50",
      );
      assert.equal(await businessMetric(/^Đơn hàng$/).textContent(), "Chưa có dữ liệu");
      assert.equal(await business.page.locator(".platform-admin__top-merchants li").count(), 0);
      assert.equal(await business.page.getByText("PRIVATE_", { exact: false }).count(), 0);
      assert.deepEqual(business.errors, []);
      await noOverflow(business.page);
      await business.page.screenshot({
        path: path.join(output, `business-${width}.png`),
        fullPage: true,
      });
      await business.page.close();
      const unknownFixture = JSON.parse(
        fs.readFileSync(
          path.join(studio, "tests/fixtures/platform-admin-dashboard.golden.json"),
          "utf8",
        ),
      );
      const unknownBusiness = await pageFor(enabled, width, token(), (route) =>
        fixtureResponse(route, unknownFixture),
      );
      await unknownBusiness.page.getByRole("tab", { name: /^Chỉ số kinh doanh/ }).click();
      await unknownBusiness.page
        .getByRole("heading", { name: "Chỉ số kinh doanh", exact: true })
        .waitFor();
      const missingEstimate = unknownBusiness.page
        .locator(".platform-admin__metric")
        .filter({ hasText: "Ước tính cấu hình: chênh lệch doanh thu và chi phí" });
      assert.equal(await missingEstimate.locator("strong").textContent(), "Chưa có dữ liệu");
      assert.match(await missingEstimate.textContent(), /Cần giá credit/);
      assert.deepEqual(unknownBusiness.errors, []);
      await noOverflow(unknownBusiness.page);
      await unknownBusiness.page.close();
      const off = await pageFor(disabled, width, token());
      await off.page.getByRole("heading", { name: "Trang này chưa lên sóng." }).waitFor();
      assert.deepEqual(off.requests, []);
      await off.page.close();
      const merchant = await pageFor(enabled, width, token("owner", undefined, "owner"));
      await merchant.page.getByRole("heading", { name: "Đăng nhập quản trị hệ thống" }).waitFor();
      assert.deepEqual(merchant.requests, []);
      await merchant.page.close();
      for (const [status, text] of [
        [401, "Không có quyền truy cập"],
        [403, "Không có quyền truy cập"],
        [404, "Bảng quản trị chưa được bật"],
        [429, "Dữ liệu tạm thời không khả dụng"],
        [503, "Dữ liệu tạm thời không khả dụng"],
      ]) {
        const failure = await pageFor(enabled, width, token(), (route) =>
          fulfill(route, { error: { message: "secret backend detail" } }, status),
        );
        await failure.page.getByRole("heading", { name: text }).waitFor();
        assert.equal(await failure.page.getByText("secret backend detail").count(), 0);
        await noOverflow(failure.page);
        await failure.page.close();
      }
    }
    let delayed;
    let captured;
    const capturedRequest = new Promise((done) => {
      captured = done;
    });
    const firstIdentity = token("operator-a");
    const race = await pageFor(
      enabled,
      390,
      firstIdentity,
      async (route) => {
        if (route.request().headers().authorization === `Bearer ${firstIdentity}`) {
          delayed = route;
          captured();
          return;
        }
        await fulfill(route, response(route.request().url(), 202));
      },
      true,
    );
    await race.page.getByText("Đang tải dữ liệu hệ thống…").waitFor();
    await capturedRequest;
    assert.ok(delayed);
    await race.page.evaluate(async (value) => {
      const { platformSession } = await import("/src/features/platform-admin/session.ts");
      platformSession.set(value);
    }, token("operator-b"));
    await race.page
      .locator(".platform-admin__metric strong")
      .filter({ hasText: /^202$/ })
      .waitFor();
    await fulfill(delayed, response(delayed.request().url(), 101));
    await race.page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    assert.equal(
      await race.page
        .locator(".platform-admin__metric strong")
        .filter({ hasText: /^101$/ })
        .count(),
      0,
    );
    await race.page.close();
    // Delayed OLD-FILTER response (same identity): the 24h read is held, the filter moves to 7d,
    // then the stale 24h response is released and must not replace the 7d data.
    let oldFilter;
    let oldCaptured;
    const oldCapturedRequest = new Promise((done) => {
      oldCaptured = done;
    });
    const filterToken = token("operator-filter");
    const filter = await pageFor(
      enabled,
      390,
      filterToken,
      async (route) => {
        const params = new URL(route.request().url()).searchParams;
        const hours = (Date.parse(params.get("to")) - Date.parse(params.get("from"))) / 3600000;
        if (Math.round(hours) === 24) {
          oldFilter = route;
          oldCaptured();
          return;
        }
        await fulfill(route, response(route.request().url(), 303));
      },
      true,
    );
    await oldCapturedRequest;
    await filter.page.getByLabel("Khoảng thời gian").selectOption("7d");
    await filter.page
      .locator(".platform-admin__metric strong")
      .filter({ hasText: /^303$/ })
      .waitFor();
    await fulfill(oldFilter, response(oldFilter.request().url(), 404));
    await filter.page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    assert.equal(
      await filter.page
        .locator(".platform-admin__metric strong")
        .filter({ hasText: /^404$/ })
        .count(),
      0,
    );
    assert.equal(
      await filter.page
        .locator(".platform-admin__metric strong")
        .filter({ hasText: /^303$/ })
        .count(),
      1,
    );
    await filter.page.close();
    const expiry = await pageFor(
      enabled,
      390,
      token("short", Math.floor(Date.now() / 1000) + 3),
      (route) => fulfill(route, response(route.request().url(), 99)),
    );
    await expiry.page.locator(".platform-admin__metrics").first().waitFor();
    await expiry.page
      .getByRole("heading", { name: "Đăng nhập quản trị hệ thống" })
      .waitFor({ timeout: 6000 });
    assert.equal(await expiry.page.locator(".platform-admin__metrics").count(), 0);
    await expiry.page.close();
    // The actual App wrapper also refuses a platform credential misplaced in the merchant session.
    const misplaced = await browser.newPage();
    const merchantCalls = [];
    const misplacedErrors = [];
    misplaced.on("pageerror", error => misplacedErrors.push(error.message));
    await misplaced.route("**/src/App.tsx*", async (route) => {
      const original = await route.fetch();
      await route.fulfill({
        response: original,
        body: (await original.text()).replace('function App() {', `api.setTokens(${JSON.stringify({ access_token: token(), refresh_token: "", expires_in: 600 })});\nfunction App() {`),
      });
    });
    await misplaced.route("**/api/v1/**", (route) => {
      merchantCalls.push(route.request().url());
      return route.abort();
    });
    await misplaced.goto(`${enabled}/studio`);
    await misplaced
      .getByRole("heading", { name: "Không có quyền vận hành doanh nghiệp" })
      .waitFor().catch(async error => {
        throw new Error(`${error.message}; page errors: ${JSON.stringify(misplacedErrors)}`);
      });
    assert.deepEqual(merchantCalls, []);
    await misplaced.close();
    console.log(
      "PASS: platform admin real App route, flag/claim isolation, zero/unknown/unsupported, states, bounds, expiry, logout and identity races at 390/1440 px (fixture APIs).",
    );
  } finally {
    if (browser) await browser.close();
    for (const child of servers) child.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
