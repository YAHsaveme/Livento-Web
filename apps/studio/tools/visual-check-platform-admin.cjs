// Real SiteRouter -> App -> delivered Admin V2. Synthetic fixtures, never live APIs.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const {
  fixtureResponse,
  orderCommandResponse,
  orderCommandPath,
  endpoints,
  maskedEmail,
  maskedPhone,
  prohibited,
} = require("./fixtures/platform-admin-v2.cjs");
const studio = path.resolve(__dirname, "..");
const output =
  process.env.LIVENTO_PLATFORM_ADMIN_TEST_OUTPUT ||
  path.resolve(studio, "../../output/playwright/028-platform-admin");
const port = Number(process.env.LIVENTO_PLATFORM_ADMIN_TEST_PORT || 4188);
const captureScreenshots = process.env.LIVENTO_PLATFORM_ADMIN_SCREENSHOTS !== "false";
const servers = [];
const results = [];
const requestedWidths = (process.env.LIVENTO_PLATFORM_ADMIN_WIDTHS || "")
  .split(",")
  .map(Number)
  .filter((width) => Number.isFinite(width) && width >= 320);
const widths = requestedWidths.length
  ? [...new Set(requestedWidths)]
  : [320, 390, 768, 1024, 1280, 1440, 1920, 2560];
const limitations = [
  "200% root text size and 320 CSS px viewport are proxies, not native text-only zoom or 400% browser zoom.",
  "Human screen-reader, native zoom and visual inspection remain manual acceptance tasks.",
  "Fixture interception verifies frontend scope/behavior, not backend filtering or consent enforcement.",
];
let browser;
let activePage;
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
  ".synthetic-signature";
