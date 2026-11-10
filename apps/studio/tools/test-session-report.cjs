const assert = require("node:assert/strict");
const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const origin = "http://127.0.0.1:46197";
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    "46197",
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (data) => (log += data));
server.stderr.on("data", (data) => (log += data));
const item = (id, title, measured = true) => ({
  id,
  title,
  status: "ended",
  page_name: "Page thử",
  started_at: "2026-10-21T00:00:00Z",
  ended_at: measured ? "2026-10-21T00:02:00Z" : null,
  scheduled_start_at: "2026-10-21T00:00:00Z",
  duration_ms: measured ? 120000 : null,
  went_live: true,
  end_reason: "normal_end",
  end_reason_label: "Kết thúc bình thường",
  credit_used_ms: measured ? 120000 : null,
});
(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true });
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      let denyTimelineB = false;
      let historyURL = "",
        slowA = false,
        releaseOld;
      const stale = new Promise((resolve) => (releaseOld = resolve));
      await page.route("**/api/v1/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.endsWith("/history")) {
          historyURL = url.href;
          const tenantB = url.pathname.includes("workspace-b");
          if (!tenantB && slowA) await stale;
          const rows = tenantB
            ? [item("b-1", "Phiên workspace B")]
            : url.searchParams.has("cursor")
              ? [item("a-3", "Phiên trang sau")]
              : [item("a-1", "Phiên workspace A"), item("a-2", "Thiếu dữ liệu", false)];
          const data = {
            items: rows,
            next_cursor: !tenantB && !url.searchParams.has("cursor") ? "page-two" : undefined,
            from: url.searchParams.get("from"),
            to: url.searchParams.get("to"),
            summary: {
              sessions: tenantB ? 1 : 3,
              finished_sessions: 3,
              normal_end_sessions: 1,
              normal_end_rate: 0.5,
              live_duration_ms: 240000,
              duration_unknown_sessions: 1,
              credit_used_ms: 240000,
              credit_unknown_sessions: 1,
              not_measured: ["viewers"],
            },
          };
          try {
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ success: true, data }),
            });
          } catch {}
        } else if (
          url.pathname.endsWith("/events") &&
          url.pathname.includes("workspace-b") &&
          denyTimelineB
        ) {
          await route.fulfill({
            status: 403,
            contentType: "application/json",
            body: '{"success":false,"error":{"code":"FORBIDDEN","message":"denied"}}',
          });
        } else if (url.pathname.endsWith("/events"))
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              data: [
                {
                  id: "evt",
                  to_status: "ended",
                  occurred_at: "2026-10-21T00:02:00Z",
                  reason: "raw-provider-secret",
                  actor_id: "other-user",
                },
              ],
            }),
          });
        else
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: '{"success":true,"data":[]}',
          });
      });
      await page.goto(origin + "/tools/fixtures/session-report.html", { waitUntil: "networkidle" });
      await page
        .getByRole("button", { name: "Xem báo cáo Phiên workspace A", exact: true })
        .waitFor();
      assert.ok(
        (await page.locator(".session-history-list").innerText()).includes("Chưa có dữ liệu"),
      );
      await page
        .getByRole("button", { name: "Xem báo cáo Phiên workspace A", exact: true })
        .click();
      await page.getByRole("button", { name: "Tải báo cáo JSON" }).waitFor({ state: "visible" });
      await page.waitForFunction(
        () =>
          ![...document.querySelectorAll("button")].find(
            (button) => button.textContent === "Tải báo cáo JSON",
          ).disabled,
      );
      assert.ok(!(await page.locator("body").innerText()).includes("raw-provider-secret"));
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Tải báo cáo JSON" }).click();
      const download = await downloadPromise,
        stream = await download.createReadStream();
      let output = "";
      for await (const chunk of stream) output += chunk;
      const report = JSON.parse(output);
      assert.equal(report.workspace_id, "workspace-a");
      assert.equal(report.session.id, "a-1");
      assert.ok(!output.includes("raw-provider-secret") && !output.includes("other-user"));
      await page.getByRole("button", { name: "Trang sau", exact: true }).click();
      await page.getByRole("button", { name: "Xem báo cáo Phiên trang sau" }).waitFor();
      assert.equal(new URL(historyURL).searchParams.get("cursor"), "page-two");
      await page.getByLabel("Từ ngày", { exact: true }).fill("2026-10-01");
      await page.getByLabel("Đến ngày", { exact: true }).fill("2026-10-22");
      await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
      await page.getByRole("button", { name: "Xem báo cáo Phiên workspace A" }).waitFor();
      assert.equal(new URL(historyURL).searchParams.get("to"), "2026-10-22T17:00:00.000Z");
      assert.equal(new URL(historyURL).searchParams.has("cursor"), false);
      slowA = true;
      await page.getByRole("button", { name: "Làm mới lịch sử" }).click();
      await page.getByRole("button", { name: "Chuyển workspace B" }).click();
      await page.getByRole("button", { name: "Xem báo cáo Phiên workspace B" }).waitFor();
      releaseOld();
      await page.waitForTimeout(100);
      assert.ok(
        !(await page.locator(".session-history").innerText()).includes("Phiên workspace A"),
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      mkdirSync(path.join(cwd, "test-results/session-report"), { recursive: true });
      await page.screenshot({
        path: path.join(cwd, `test-results/session-report/${width}.png`),
        fullPage: true,
      });
      denyTimelineB = true;
      await page.getByRole("button", { name: "Xem báo cáo Phiên workspace B" }).click();
      await page
        .getByText(
          "Bạn không còn quyền xem báo cáo trong không gian làm việc này. Chọn không gian làm việc khác hoặc đăng nhập lại.",
          { exact: true },
        )
        .waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Xem báo cáo Phiên workspace B" }).count(),
        0,
      );
      assert.equal(await page.getByRole("button", { name: "Tải báo cáo JSON" }).count(), 0);
      await page.close();
      console.log(
        `PASS report ${width}px: missing-data/paging/Vietnam-dates/private-download/workspace-race`,
      );
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
