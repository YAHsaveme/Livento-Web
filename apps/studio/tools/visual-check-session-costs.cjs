// Admin "Chi phí theo phiên": real Admin V2 client + strict parser against synthetic fixtures (no live API).
// Screenshots at 1440 and 390 px, light and dark, plus unknown/empty/error states.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { fixtureResponse } = require("./fixtures/platform-admin-v2.cjs");
const studio = path.resolve(__dirname, "..");
const output =
  process.env.LIVENTO_SESSION_COSTS_OUTPUT ||
  path.resolve(studio, "../../output/playwright/session-costs");
const port = Number(process.env.LIVENTO_SESSION_COSTS_PORT || 4189);
const token =
  "header." +
  Buffer.from(
    JSON.stringify({
      sub: "operator-a",
      user_id: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 600,
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: ["livento-platform-admin-api"],
    }),
  ).toString("base64url") +
  ".synthetic-signature";

async function startVite() {
  const child = spawn(
    process.execPath,
    [
      path.join(studio, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--strictPort",
    ],
    {
      cwd: studio,
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...process.env,
        VITE_P0_PLATFORM_ADMIN_ENABLED: "true",
        VITE_LIVENTO_ENABLE_DEMO_DATA: "true",
        VITE_LIVENTO_ENABLE_DEMO_AUTH: "true",
      },
    },
  );
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) throw new Error("Vite failed to start");
    try {
      if ((await fetch(base)).ok) return { child, base };
    } catch {}
    await new Promise((done) => setTimeout(done, 100));
  }
  child.kill();
  throw new Error("Vite did not start");
}

async function open(browser, base, { width, theme, scenario, failCosts }) {
  const page = await browser.newPage({
    viewport: { width, height: 1000 },
    serviceWorkers: "block",
  });
  const state = { page, errors: [], costRequests: [], violations: [] };
  page.on("pageerror", (error) => state.errors.push(error.message));
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript(
    ({ value, preference }) => {
      sessionStorage.setItem("livento.platform_admin.access_token", value);
      localStorage.setItem("livento.platform_admin.theme", preference);
    },
    { value: token, preference: theme },
  );
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (!url.pathname.startsWith("/api/v1")) return route.continue();
    if (url.pathname.endsWith("/costs/sessions")) {
      state.costRequests.push(url);
      if (failCosts)
        return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    }
    try {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(fixtureResponse(route.request().url(), scenario)),
      });
    } catch {
      state.violations.push(url.pathname);
      return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    }
  });
  await page.goto(`${base}/quan-tri-he-thong`);
  const nav =
    width >= 980
      ? page.locator('[data-admin-view="credit-costs"]')
      : page.getByRole("combobox", { name: "Khu vực quản trị", exact: true });
  await nav.waitFor();
  if (width >= 980) await nav.click();
  else await nav.selectOption("credit-costs");
  await page.getByRole("tab", { name: "Chi phí phiên", exact: true }).click();
  await page.getByRole("heading", { name: "Chi phí phiên", exact: true }).waitFor();
  return state;
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const { child, base } = await startVite();
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390])
      for (const theme of ["light", "dark"]) {
        const tag = `${width}-${theme}`;
        const state = await open(browser, base, { width, theme, scenario: "measured" });
        const { page } = state;
        const text = () => page.locator("#admin-content").innerText();
        await page.getByRole("region", { name: "Bảng chi phí theo phiên live" }).waitFor();
        const body = await text();
        assert.match(body, /Đã đo[\s\S]*Ước tính[\s\S]*Chưa tính/);
        assert.match(body, /một phần/);
        assert.match(body, /Chưa có dữ liệu/);
        assert.match(body, /182\.000 token/);
        assert.match(body, /21\.000 ký tự/);
        assert.match(body, /1\.860 giây/);
        assert.match(body, /Bảng đơn giá: mau-2026-10/);
        assert.match(
          body,
          /Avatar tính theo giá vượt gói \$0\.19\/phút cho mọi phút \(cận trên\), không phải hóa đơn tháng; phần lớn phút nằm trong gói đã trả/,
        );
        const avatarCells = page.getByRole("region", { name: "Bảng chi phí theo phiên live" });
        assert.equal(
          await avatarCells.getByText("Cận trên theo giá vượt gói", { exact: true }).count(),
          1,
        );
        assert.ok(!/US\$|NaN|undefined/.test(body), "no stray formatting");
        assert.equal(await overflow(page), true, `overflow at ${tag}`);
        // Exactly the four allowed query keys.
        for (const url of state.costRequests)
          assert.deepEqual([...url.searchParams.keys()].sort(), ["from", "limit", "offset", "to"]);
        assert.deepEqual(state.errors, []);
        assert.deepEqual(state.violations, []);
        await page.screenshot({ path: path.join(output, `costs-${tag}.png`), fullPage: true });
        if (width === 1440 && theme === "light") {
          // Date filter: valid pair re-queries with a Vietnam-day window, invalid pair warns.
          await page.getByLabel("Từ ngày").fill("2026-10-01");
          await page.getByLabel("Đến ngày").fill("2026-10-02");
          await page.waitForFunction(() =>
            document.body.innerText.includes("Dùng khoảng thời gian chung"),
          );
          const last = state.costRequests.at(-1);
          assert.equal(last.searchParams.get("from"), "2026-09-30T17:00:00.000Z");
          await page.getByLabel("Từ ngày").fill("2026-08-01");
          await page.getByRole("alert").filter({ hasText: "Khoảng ngày chưa hợp lệ" }).waitFor();
        }
        await page.close();
      }
    // Edge states.
    const empty = await open(browser, base, {
      width: 1440,
      theme: "light",
      scenario: "empty",
    });
    await empty.page.getByText("Không có phiên live nào trong khoảng thời gian này.").waitFor();
    assert.equal(await empty.page.getByText(/Avatar tính theo giá vượt gói/).count(), 0);
    await empty.page.screenshot({ path: path.join(output, "costs-empty.png"), fullPage: true });
    await empty.page.close();
    const unknown = await open(browser, base, {
      width: 1440,
      theme: "light",
      scenario: "unknown",
    });
    await unknown.page.getByText(/Chưa cấu hình bảng đơn giá/).waitFor();
    const unknownText = await unknown.page.locator("#admin-content").innerText();
    assert.ok(!/\b0,00 USD/.test(unknownText), "unknown must not render as 0 USD");
    assert.doesNotMatch(unknownText, /Avatar tính theo giá vượt gói|Cận trên theo giá vượt gói/);
    await unknown.page.screenshot({ path: path.join(output, "costs-unknown.png"), fullPage: true });
    await unknown.page.close();
    const failed = await open(browser, base, {
      width: 390,
      theme: "light",
      scenario: "measured",
      failCosts: true,
    });
    await failed.page.getByText("Chưa tải được chi phí theo phiên").waitFor();
    assert.equal(await overflow(failed.page), true);
    await failed.page.screenshot({ path: path.join(output, "costs-error.png"), fullPage: true });
    await failed.page.close();
    console.log(`PASS session costs visual check; screenshots in ${output}`);
  } finally {
    await browser.close();
    child.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