const fulfill = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const views = [
  "overview",
  "revenue",
  "media-orders",
  "plans",
  "users",
  "merchants",
  "customer-care",
  "feedback",
  "survey",
  "web-analytics",
  "studio-usage",
  "geography",
  "livestream",
  "ai-quality",
  "live-sessions",
  "tts-endpoint",
  "notifications",
  "credit-costs",
  "cost-tenants",
  "data-quality",
  "avatars",
  "account",
  "audit-security",
  "audit-rows",
];
const detailView = {
  users: "users",
  feedback: "customer-care",
  "survey-contacts": "customer-care",
};
const headingIDs = {
  overview: "admin-overview-title",
  revenue: "admin-revenue-title",
  "media-orders": "admin-media-orders-title",
  users: "admin-users-title",
  merchants: "admin-merchants-title",
  feedback: "admin-feedback-title",
  survey: "admin-survey-contacts-title",
  notifications: "admin-notifications-title",
  "customer-care": "admin-customer-care-title",
  "web-analytics": "admin-web-title",
  "studio-usage": "admin-studio-usage-title",
  realtime: "admin-realtime-title",
  geography: "admin-geography-title",
  livestream: "admin-livestream-title",
  "ai-quality": "admin-ai-quality-title",
  "credit-costs": "admin-costs-title",
  "cost-tenants": "admin-cost-tenants-title",
  "data-quality": "admin-data-quality-title",
  avatars: "admin-avatars-title",
  "live-sessions": "admin-live-sessions-title",
  "tts-endpoint": "admin-tts-endpoint-title",
  account: "admin-account-title",
  "audit-security": "admin-audit-title",
  plans: "admin-plans-title",
  "audit-rows": "admin-audit-rows-title",
};
async function check(name, run) {
  try {
    await run();
    results.push({ name, status: "pass" });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, status: "fail", error: String(error) });
    if (activePage && !activePage.isClosed()) {
      await activePage
        .screenshot({ path: path.join(output, "failure.png"), fullPage: true })
        .catch(() => {});
      fs.writeFileSync(
        path.join(output, "failure-dom.txt"),
        await activePage
          .locator("body")
          .innerText()
          .catch(() => ""),
      );
    }
    throw error;
  }
}
async function start(flag, serverPort) {
  const child = spawn(
    process.execPath,
    [
      path.join(studio, "node_modules/vite/bin/vite.js"),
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
        VITE_P0_PLATFORM_ADMIN_ENABLED: String(flag),
        VITE_LIVENTO_ENABLE_DEMO_DATA: "true",
        VITE_LIVENTO_ENABLE_DEMO_AUTH: "true",
        VITE_ADMIN_REVENUE_PAID_TIME_BASIS: "true",
      },
    },
  );
  servers.push(child);
  let log = "",
    spawnError;
  child.on("error", (error) => {
    spawnError = error;
  });
  child.stdout.on("data", (chunk) => {
    log += chunk;
  });
  child.stderr.on("data", (chunk) => {
    log += chunk;
  });
  const base = `http://127.0.0.1:${serverPort}`;
  for (let index = 0; index < 200; index++) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error(`Vite failed: ${log}`);
    try {
      if ((await fetch(base)).ok) return base;
    } catch {}
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Vite did not start: ${log}`);
}
async function pageFor(
  base,
  width,
  {
    adminToken = token(),
    scenario = "measured",
    theme = "system",
    handler,
    ignoreCancellation = false,
  } = {},
) {
  const page = await browser.newPage({
    viewport: { width, height: 1000 },
    serviceWorkers: "block",
  });
  activePage = page;
  page.setDefaultTimeout(12000);
  const state = { page, errors: [], requests: [], violations: [] };
  page.on("pageerror", (error) => state.errors.push(error.message));
  await page.addInitScript(
    ({ value, preference, ignore }) => {
      if (value) sessionStorage.setItem("livento.platform_admin.access_token", value);
      localStorage.setItem("livento.platform_admin.theme", preference);
      if (ignore) {
        const originalFetch = window.fetch.bind(window);
        window.fetch = (input, init) =>
          originalFetch(
            input,
            String(input).includes("/platform-admin/") ? { ...init, signal: undefined } : init,
          );
      }
    },
    { value: adminToken, preference: theme, ignore: ignoreCancellation },
  );
  // Fail closed for every /api/v1 route and all external traffic before navigation.
  await page.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.origin !== base) {
      state.violations.push(`EXTERNAL_REQUEST: ${url.origin}${url.pathname}`);
      return route.abort();
    }
    if (!url.pathname.startsWith("/api/v1")) return route.continue();
    const endpoint = url.pathname.replace(/^\/api\/v1\/platform-admin\//, "");
    const view = await page
      .locator('.platform-admin__navigation [aria-current="page"]')
      .getAttribute("data-admin-view", { timeout: 1000 })
      .catch(() => "login");
    state.requests.push({ endpoint, view, method: request.method(), url: request.url() });
    if (endpoint === "login" && handler) return handler(route, endpoint);
    const supportCommand =
      handler &&
      endpoint === "support-cases/71000000-0000-4000-8000-000000000001/commands" &&
      request.method() === "POST";
    if (request.method() === "POST" && orderCommandPath.test(endpoint)) {
      const sent = request.postDataJSON();
      state.orderCommands = [...(state.orderCommands || []), { endpoint, sent }];
      return fulfill(route, orderCommandResponse(endpoint, sent));
    }
    if (!supportCommand && (request.method() !== "GET" || !endpoints.includes(endpoint))) {
      state.violations.push(`UNMATCHED_FIXTURE_ROUTE: ${request.method()} ${url.pathname}`);
      return fulfill(route, { error: { code: "NOT_MOCKED" } }, 500);
    }
    if (request.headers().authorization !== `Bearer ${adminToken}` && !handler)
      state.violations.push("WRONG_ADMIN_IDENTITY");
    if (detailView[endpoint] && view !== detailView[endpoint])
      state.violations.push(`DETAIL_OUTSIDE_VIEW: ${endpoint}:${view}`);
    if (endpoint === "dashboard")
      assert.ok(
        Date.parse(url.searchParams.get("to")) - Date.parse(url.searchParams.get("from")) <=
          31 * 86400000,
        "12m must never widen operational reads",
      );
    if (handler) return handler(route, endpoint);
    return fulfill(route, fixtureResponse(request.url(), scenario));
  });
  await page.goto(`${base}/quan-tri-he-thong`);
  return state;
}
async function settle({ page }) {
  await page.waitForFunction(
    () =>
      !document.querySelector(".platform-admin__state--loading, .platform-admin__skeleton") &&
      ![...document.querySelectorAll(".platform-admin__metric-card")].some((el) =>
        el.textContent.includes("Đang tải"),
      ),
  );
}
async function noOverflow(page) {
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    `document overflow at ${page.viewportSize().width}px`,
  );
}
async function privacy(state) {
  assert.deepEqual(state.errors, []);
  assert.deepEqual(state.violations, []);
  assert.equal(
    state.requests.some((request) => request.endpoint === "dashboard"),
    false,
    "legacy entity dashboard must be withheld before HTTP",
  );
  const dom = await state.page.locator("body").innerHTML();
  for (const marker of Object.values(prohibited))
    assert.ok(!dom.includes(marker), `prohibited field rendered: ${marker}`);
  assert.ok(!dom.includes("secret backend detail"));
  assert.equal(
    await state.page.locator('.platform-admin img[src="x"]').count(),
    0,
    "feedback stays inert",
  );
}
// Aggregate email-outbox panel: truthful counts per scenario and no recipient/raw-error markers.
async function communicationsPanel(state, scenario = "measured") {
  const { page } = state;
  const panel = page.locator(
    '#admin-content section[aria-labelledby="admin-communications-title"]',
  );
  await panel.getByRole("heading", { name: "Vận hành thông báo", exact: true }).waitFor();
  await settle(state);
  const card = (label) =>
    panel
      .locator(".platform-admin__metric-card")
      .filter({ has: page.getByRole("heading", { name: label, exact: true }) });
  const labels = ["Đang chờ", "Đang gửi", "Đã gửi", "Dừng gửi (dead)", "Đã hủy"];
  const values = [];
  for (const label of labels) {
    assert.equal(await card(label).count(), 1, `outbox card present: ${label}`);
    values.push(
      (await card(label).locator(".platform-admin__metric-card-value").textContent()).trim(),
    );
  }
  const alert = panel.getByRole("alert");
  if (scenario === "unknown" || scenario === "unsupported") {
    assert.ok(
      values.every((text) => !/\d/.test(text)),
      `unknown outbox counts are never numeric: ${values}`,
    );
    for (const label of labels) assert.match(await card(label).textContent(), /Chưa có dữ liệu/);
    assert.equal(await alert.count(), 0, "no dead-letter alert without a measured dead count");
    assert.match(await panel.textContent(), /Chờ lâu nhất: Chưa có dữ liệu/);
  } else if (scenario === "measured-zero" || scenario === "empty") {
    assert.ok(
      values.every((text) => /^0(?!\d)/.test(text)),
      `measured zero outbox counts: ${values}`,
    );
    assert.equal(await alert.count(), 0, "zero dead letters raise no alert");
    assert.match(await panel.textContent(), /Chờ lâu nhất: Không có bản ghi/);
  } else {
    assert.deepEqual(
      values.map((text) => text.match(/\d+/)?.[0]),
      ["3", "1", "120", "2", "4"],
    );
    assert.equal(await alert.count(), 1, "measured dead letters raise one operational alert");
    assert.match(await alert.textContent(), /2 thông báo đã dừng gửi/);
  }
  assert.ok(
    state.requests.some(
      (request) =>
        request.endpoint === "operations/communications" &&
        request.method === "GET" &&
        new URL(request.url).searchParams.has("from"),
    ),
    "communications read is a ranged GET",
  );
  const text = await panel.textContent();
  assert.doesNotMatch(
    text,
    /@|last_error|dedupe|smtp|payload|recipient|to_email|tenant|user_id|PROHIBITED/i,
  );
}
// Real user path: the sidebar / icon rail item when it is visible, otherwise the phone drawer behind the
// header Menu button. Clicks only; callers decide what to wait for.
async function selectView(page, view) {
  const item = page.locator(`[data-admin-view="${view}"]`);
  const menu = page.getByRole("button", { name: "Mở menu quản trị", exact: true });
  const nav = page.locator(".platform-admin__navigation");
  await nav.waitFor({ state: "attached" });
  if (await menu.isVisible()) {
    // Decide from the drawer state, not item visibility: a closing drawer still reads as visible mid-slide.
    if ((await nav.getAttribute("data-open")) !== "true") await menu.click();
    await item.waitFor({ state: "visible" });
  }
  await item.click();
}
async function navigate(state, view) {
  const { page } = state;
  // "Góp ý" and "Khảo sát" are tabs inside "Chăm sóc khách hàng", which owns the menu entry.
  const careTabs = { feedback: "Góp ý", survey: "Khảo sát" };
  if (careTabs[view]) {
    if (!(await page.locator("#admin-care-tab-feedback").count()))
      await navigate(state, "customer-care");
    await page.getByRole("tab", { name: careTabs[view], exact: true }).click();
    await settle(state);
    await page.locator(`#${headingIDs[view]}`).waitFor();
    return;
  }
  const current = await page
    .locator('.platform-admin__navigation [aria-current="page"]')
    .getAttribute("data-admin-view");
  if (current === view) {
    // Re-selecting the open view fires no change; the skip link is the keyboard way back to content.
    await page.locator(".platform-admin__skip-link").focus();
    await page.keyboard.press("Enter");
  } else await selectView(page, view);
  await page.waitForFunction(() => document.activeElement?.id === "admin-content");
  assert.equal(await page.locator('.platform-admin__navigation [aria-current="page"]').count(), 1);
  assert.equal(
    await page.locator(`[data-admin-view="${view}"]`).getAttribute("aria-current"),
    "page",
  );
  await settle(state);
  await page.locator(`#${headingIDs[view]}`).waitFor();
}
async function accessibleRegions(page) {
  for (const region of await page
    .locator(
      ".platform-admin__table-scroll, .platform-admin__table-wrap, .platform-admin__chart-scroll",
    )
    .all()) {
    assert.equal(await region.getAttribute("role"), "region");
    assert.ok(await region.getAttribute("aria-label"));
    assert.equal(await region.getAttribute("tabindex"), "0");
    if (await region.isVisible()) {
      await region.focus();
      assert.equal(await region.evaluate((el) => el === document.activeElement), true);
    }
  }
}
async function themeIs(page, theme) {
  await page.waitForFunction(
    (value) => document.querySelector(".platform-admin")?.getAttribute("data-theme") === value,
    theme,
  );
  assert.equal(
    await page.locator(".platform-admin").evaluate((el) => getComputedStyle(el).colorScheme),
    theme,
  );
  // The wrapping label's text includes its options; match the computed accessible name.
  assert.equal(
    await page
      .getByRole("combobox", { name: "Khoảng thời gian", exact: true })
      .evaluate((el) => getComputedStyle(el).colorScheme),
    theme,
  );
}
async function keyboardAndTargets(page) {
  await page.locator(".platform-admin__skip-link").focus();
  assert.equal(
    await page.locator(".platform-admin__skip-link").evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight;
    }),
    true,
    "skip link visible on keyboard focus",
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "admin-content");
  assert.equal(
    await page.locator("#admin-content").evaluate((el) => getComputedStyle(el).outlineStyle),
    "solid",
  );
  await page.locator(".platform-admin__theme-control").focus();
  assert.equal(
    await page
      .locator(".platform-admin__theme-control")
      .evaluate(
        (el) => el === document.activeElement && getComputedStyle(el).outlineStyle === "solid",
      ),
    true,
  );
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .getByRole("button", { name: "Đăng xuất quản trị", exact: true })
      .evaluate(
        (el) => el === document.activeElement && getComputedStyle(el).outlineStyle === "solid",
      ),
    true,
  );
  // One atomic snapshot: controls can re-render between a listing and a per-element read.
  const small = await page
    .locator(
      ".platform-admin button:visible, .platform-admin select:visible, .platform-admin input:visible",
    )
    .evaluateAll((controls) =>
      controls.flatMap((el) => {
        const box = el.getBoundingClientRect();
        // Fractional layout can read 43.996px for a 44px control; compare at 0.1px.
        const atLeast44 = (value) => Math.round(value * 10) / 10 >= 44;
        return atLeast44(box.width) && atLeast44(box.height)
          ? []
          : [
              `${(el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40)} ${box.width.toFixed(2)}x${box.height.toFixed(2)}`,
            ];
      }),
    );
  assert.deepEqual(small, [], "common targets below 44px");
}
async function keyboardNavigation(state) {
  const { page } = state;
  const overview = page.locator('[data-admin-view="overview"]');
  if (!(await overview.isVisible())) {
    // Phones: the Menu button opens a modal drawer. Focus moves in, Escape closes it and returns focus.
    const menu = page.getByRole("button", { name: "Mở menu quản trị", exact: true });
    const close = page.getByRole("button", { name: "Đóng menu quản trị", exact: true });
    await menu.focus();
    await page.keyboard.press("Enter");
    await page.locator('.platform-admin__navigation[role="dialog"]').waitFor();
    assert.equal(
      await close.evaluate((el) => el === document.activeElement),
      true,
      "drawer open moves focus to its close button",
    );
    await page.keyboard.press("Escape");
    await page.locator('.platform-admin__navigation[role="dialog"]').waitFor({ state: "detached" });
    assert.equal(
      await menu.evaluate((el) => el === document.activeElement),
      true,
      "Escape returns focus to the Menu button",
    );
    await page.keyboard.press("Enter");
    await page.locator('.platform-admin__navigation[role="dialog"]').waitFor();
    // Let the drawer finish its own focus move before the script moves focus again.
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("aria-label") === "Đóng menu quản trị",
    );
  }
  // Sidebar, icon rail and open drawer share one DOM order: Tab from Overview reaches the next item.
  await overview.focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .locator('[data-admin-view="media-orders"]')
      .evaluate((el) => el === document.activeElement),
    true,
    "Tab from Overview reaches Đơn ảnh và video",
  );
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "admin-content");
  await page.locator("#admin-media-orders-title").waitFor();
  assert.equal(await page.locator('.platform-admin__navigation [aria-current="page"]').count(), 1);
  assert.equal(
    await page.locator('[data-admin-view="media-orders"]').getAttribute("aria-current"),
    "page",
  );
  assert.equal(
    await page.locator("#admin-content").evaluate((el) => getComputedStyle(el).outlineStyle),
    "solid",
  );
  await navigate(state, "overview");
}
async function browserContrast(page) {
  const pairs = await page.locator(".platform-admin").evaluate((root) => {
    const style = getComputedStyle(root);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    const luminance = (name) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = style.getPropertyValue(name).trim();
      context.fillRect(0, 0, 1, 1);
      const rgb = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    return [
      ["--pa-text", "--pa-canvas", 4.5],
      ["--pa-text-muted", "--pa-surface", 4.5],
      ["--pa-action-fg", "--pa-action-bg", 4.5],
      ["--pa-focus", "--pa-canvas", 3],
      ["--pa-line-strong", "--pa-surface", 3],
    ].map(([foreground, background, minimum]) => {
      const a = luminance(foreground),
        b = luminance(background);
      return {
        foreground,
        background,
        minimum,
        ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      };
    });
  });
  for (const pair of pairs)
    assert.ok(pair.ratio >= pair.minimum, `browser contrast ${JSON.stringify(pair)}`);
}
function assertSidebarViewport(box) {
  assert.equal(box.position, "sticky");
  assert.equal(box.overflowY, "auto");
  assert.equal(box.scrollbarWidth, "thin");
  assert.ok(Math.abs(box.top) <= 1, "sidebar stays at viewport top on long pages");
  assert.ok(Math.abs(box.height - box.viewport) <= 1, "sidebar fills visible left column");
  assert.equal(parseFloat(box.minHeight), box.viewport);
  assert.ok(!["transparent", "rgba(0, 0, 0, 0)"].includes(box.backgroundColor));
  assert.equal(box.coversBottom, true, "no blank left column at viewport bottom");
}
async function sidebarViewport(state) {
  const { page } = state;
  const viewport = page.viewportSize();
  const nav = page.locator(".platform-admin__navigation");
  // Real delivered long data view; no injected content or forced sidebar styles.
  await navigate(state, "data-quality");
  try {
    await page.setViewportSize({ width: viewport.width, height: 560 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    assert.ok(documentHeight > 2 * 560, "long-page fixture must actually overflow the viewport");
    for (const offset of [0, Math.floor(documentHeight / 2), documentHeight]) {
      await page.evaluate((y) => window.scrollTo(0, y), offset);
      await page.waitForFunction(
        (y) =>
          Math.abs(scrollY - Math.min(y, document.documentElement.scrollHeight - innerHeight)) <= 1,
        offset,
      );
      const box = await nav.evaluate((el) => {
        const rect = el.getBoundingClientRect(),
          style = getComputedStyle(el);
        const bottom = document.elementFromPoint(rect.left + 8, innerHeight - 4);
        return {
          top: rect.top,
          height: rect.height,
          viewport: innerHeight,
          position: style.position,
          minHeight: style.minHeight,
          overflowY: style.overflowY,
          scrollbarWidth: style.scrollbarWidth,
          backgroundColor: style.backgroundColor,
          coversBottom: bottom === el || el.contains(bottom),
        };
      });
      assertSidebarViewport(box);
    }
    // Header, search and the collapse control stay pinned; the grouped list is the scroller.
    const list = page.locator(".platform-admin__navigation-groups");
    assert.equal(
      await list.evaluate((el) => el.scrollHeight > el.clientHeight),
      true,
      "short desktop viewport must exercise independent nav overflow",
    );
    await list.evaluate((el) => {
      el.scrollTop = 0;
    });
    const documentOffset = await page.evaluate(() => scrollY);
    await list.hover();
    await page.mouse.wheel(0, 360);
    await page.waitForFunction(
      () => document.querySelector(".platform-admin__navigation-groups").scrollTop > 0,
    );
    assert.equal(
      await page.evaluate(() => scrollY),
      documentOffset,
      "nav wheel must not scroll main page",
    );
    await noOverflow(page);
  } finally {
    await page.locator(".platform-admin__navigation-groups").evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.setViewportSize(viewport);
    await navigate(state, "overview");
    await page.evaluate(() => window.scrollTo(0, 0));
  }
}
async function themeRoundTrip(state) {
  const { page } = state;
  const initial = await page.locator(".platform-admin").getAttribute("data-theme");
  const snapshot = () =>
    page.evaluate(() => ({
      view: document
        .querySelector('.platform-admin__navigation [aria-current="page"]')
        ?.getAttribute("data-admin-view"),
      period: document.querySelector(".platform-admin__filters select").value,
      pagination: [...document.querySelectorAll(".platform-admin__pagination")].map(
        (el) => el.textContent,
      ),
      session: sessionStorage.getItem("livento.platform_admin.access_token"),
    }));
  const before = await snapshot(),
    reads = state.requests.length;
  assert.equal(await page.locator(".platform-admin__theme-control").count(), 1);
  assert.equal(await page.locator(".platform-admin__theme-options").count(), 0);
  for (const next of [initial === "dark" ? "light" : "dark", initial]) {
    const current = next === "dark" ? "light" : "dark";
    const toggle = page.getByRole("button", {
      name: next === "light" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối",
      exact: true,
    });
    assert.equal(
      await toggle.locator(current === "dark" ? ".lucide-sun" : ".lucide-moon").count(),
      1,
    );
    await toggle.click();
    await themeIs(page, next);
    assert.equal(
      await page.locator(".platform-admin__theme-control").getAttribute("aria-label"),
      next === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối",
    );
    assert.equal(
      await page
        .locator(".platform-admin__theme-control")
        .locator(next === "dark" ? ".lucide-sun" : ".lucide-moon")
        .count(),
      1,
    );
    assert.equal(
      await page.evaluate(() => localStorage.getItem("livento.platform_admin.theme")),
      next,
    );
    assert.deepEqual(await snapshot(), before, "theme keeps view, filter, pagination and session");
    assert.equal(state.requests.length, reads, "theme must not reload data");
  }
}
async function reducedMotionIsZero(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const moving = await page.locator(".platform-admin").evaluate((root) => {
    const nonzero = (value) => value.split(",").some((duration) => parseFloat(duration) !== 0);
    return [root, ...root.querySelectorAll("*")].flatMap((el) =>
      [null, "::before", "::after"].flatMap((pseudo) => {
        const style = getComputedStyle(el, pseudo);
        return nonzero(style.transitionDuration) || nonzero(style.animationDuration)
          ? [`${el.className}/${pseudo || "element"}`]
          : [];
      }),
    );
  });
  assert.deepEqual(
    moving,
    [],
    "reduced motion must zero every transition and animation, including pseudo-elements",
  );
}
async function shellPolish(state, width) {
  const { page } = state;
  const desktop = width >= 1024;
  const persistent = width >= 768;
  // Sidebar (>=1024) and icon rail (768-1023) list the groups; phones keep them in a closed drawer.
  if (!persistent)
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector(".platform-admin__navigation")).visibility ===
        "hidden",
    );
  assert.equal(await page.locator(".platform-admin__navigation-groups").isVisible(), persistent);
  assert.equal(
    await page.getByRole("button", { name: "Mở menu quản trị", exact: true }).isVisible(),
    !persistent,
  );
  // The old native compact select is never a visible control at any width.
  assert.equal(await page.locator(".platform-admin__navigation-compact").isVisible(), false);
  await themeRoundTrip(state);
  const toggle = page.locator(".platform-admin__theme-control");
  const logout = page.getByRole("button", { name: "Đăng xuất quản trị", exact: true });
  const a = await toggle.boundingBox(),
    b = await logout.boundingBox();
  assert.equal(a.width, 44);
  assert.equal(a.height, 44);
  assert.ok(Math.abs(a.y - b.y) <= 1 && Math.abs(a.height - b.height) <= 1, "theme/logout align");
  const radii = await page
    .locator(".platform-admin__header-actions > button")
    .evaluateAll((buttons) => buttons.map((el) => getComputedStyle(el).borderRadius));
  assert.equal(radii.length, 2);
  assert.equal(radii[0], radii[1]);
  assert.ok(Math.abs(b.x - (a.x + a.width) - 8) <= 1, "consistent action gap");
  // Leave the pointer away before measuring a representative visible hover property.
  await page.mouse.move(0, 0);
  const background = await toggle.evaluate(async (el) => {
    // Flush the non-hover style, then let any pointer-leave transition finish.
    getComputedStyle(el).backgroundColor;
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return getComputedStyle(el).backgroundColor;
  });
  await toggle.hover();
  await page.waitForFunction(
    (before) =>
      getComputedStyle(document.querySelector(".platform-admin__theme-control")).backgroundColor !==
      before,
    background,
  );
  assert.notEqual(await toggle.evaluate((el) => getComputedStyle(el).backgroundColor), background);
  await reducedMotionIsZero(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  if (desktop) await sidebarViewport(state);
  await noOverflow(page);
}
async function routeMatrix(enabled) {
  for (const width of widths)
    for (const theme of ["light", "dark"]) {
      const state = await pageFor(enabled, width, { theme });
      await state.page
        .getByRole("heading", { name: "Tổng quan kinh doanh", exact: true })
        .waitFor();
      await check(`${width}/${theme}/shell`, async () => {
        await settle(state);
        await themeIs(state.page, theme);
        await keyboardAndTargets(state.page);
        await keyboardNavigation(state);
        await browserContrast(state.page);
        await shellPolish(state, width);
      });
      assert.deepEqual(
        await state.page.locator(".platform-admin__navigation-groups h2").allTextContents(),
        [
          "Tổng quan",
          "Đơn hàng nội dung",
          "Khách hàng & hỗ trợ",
          "Doanh thu & thanh toán",
          "Phân tích",
          "Vận hành",
          "Hệ thống",
        ],
      );
      assert.equal(await state.page.locator("[data-admin-view]").count(), 23);
      if (width >= 1024) {
        assert.ok(
          (await state.page.locator(".platform-admin__navigation").boundingBox()).x <
            (await state.page.locator("#admin-content").boundingBox()).x,
        );
      }
      for (const view of views)
        await check(`${width}/${theme}/${view}`, async () => {
          await navigate(state, view);
          assert.ok(
            await state.page.locator("#admin-content h2").count(),
            `view has heading: ${view}`,
          );
          if (view === "customer-care") {
            await state.page.getByRole("button", { name: "Xem hồ sơ" }).first().focus();
            await state.page.keyboard.press("Enter");
            await state.page.getByRole("heading", { name: "Chi tiết hồ sơ" }).waitFor();
            await state.page.getByText("Hỗ trợ thử nghiệm", { exact: true }).waitFor();
            // Keep keyboard modality for the following :focus-visible skip-link check.
            await state.page.getByText("Quản lý hồ sơ", { exact: true }).focus();
            await state.page.keyboard.press("Enter");
            await keyboardAndTargets(state.page);
          }
          if (view === "cost-tenants") {
            const body = state.page.locator("#admin-content");
            await body.getByText("Biên lợi nhuận chỉ trừ chi phí avatar (cận trên)").waitFor();
            await body.getByRole("table", { name: /Chi phí theo gói/ }).waitFor();
            await body.getByRole("table", { name: /Chi phí theo khách/ }).waitFor();
            const text = await body.innerText();
            assert.match(text, /-57,14%/, "negative margin shown");
            assert.match(text, /Không rõ/, "unknown avatar values say Không rõ");
            assert.doesNotMatch(text, /credit/i);
          }
          if (view === "overview") {
            const legacy = state.page.locator(".platform-admin__legacy-detail");
            await legacy
              .getByRole("heading", { name: "Bảng quản trị chưa được bật", exact: true })
              .waitFor();
            assert.equal(await legacy.getByRole("tab").count(), 0);
            assert.equal(
              await legacy
                .locator(".platform-admin__metric, .platform-admin__top-merchants li")
                .count(),
              0,
              "withheld legacy data must not appear as measured margins or merchant rankings",
            );
            const overview = state.page.locator(".platform-admin__overview");
            const live = overview.locator(".platform-admin__metric-card").filter({
              has: state.page.getByRole("heading", {
                name: "Phiên đang live",
                exact: true,
              }),
            });
            assert.equal(
              await live.locator(".platform-admin__metric-card-value").textContent(),
              "3",
            );
            const customers = overview.locator(".platform-admin__metric-card").filter({
              has: state.page.getByRole("heading", { name: "Khách hàng", exact: true }),
            });
            assert.equal(
              await customers.locator(".platform-admin__metric-card-value").textContent(),
              "7",
            );
          }
          if (["livestream", "ai-quality", "credit-costs"].includes(view)) {
            if (view === "credit-costs")
              await state.page.getByText("Số liệu tổng hợp ví chưa có", { exact: false }).waitFor();
            else
              await state.page
                .locator(".platform-admin__state--disabled")
                .getByRole("heading", { name: "Chức năng chưa được bật", exact: true })
                .waitFor();
          }
          if (view === "data-quality") {
            assert.match(
              await state.page.locator("#admin-content").textContent(),
              /Dữ liệu một phần \(partial\)/,
            );
            assert.equal(
              await state.page
                .getByRole("region", { name: "Bảng danh mục chỉ số", exact: true })
                .locator("tbody tr")
                .count(),
              44,
            );
          }
          if (view === "notifications") await communicationsPanel(state);
          if (view === "geography") {
            const coverage = state.page.locator(".platform-admin__metric-card").filter({
              has: state.page.getByRole("heading", { name: "Độ phủ khu vực", exact: true }),
            });
            assert.equal(await coverage.count(), 2);
            assert.ok(
              (
                await coverage.locator(".platform-admin__metric-card-value").allTextContents()
              ).every((text) => /^5/.test(text)),
            );
          }
          for (const summary of await state.page
            .locator(".platform-admin__chart-data summary")
            .all())
            await summary.click();
          await accessibleRegions(state.page);
          await noOverflow(state.page);
          await privacy(state);
          if (captureScreenshots)
            await state.page.screenshot({
              path: path.join(output, `${view}-${theme}-${width}.png`),
              fullPage: true,
            });
        });
      await state.page.close();
    }
}
async function annualRangeChecks(state) {
  const { page } = state;
  const period = page.getByRole("combobox", { name: "Khoảng thời gian", exact: true });
  const annual = period.locator('option[value="12m"]');
  const firstRead = state.requests.length;
  for (const view of ["livestream", "ai-quality", "credit-costs"]) {
    if (view !== "livestream") await navigate(state, "overview");
    // Read the option itself: Playwright isDisabled() follows its enclosing
    // label to the enabled select, producing a false negative for this markup.
    assert.equal(
      await annual.evaluate((option) => option.disabled),
      false,
      "business annual option enabled",
    );
    await period.selectOption("12m");
    await settle(state);
    assert.ok(
      state.requests
        .slice(firstRead)
        .some(
          (r) => r.endpoint === "revenue" && new URL(r.url).searchParams.get("bucket") === "month",
        ),
      "annual business request uses monthly buckets",
    );
    await navigate(state, view);
    assert.equal(await period.inputValue(), "31d", `${view}: annual selection coerces to 31d`);
    assert.equal(
      await annual.evaluate((option) => option.disabled),
      true,
      `${view}: annual option disabled`,
    );
    assert.equal(
      state.requests.some((r) => r.endpoint === "dashboard"),
      false,
      "annual selection must not send the withheld legacy dashboard request",
    );
    if (view === "credit-costs")
      await page.getByText("Số liệu tổng hợp ví chưa có", { exact: false }).waitFor();
    else
      await page
        .locator(".platform-admin__state--disabled")
        .getByRole("heading", { name: "Chức năng chưa được bật", exact: true })
        .waitFor();
    assert.equal(await period.isEnabled(), true, "range remains usable without legacy data");
  }
}
// Calendar periods are counted in Vietnam time and the grouping can be changed; the operational
// views, which only answer up to 31 days, cannot take the year.
async function calendarRangeChecks(state) {
  const { page } = state;
  const period = page.getByRole("combobox", { name: "Khoảng thời gian", exact: true });
  const group = page.getByRole("combobox", { name: "Nhóm theo", exact: true });
  const revenueFrom = (since) =>
    state.requests
      .slice(since)
      .filter((r) => r.endpoint === "revenue")
      .map((r) => new URL(r.url).searchParams);
  let since = state.requests.length;
  await period.selectOption("month");
  await settle(state);
  let latest = revenueFrom(since).at(-1);
  assert.ok(latest, "this month sends a revenue request");
  const local = new Date(new Date(latest.get("from")).getTime() + 7 * 3600 * 1000);
  assert.deepEqual(
    [local.getUTCDate(), local.getUTCHours(), local.getUTCMinutes()],
    [1, 0, 0],
    "this month starts on the 1st at 00:00 Vietnam time",
  );
  assert.equal(latest.get("bucket"), "day");
  assert.equal(await group.inputValue(), "day");
  since = state.requests.length;
  await group.selectOption("week");
  await settle(state);
  assert.ok(
    revenueFrom(since).some((q) => q.get("bucket") === "week"),
    "grouping by week is sent to the API",
  );
  since = state.requests.length;
  await period.selectOption("year");
  await settle(state);
  latest = revenueFrom(since).at(-1);
  assert.equal(latest.get("bucket"), "month", "this year starts grouped by month");
  assert.equal(await group.inputValue(), "month", "choosing a period resets the grouping");
  const yearStart = new Date(new Date(latest.get("from")).getTime() + 7 * 3600 * 1000);
  assert.deepEqual(
    [yearStart.getUTCMonth(), yearStart.getUTCDate(), yearStart.getUTCHours()],
    [0, 1, 0],
    "this year starts on 1 January at 00:00 Vietnam time",
  );
  // Grouping by year is offered inside the bounded window, with its limits said in plain words.
  since = state.requests.length;
  await group.selectOption("year");
  await settle(state);
  assert.ok(
    revenueFrom(since).some((q) => q.get("bucket") === "year"),
    "grouping by year is sent to the API",
  );
  assert.equal(await group.getAttribute("aria-describedby"), "admin-bucket-help");
  await page.getByText(/chưa so sánh nhiều năm/).waitFor();
  // The order list is by creation date, the revenue by paid date: the page says so instead of
  // letting the two be added up.
  await navigate(state, "revenue");
  await page.getByText(/không cộng danh sách này để đối chiếu với biểu đồ/).waitFor();
  await navigate(state, "livestream");
  assert.equal(await period.inputValue(), "31d", "an operational view cannot keep the year");
  assert.equal(
    await period.locator('option[value="year"]').evaluate((option) => option.disabled),
    true,
    "the year is disabled in an operational view",
  );
  await period.selectOption("today");
  await settle(state);
  assert.equal(await period.inputValue(), "today", "today is usable in an operational view");
}
// A failed revenue read says why (server, rejected, no connection, unreadable answer), shows the
// status and a sanitised request id, never the body of the answer, and can be read again.
async function revenueFailureChecks(enabled) {
  const scenarios = [
    {
      name: "server",
      respond: (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: { "x-request-id": "req-0a1b2c3d4e" },
          body: JSON.stringify({
            success: false,
            error: { code: "INTERNAL_ERROR", message: "secret internals" },
          }),
        }),
      cause: /Máy chủ báo lỗi/,
      proof: [/HTTP 500/, /Mã yêu cầu: req-0a1b2c3d4e/],
    },
    {
      name: "rejected",
      respond: (route) =>
        route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ success: false, error: { message: "secret internals" } }),
        }),
      cause: /Máy chủ từ chối yêu cầu/,
      proof: [/HTTP 400/],
    },
    {
      name: "network",
      respond: (route) => route.abort("failed"),
      cause: /Không kết nối được máy chủ/,
      proof: [],
    },
    {
      name: "unreadable",
      respond: (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, data: { unexpected: "shape" } }),
        }),
      cause: /Dữ liệu trả về không đọc được|không đúng dạng giao diện/,
      proof: [],
    },
  ];
  for (const scenario of scenarios)
    await check(`Revenue failure (${scenario.name}) is explained and can be retried`, async () => {
      let failing = true;
      const state = await pageFor(enabled, 390, {
        handler: async (route, endpoint) =>
          endpoint === "revenue" && failing
            ? scenario.respond(route)
            : fulfill(route, fixtureResponse(route.request().url())),
      });
      const { page } = state;
      await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
      // Wait for the explanation itself: settle() can return before the first read has started.
      await page.getByText(scenario.cause).first().waitFor();
      await settle(state);
      const overview = await page.locator("body").innerText();
      assert.match(overview, scenario.cause, "the overview says why revenue is unavailable");
      for (const proof of scenario.proof) assert.match(overview, proof);
      assert.doesNotMatch(overview, /secret internals/, "the body of the answer is never shown");
      await navigate(state, "revenue");
      const alert = page.locator(".platform-admin__state--unavailable").first();
      await alert.waitFor();
      const shown = await alert.innerText();
      assert.match(shown, scenario.cause);
      for (const proof of scenario.proof) assert.match(shown, proof);
      assert.doesNotMatch(shown, /secret internals/);
      failing = false;
      await alert.getByRole("button", { name: "Thử lại", exact: true }).click();
      await settle(state);
      assert.equal(
        await page.locator(".platform-admin__state--unavailable").count(),
        0,
        "the read works again",
      );
      assert.deepEqual(state.errors, []);
      await state.page.close();
    });
}
async function customerCareChecks(enabled) {
  await check("Customer Care management, conflict refresh and separate grants", async () => {
    let version = 1,
      status = "new",
      priority = "normal",
      assignee = "",
      conflict = false,
      denied = false;
    const writes = [];
    const events = [];
    const state = await pageFor(enabled, 390, {
      handler: async (route, endpoint) => {
        const request = route.request();
        if (!endpoint.startsWith("support-cases"))
          return fulfill(route, fixtureResponse(request.url()));
        if (request.method() === "POST") {
          const body = request.postDataJSON();
          writes.push({ body, key: request.headers()["idempotency-key"] });
          assert.equal(body.expected_version, version);
          assert.match(
            writes.at(-1).key,
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
          );
          if (denied) return fulfill(route, { private: "secret backend detail" }, 403);
          if (conflict) {
            version++;
            return fulfill(route, { private: "secret backend detail" }, 409);
          }
          version++;
          if (body.status) status = body.status;
          if (body.priority) priority = body.priority;
          if (body.action === "assign") assignee = body.assignee || "";
          events.push({
            case_id: supportID,
            version,
            kind: body.action,
            operator_subject: supportAssignee,
            status,
            priority,
            ...(assignee ? { assignee } : {}),
            resolution_code: body.resolution_code || "",
            created_at: "2026-10-02T00:00:00Z",
          });
          return fulfill(route, {
            id: supportID,
            version,
            status,
            updated_at: "2026-10-02T00:00:00Z",
          });
        }
        const data = fixtureResponse(request.url());
        if (endpoint === "support-cases/" + supportID) {
          Object.assign(data, { version, status, priority });
          if (assignee) data.assignee = assignee;
        }
        if (endpoint.endsWith("/history")) data.items.push(...events);
        return fulfill(route, data);
      },
    });
    const { page } = state;
    await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
    await navigate(state, "customer-care");
    await page.getByRole("button", { name: "Xem hồ sơ" }).first().click();
    await page.getByRole("heading", { name: "Chi tiết hồ sơ" }).waitFor();
    await page.getByText("Hỗ trợ thử nghiệm", { exact: true }).waitFor();
    const supportCreatedAt = fixtureResponse(
      `/api/v1/platform-admin/support-cases/${supportID}`,
    ).created_at;
    const expectedSupportTime = await page.evaluate(
      (value) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
      supportCreatedAt,
    );
    assert.ok(
      (await page.locator("#admin-content").innerText()).includes(expectedSupportTime),
      "Customer Care renders fixture creation time in Asia/Ho_Chi_Minh",
    );
    await page.getByText("Quản lý hồ sơ", { exact: true }).click();
    await page.getByRole("button", { name: "Chuyển sang Đang xử lý", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
    assert.equal(writes[0].body.status, "open");
    await page.getByRole("combobox", { name: "Ưu tiên mới", exact: true }).selectOption("high");
    await page.getByRole("button", { name: "Lưu ưu tiên", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
    assert.equal(writes[1].body.expected_version, 2);
    await page
      .getByRole("textbox", { name: "Mã người phụ trách mới", exact: true })
      .fill(supportAssignee);
    await page.getByRole("button", { name: "Lưu phân công", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
    assert.equal(writes[2].body.assignee, supportAssignee);
    assert.equal(writes[2].body.expected_version, 3);
    await page.getByRole("textbox", { name: "Mã người phụ trách mới", exact: true }).fill("");
    await page.getByRole("button", { name: "Lưu phân công", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
    assert.equal(writes[3].body.assignee, "");
    conflict = true;
    const before = state.requests.length;
    await page.getByRole("button", { name: "Chuyển sang Chờ phản hồi", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Hồ sơ đã thay đổi" }).waitFor();
    await settle(state);
    assert.ok(state.requests.slice(before).some((r) => r.endpoint.endsWith("/history")));
    assert.ok(
      state.requests.slice(before).some((r) => r.endpoint === "support-cases/" + supportID),
    );
    assert.equal(new Set(writes.map((w) => w.key)).size, writes.length);
    conflict = false;
    await page.getByRole("button", { name: "Chuyển sang Chờ phản hồi", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
    const resolveButton = page.getByRole("button", {
      name: "Chuyển sang Đã giải quyết",
      exact: true,
    });
    assert.equal(await resolveButton.isDisabled(), true);
    await page
      .getByRole("combobox", { name: "Kết quả giải quyết", exact: true })
      .selectOption("customer_confirmed");
    await page
      .getByRole("textbox", { name: "Tóm tắt giải quyết", exact: true })
      .fill("Đã kiểm tra theo yêu cầu hỗ trợ");
    await resolveButton.click();
    await page.getByRole("status").filter({ hasText: "Đã cập nhật" }).waitFor();
    assert.equal(writes.at(-1).body.resolution_code, "customer_confirmed");
    assert.equal(writes.at(-1).body.resolution_summary, "Đã kiểm tra theo yêu cầu hỗ trợ");
    denied = true;
    await page.getByRole("combobox", { name: "Ưu tiên mới", exact: true }).selectOption("urgent");
    await page.getByRole("button", { name: "Lưu ưu tiên", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "không có quyền quản lý" }).waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Lưu ưu tiên", exact: true }).isDisabled(),
      true,
    );
    assert.ok(await page.getByText("Hỗ trợ thử nghiệm", { exact: true }).isVisible());
    await noOverflow(page);
    await privacy(state);
    await page.close();
  });
}
const supportID = "71000000-0000-4000-8000-000000000001";
const supportAssignee = "71000000-0000-4000-8000-000000000003";
async function behaviorChecks(enabled, disabled) {
  await check("unmatched /api/v1 requests fail closed", async () => {
    const state = await pageFor(enabled, 390);
    await state.page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
    await settle(state);
    const response = await state.page.evaluate(async () => {
      const result = await fetch("/api/v1/unapproved");
      return { status: result.status, body: await result.json() };
    });
    assert.deepEqual(response, { status: 500, body: { error: { code: "NOT_MOCKED" } } });
    assert.deepEqual(state.violations, ["UNMATCHED_FIXTURE_ROUTE: GET /api/v1/unapproved"]);
    assert.deepEqual(state.errors, []);
    await state.page.close();
  });
  await check("system theme, explicit override, auth/filter/page preservation", async () => {
    const state = await pageFor(enabled, 1440),
      { page } = state;
    await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
    await settle(state);
    await page.emulateMedia({ colorScheme: "dark" });
    await themeIs(page, "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await themeIs(page, "light");
    await navigate(state, "users");
    await page
      .getByRole("navigation", { name: "Phân trang khách hàng" })
      .getByRole("button", { name: "Trang sau" })
      .click();
    await page.getByText("Trang 2", { exact: true }).waitFor();
    await settle(state);
    const reads = state.requests.length,
      before = await page.evaluate(() =>
        sessionStorage.getItem("livento.platform_admin.access_token"),
      );
    await page.getByRole("button", { name: "Chuyển sang giao diện tối", exact: true }).click();
    await themeIs(page, "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await themeIs(page, "dark");
    assert.equal(await page.getByText("Trang 2", { exact: true }).count(), 1);
    assert.equal(state.requests.length, reads);
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("livento.platform_admin.access_token")),
      before,
    );
    await page.getByRole("button", { name: "Chuyển sang giao diện sáng", exact: true }).click();
    await themeIs(page, "light");
    await themeRoundTrip(state);
    await privacy(state);
    await page.close();
  });
  await check(
    "filters, pagination, survey channel minimization, bounded annual range",
    async () => {
      const state = await pageFor(enabled, 390),
        { page } = state;
      await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
      await settle(state);
      await annualRangeChecks(state);
      await navigate(state, "overview");
      await calendarRangeChecks(state);
      await navigate(state, "overview");
      await navigate(state, "users");
      await page
        .getByRole("combobox", { name: "Trạng thái tài khoản", exact: true })
        .selectOption("inactive");
      await settle(state);
      assert.ok(
        state.requests.some(
          (r) => r.endpoint === "users" && new URL(r.url).searchParams.get("state") === "inactive",
        ),
      );
      await page.getByText("Thanh toán gần nhất (giờ Việt Nam)", { exact: true }).waitFor();
      await navigate(state, "survey");
      const survey = page.locator('section[aria-labelledby="admin-survey-contacts-title"]');
      assert.ok((await survey.textContent()).includes(maskedEmail));
      assert.ok(!(await survey.textContent()).includes(maskedPhone));
      await page.getByRole("combobox", { name: "Kênh liên hệ", exact: true }).selectOption("phone");
      await settle(state);
      assert.ok((await survey.textContent()).includes(maskedPhone));
      assert.ok(!(await survey.textContent()).includes(maskedEmail));
      for (const cohort of [
        "low_rating",
        "active_studio",
        "new_customer",
        "paying_customer",
        "feedback_followup",
      ]) {
        await page
          .getByRole("combobox", { name: "Nhóm khảo sát", exact: true })
          .selectOption(cohort);
        await settle(state);
        assert.ok(
          state.requests.some(
            (r) =>
              r.endpoint === "survey-contacts" &&
              new URL(r.url).searchParams.get("channel") === "phone" &&
              new URL(r.url).searchParams.get("cohort") === cohort,
          ),
        );
      }
      await page
        .getByRole("navigation", { name: "Phân trang ứng viên khảo sát" })
        .getByRole("button", { name: "Trang sau" })
        .click();
      await page.getByText("Trang ứng viên 2", { exact: true }).waitFor();
      await page.getByRole("combobox", { name: "Kênh liên hệ", exact: true }).selectOption("email");
      await page.getByText("Trang ứng viên 1", { exact: true }).waitFor();
      await settle(state);
      await navigate(state, "feedback");
      await page
        .getByRole("navigation", { name: "Phân trang góp ý" })
        .getByRole("button", { name: "Trang sau" })
        .click();
      await page.getByText("Trang 2", { exact: true }).waitFor();
      await page
        .getByRole("combobox", { name: "Đồng ý liên hệ lại", exact: true })
        .selectOption("false");
      await page.getByText("Trang 1", { exact: true }).waitFor();
      await settle(state);
      assert.ok(
        state.requests.some(
          (r) =>
            r.endpoint === "feedback" &&
            new URL(r.url).searchParams.get("follow_up") === "false" &&
            new URL(r.url).searchParams.get("offset") === "0",
        ),
      );
      await noOverflow(page);
      await privacy(state);
      await page.close();
    },
  );
  for (const width of [390, 1280])
    await check(`order commands dialog ${width}`, async () => {
      const state = await pageFor(enabled, width),
        { page } = state;
      await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
      await settle(state);
      await navigate(state, "revenue");
      await page.locator("#admin-revenue-orders-title").waitFor();
      const pending = page.getByRole("row").filter({ hasText: "Đang chờ" });
      assert.equal(await pending.getByRole("button", { name: "Ghi nhận hoàn tiền" }).count(), 0);
      const refunded = page.getByRole("row").filter({ hasText: /Đã hoàn tiền/ });
      assert.equal(await refunded.getByRole("button").count(), 0);
      await pending.getByRole("button", { name: "Hủy đơn" }).first().click();
      const dialog = page.locator("dialog[open]");
      await dialog.waitFor();
      await dialog.getByRole("button", { name: "Xác nhận hủy đơn" }).click();
      await dialog.getByText("Nhập lý do.").waitFor();
      await dialog.getByLabel(/^Lý do/).fill("Khách không thanh toán");
      await dialog.getByRole("button", { name: "Xác nhận hủy đơn" }).click();
      await dialog.getByText("Đã hủy đơn.", { exact: false }).waitFor();
      await noOverflow(page);
      await dialog.getByRole("button", { name: "Đóng" }).click();
      await page.locator("dialog[open]").waitFor({ state: "detached" });
      const paid = page
        .getByRole("row")
        .filter({ hasText: "Đã thanh toán" })
        .filter({ has: page.getByRole("button", { name: "Ghi nhận hoàn tiền" }) });
      await paid.first().getByRole("button", { name: "Ghi nhận hoàn tiền" }).click();
      await dialog.waitFor();
      await dialog
        .getByText("Hệ thống chỉ ghi nhận. Tiền phải được chuyển cho khách ngoài hệ thống.")
        .first()
        .waitFor();
      assert.equal(await dialog.getByLabel(/^Số tiền hoàn/).getAttribute("readonly"), "");
      await noOverflow(page);
      await dialog.getByLabel(/^Lý do/).fill("Khách yêu cầu hoàn tiền");
      await dialog.getByLabel(/^Mã chuyển khoản/).fill("FT123");
      await dialog.getByRole("button", { name: "Ghi nhận hoàn tiền" }).click();
      await dialog.getByText("Thu hồi một phần").waitFor();
      await dialog.getByText("thu hồi 40/60 phút, chưa thu hồi 20 phút").waitFor();
      await noOverflow(page);
      await dialog.getByRole("button", { name: "Đóng" }).click();
      await page.getByText("Đã hoàn tiền", { exact: false }).first().waitFor();
      assert.deepEqual(
        state.orderCommands.map((c) => c.endpoint.split("/")[2]),
        ["cancel", "refund"],
      );
      assert.deepEqual(state.orderCommands[0].sent, { reason: "Khách không thanh toán" });
      assert.equal(state.orderCommands[1].sent.amount_vnd, 990000);
      assert.equal(state.orderCommands[1].sent.provider_reference, "FT123");
      await privacy(state);
      await page.close();
    });
  // The order list can be windowed by paid time (the basis the revenue is counted by). The choice is
  // sent to the API, the page explains it, and the rows are the paid cohort, not the created list.
  for (const width of [390, 1280])
    await check(`revenue order list by paid time ${width}`, async () => {
      const state = await pageFor(enabled, width),
        { page } = state;
      await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
      await settle(state);
      await navigate(state, "revenue");
      await page.locator("#admin-revenue-orders-title").waitFor();
      const ordersReads = () =>
        state.requests
          .filter((r) => r.endpoint === "revenue/orders")
          .map((r) => new URL(r.url).searchParams);
      const basis = page.getByRole("group", { name: "Lọc theo" });
      assert.equal(await basis.getByRole("radio", { name: "Ngày tạo đơn" }).isChecked(), true);
      assert.equal(
        ordersReads().every((q) => !q.has("time_basis")),
        true,
        "the created-date default sends no time_basis",
      );
      await page.getByRole("columnheader", { name: "Tạo đơn (giờ Việt Nam)" }).waitFor();
      assert.ok(
        (await page.getByRole("button", { name: "Hủy đơn" }).count()) > 0,
        "the created list shows a pending order (it can be cancelled)",
      );
      const orderSearch = page.getByRole("textbox", { name: "Mã đơn hàng (UUID)" });
      await orderSearch.fill("invalid");
      await orderSearch.press("Enter");
      await page.getByText("Nhập mã đơn theo định dạng UUID.").waitFor();
      assert.equal(
        ordersReads().some((q) => q.has("order_id")),
        false,
      );
      const orderID = "81000000-0000-4000-8000-000000000001";
      await orderSearch.fill(orderID);
      await orderSearch.press("Enter");
      await page.getByText("Tổng đơn phù hợp: 1", { exact: true }).waitFor();
      assert.equal(ordersReads().at(-1).get("order_id"), orderID);
      await page.getByRole("button", { name: "Bỏ lọc mã đơn" }).click();
      await page.getByText("Tổng đơn phù hợp: 5", { exact: true }).waitFor();
      assert.equal(ordersReads().at(-1).has("order_id"), false);
      await basis.getByRole("radio", { name: "Ngày thanh toán" }).check();
      await page.getByRole("columnheader", { name: "Thanh toán (giờ Việt Nam)" }).waitFor();
      await settle(state);
      const paidReads = ordersReads().filter((q) => q.getAll("time_basis").join() === "paid_at");
      assert.ok(paidReads.length >= 1, "paid_at is sent exactly once per read");
      assert.equal(await basis.getByRole("radio", { name: "Ngày thanh toán" }).isChecked(), true);
      await page.getByText(/chỉ gồm đơn đã thanh toán/).waitFor();
      await page.getByText("Tổng đơn đã thanh toán trong kỳ", { exact: false }).waitFor();
      const section = page.locator("#admin-revenue-orders-title").locator("..");
      assert.equal(
        await page.getByRole("button", { name: "Hủy đơn" }).count(),
        0,
        "no unpaid order in the cohort (only a pending order can be cancelled)",
      );
      assert.equal(
        await section.getByRole("combobox", { name: "Trạng thái đơn" }).isDisabled(),
        true,
        "the status filter is fixed to paid in the paid-time list",
      );
      await noOverflow(page);
      await basis.getByRole("radio", { name: "Ngày tạo đơn" }).check();
      await page.getByRole("columnheader", { name: "Tạo đơn (giờ Việt Nam)" }).waitFor();
      await settle(state);
      assert.equal(
        ordersReads().at(-1).has("time_basis"),
        false,
        "back to created-date sends no time_basis",
      );
      await privacy(state);
      await page.close();
    });
  for (const scenario of ["measured-zero", "unknown", "unsupported", "empty", "stale"])
    await check(`truth/${scenario}`, async () => {
      const state = await pageFor(enabled, 320, { scenario }),
        { page } = state;
      await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
      await settle(state);
      if (scenario === "stale") assert.ok((await page.locator("body").innerText()).includes("cũ"));
      await navigate(state, "revenue");
      const revenue = page.locator(".platform-admin__metric-card").filter({
        has: page.getByRole("heading", { name: "Doanh thu đã thanh toán", exact: true }),
      });
      if (scenario === "unknown") assert.match(await revenue.textContent(), /Chưa có dữ liệu/);
      if (scenario === "unsupported") assert.match(await revenue.textContent(), /Chưa được đo/);
      if (scenario === "measured-zero" || scenario === "empty")
        assert.match(
          await revenue.locator(".platform-admin__metric-card-value").textContent(),
          /^0/,
        );
      if (scenario === "empty")
        assert.equal(
          await page
            .getByText("Không có nhóm doanh thu được nguồn trả về trong kỳ này.", { exact: true })
            .count(),
          2,
        );
      for (const view of [
        "users",
        "feedback",
        "web-analytics",
        "data-quality",
        "notifications",
        "geography",
      ]) {
        await navigate(state, view);
        if (scenario === "empty" && view === "users")
          await page.getByText("Không có khách hàng phù hợp.", { exact: true }).waitFor();
        if (scenario === "empty" && view === "feedback")
          await page.getByText("Chưa có góp ý.", { exact: true }).waitFor();
        if (view === "notifications") await communicationsPanel(state, scenario);
        await noOverflow(page);
        await privacy(state);
      }
      await page.close();
    });
  await check("reduced motion, forced-colors, text 200%, reflow 320px", async () => {
    const state = await pageFor(enabled, 1440),
      { page } = state;
    await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
    await settle(state);
    await reducedMotionIsZero(page);
    assert.equal(
      await page
        .locator(".platform-admin__theme-control")
        .evaluate((el) => getComputedStyle(el).transitionDuration),
      "0s",
    );
    await page.emulateMedia({ forcedColors: "active" });
    assert.equal(await page.evaluate(() => matchMedia("(forced-colors: active)").matches), true);
    await page.locator(".platform-admin__theme-control").focus();
    assert.equal(
      await page
        .locator(".platform-admin__theme-control")
        .evaluate((el) => getComputedStyle(el).outlineStyle),
      "solid",
    );
    await page.screenshot({ path: path.join(output, "forced-colors.png"), fullPage: true });
    await page.emulateMedia({ forcedColors: "none" });
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    for (const width of [1440, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const view of views) {
        await navigate(state, view);
        await noOverflow(page);
        await accessibleRegions(page);
        await privacy(state);
      }
      await page.screenshot({
        path: path.join(output, `text-200-reflow-${width}.png`),
        fullPage: true,
      });
    }
    await page.close();
  });
  await check("flag and merchant claim isolation", async () => {
    const off = await pageFor(disabled, 390);
    await off.page.getByRole("heading", { name: "Trang này chưa lên sóng." }).waitFor();
    assert.deepEqual(off.requests, []);
    await off.page.close();
    const merchant = await pageFor(enabled, 390, {
      adminToken: token("owner", undefined, "owner"),
    });
    await merchant.page.getByRole("heading", { name: "Đăng nhập quản trị hệ thống" }).waitFor();
    assert.deepEqual(merchant.requests, []);
    await merchant.page.close();
  });
  for (const status of [401, 403, 404, 429, 503])
    await check(`safe failure/${status}`, async () => {
      const state = await pageFor(enabled, 390, {
        handler: (route) => fulfill(route, { error: { message: "secret backend detail" } }, status),
      });
      await state.page
        .getByRole("heading", { name: "Tổng quan kinh doanh", exact: true })
        .waitFor();
      await settle(state);
      assert.ok(await state.page.locator('[role="alert"]').count());
      await noOverflow(state.page);
      await privacy(state);
      await state.page.close();
    });
}
async function raceChecks(enabled) {
  for (const kind of ["identity", "filter", "view"])
    await check(`race/${kind}`, async () => {
      let delayed;
      let captured;
      const delayedRequest = new Promise((resolve) => {
        captured = resolve;
      });
      const first = token("operator-race");
      const state = await pageFor(enabled, 390, {
        adminToken: first,
        ignoreCancellation: true,
        handler: (route, endpoint) => {
          const url = new URL(route.request().url());
          const old =
            kind === "identity"
              ? route.request().headers().authorization === `Bearer ${first}`
              : kind === "filter"
                ? Math.round(
                    (Date.parse(url.searchParams.get("to")) -
                      Date.parse(url.searchParams.get("from"))) /
                      3600000,
                  ) === 24
                : endpoint === "users";
          if (endpoint === (kind === "view" ? "users" : "overview") && old && !delayed) {
            delayed = route;
            captured();
            return;
          }
          return fulfill(route, fixtureResponse(route.request().url(), "measured", 303));
        },
      });
      const { page } = state;
      if (kind === "view") {
        await settle(state);
        await selectView(page, "users");
      }
      // Resolved V2 cards can remain visible while overview is pending; synchronize
      // on the delayed request itself before changing identity, filter, or view.
      let captureTimeout;
      try {
        await Promise.race([
          delayedRequest,
          new Promise((_, reject) => {
            captureTimeout = setTimeout(
              () =>
                reject(
                  new Error(
                    `race/${kind}: timed out after 12000ms waiting for delayed /api/v1/platform-admin/${kind === "view" ? "users" : "overview"} request`,
                  ),
                ),
              12000,
            );
          }),
        ]);
      } finally {
        clearTimeout(captureTimeout);
      }
      assert.ok(delayed);
      if (kind === "identity")
        await page.evaluate(async (value) => {
          const { platformSession } = await import("/src/features/platform-admin/session.ts");
          platformSession.set(value);
        }, token("operator-new"));
      else if (kind === "filter")
        await page
          .getByRole("combobox", { name: "Khoảng thời gian", exact: true })
          .selectOption("7d");
      else await navigate(state, "revenue");
      if (kind !== "view")
        await page
          .locator(".platform-admin__overview .platform-admin__metric-card-value")
          .filter({ hasText: /^303$/ })
          .first()
          .waitFor();
      await fulfill(delayed, fixtureResponse(delayed.request().url(), "measured", 101));
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      if (kind === "view") {
        assert.equal(
          await page.getByRole("heading", { name: "Khách hàng", exact: true }).count(),
          0,
        );
        assert.equal(
          await page.getByRole("heading", { name: "Doanh thu", exact: true }).count(),
          1,
        );
      } else
        assert.equal(
          await page
            .locator(".platform-admin__overview .platform-admin__metric-card-value")
            .filter({ hasText: /^101$/ })
            .count(),
          0,
        );
      await privacy(state);
      await page.close();
    });
  await check("expiry clears rendered admin evidence", async () => {
    const state = await pageFor(enabled, 390, {
      adminToken: token("short", Math.floor(Date.now() / 1000) + 4),
    });
    await state.page.locator(".platform-admin__metric-card").first().waitFor();
    await state.page
      .getByRole("heading", { name: "Đăng nhập quản trị hệ thống" })
      .waitFor({ timeout: 7000 });
    assert.equal(await state.page.locator(".platform-admin__metric-card").count(), 0);
    await state.page.close();
  });
  await check("H1 pending renewal cannot restore logged-out session", async () => {
    let logins = 0,
      renewal;
    const state = await pageFor(enabled, 390, {
        adminToken: "",
        handler: (route, endpoint) => {
          if (endpoint === "login") {
            logins++;
            if (logins === 1)
              return fulfill(route, {
                access_token: token("renewal", Math.floor(Date.now() / 1000) + 62),
              });
            renewal = route;
            return;
          }
          return fulfill(route, fixtureResponse(route.request().url()));
        },
      }),
      { page } = state;
    await page.getByLabel("Email quản trị", { exact: true }).fill("operator@example.invalid");
    await page.getByLabel("Mật khẩu", { exact: true }).fill("synthetic-fixture-only");
    await page.getByRole("button", { name: "Mở bảng theo dõi" }).click();
    await page.getByRole("heading", { name: "Tổng quan kinh doanh", exact: true }).waitFor();
    for (let index = 0; index < 50 && !renewal; index++) await page.waitForTimeout(100);
    assert.ok(renewal, "renewal captured");
    await page.getByRole("button", { name: "Đăng xuất quản trị" }).click();
    await page.getByRole("heading", { name: "Đăng nhập quản trị hệ thống" }).waitFor();
    await fulfill(renewal, { access_token: token("renewal") });
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    assert.equal(
      await page.evaluate(() => sessionStorage.getItem("livento.platform_admin.access_token")),
      null,
    );
    assert.equal(await page.locator(".platform-admin__metric-card").count(), 0);
    assert.equal(logins, 2);
    await privacy(state);
    await page.close();
  });
  await check("App rejects misplaced platform credential in merchant session", async () => {
    const page = await browser.newPage(),
      calls = [];
    await page.route("**/src/main.tsx", async (route) => {
      const original = await route.fetch();
      await route.fulfill({
        response: original,
        body: `const {api: isolatedApi}=await import('/src/api.ts');isolatedApi.setTokens(${JSON.stringify({ access_token: token(), refresh_token: "", expires_in: 600 })});\n${await original.text()}`,
      });
    });
    await page.route("**/api/v1/**", (route) => {
      calls.push(route.request().url());
      return route.abort();
    });
    await page.goto(`${enabled}/studio`);
    await page.getByRole("heading", { name: "Không có quyền vận hành doanh nghiệp" }).waitFor();
    assert.deepEqual(calls, []);
    await page.close();
  });
}
(async () => {
  fs.mkdirSync(output, { recursive: true });
  let executionError;
  let completed = false;
  try {
    let enabled, disabled;
    await check("fixture server and Chromium startup", async () => {
      enabled = await start(true, port);
      disabled = await start(false, port + 1);
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.LIVENTO_BROWSER_PATH || undefined,
      });
    });
    await routeMatrix(enabled);
    await customerCareChecks(enabled);
    await revenueFailureChecks(enabled);
    await behaviorChecks(enabled, disabled);
    await raceChecks(enabled);
    completed = true;
  } catch (error) {
    executionError = error;
    if (results.at(-1)?.status !== "fail")
      results.push({ name: "visual execution", status: "fail", error: String(error) });
    throw error;
  } finally {
    if (browser) await browser.close();
    for (const child of servers) child.kill();
    const report = {
      status: completed
        ? "PASS"
        : /spawn EPERM/.test(String(executionError))
          ? "BLOCKED_BY_ENV"
          : "FAIL",
      pass: results.filter((r) => r.status === "pass").length,
      fail: results.filter((r) => r.status === "fail").length,
      skip: 0,
      notRun: Math.max(0, 1 + widths.length * 2 * (views.length + 1) + 16 + 6 - results.length),
      results,
      limitations,
    };
    fs.writeFileSync(path.join(output, "report.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(
      JSON.stringify({
        status: report.status,
        pass: report.pass,
        fail: report.fail,
        skip: report.skip,
        notRun: report.notRun,
        limitations,
      }),
    );
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
