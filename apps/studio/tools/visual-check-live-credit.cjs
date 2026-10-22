// P0-FB-018 S7: read-only Live Credit block and the entitlement_exhausted stop reason.
// Renders UsagePanel and CommandCenter fixtures against a running Vite dev server
// (LIVENTO_VISUAL_BASE_URL, default http://127.0.0.1:4174) at 1440 and 390 px.
// Screenshots go to the git-ignored output/ directory.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/018-live-credit");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main>
<script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
await import('/src/styles.scss'); await import('/src/studio-experience.scss');
const {UsagePanel}=await import('/src/components/UsagePanel.tsx');
const {CommandCenter}=await import('/src/components/CommandCenter.tsx');
const {budgetSummary,metrics,aiHosts,aiConfigs,streams}=await import('/src/mockData.ts');
const caseName=new URL(location.href).searchParams.get('case');
const summary={balance_ms:5400500,granted_ms:100*3600000,used_ms:1800000,outstanding_lease_ms:60000,
 sessions:[{business_session_id:'0123456789abcdef',generation:'g1',billed_ms:1800000,settled_through:'2026-10-03T01:00:00Z',stop_reason:'entitlement_exhausted',finalized:true},
 {business_session_id:'fedcba9876543210',generation:'g1',billed_ms:0,settled_through:null,stop_reason:null,finalized:false}],
 last_adjustment:{reason_code:'support_adjustment_with_a_long_code_value',direction:'credit',amount_ms:600000,created_at:'2026-10-02T10:00:00Z'}};
const noop=()=>{};
const usage=(liveCredit)=>React.createElement(UsagePanel,{summary:budgetSummary,liveCredit,busyAction:null,onReload:noop,onSave:noop});
const command=(entitlementExhausted)=>React.createElement(CommandCenter,{metrics,selectedStream:streams[0],activeHost:aiHosts[0],activeConfig:aiConfigs[0],readiness:50,viewerCount:0,activity:[],connection:'connected',busyAction:null,scriptText:'',onScriptChange:noop,onCreateStream:noop,onMediaJob:noop,onRoutePlatform:noop,onEvaluate:noop,entitlementExhausted});
const el={ready:usage({kind:'ready',summary}),off:usage({kind:'off'}),unavailable:usage({kind:'unavailable'}),forbidden:usage({kind:'forbidden'}),overdrawn:usage({kind:'ready',summary:{...summary,balance_ms:-300000}}),loading:usage({kind:'loading'}),stop:command(true),nostop:command(false)}[caseName];
createRoot(document.getElementById('fixture')).render(el);
</script></body></html>`;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const preview = path.join(__dirname, ".018-preview.html");
  fs.writeFileSync(preview, html);
  const results = [];
  try {
    for (const width of [1440, 390]) {
      for (const name of [
        "ready",
        "off",
        "unavailable",
        "forbidden",
        "overdrawn",
        "loading",
        "stop",
        "nostop",
      ]) {
        const page = await browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 900 },
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        // This summary fixture has no packs for sale; purchase journeys have their own fixture.
        await page.route("**/customer/topups", (route) =>
          route.fulfill({ json: { success: true, data: [] } }),
        );
        await page.goto(base + "/tools/.018-preview.html?case=" + name);
        await page.locator("#fixture > *").first().waitFor();
        const body = await page.locator("#fixture").innerText();
        if (name === "ready") {
          assert.match(body, /Thời gian Live Credit/);
          assert.match(body, /1:30:00\.500/, "exact remaining with ms remainder");
          assert.match(body, /100:00:00/, "hours are not capped");
          assert.match(body, /0:30:00/);
          assert.match(body, /Điều chỉnh gần nhất/);
          assert.match(body, /Đã dừng: hết thời gian Live Credit/);
          assert.equal(await page.getByText("Ngân sách tháng").count(), 1, "USD budget stays");
          const block = body
            .slice(body.indexOf("Thời gian Live Credit"), body.indexOf("Chính sách bảo vệ"))
            .replace(/Live Credit/g, "");
          assert.doesNotMatch(block, /credit|\$|USD|₫|đồng/i, "no credit number, price or money");
          assert.equal(
            await page
              .locator("#fixture button")
              .filter({ hasText: /nạp|top|cấp thêm|mua/i })
              .count(),
            0,
            "no top-up or grant control",
          );
        }
        if (name === "off") {
          await page.getByRole("status").filter({ hasText: "chưa bật" }).waitFor();
          assert.equal(await page.getByRole("alert").count(), 0);
        }
        if (name === "unavailable")
          await page.getByRole("status").filter({ hasText: "Chưa đọc được" }).waitFor();
        if (name === "forbidden") {
          await page.getByRole("status").filter({ hasText: "không có quyền" }).waitFor();
          assert.doesNotMatch(body, /chưa bật/);
        }
        if (name === "overdrawn") {
          assert.match(body, /-0:05:00/);
          assert.match(body, /đang âm/);
        }
        if (name === "loading") assert.doesNotMatch(body, /Thời gian Live Credit/);
        if (name === "stop")
          await page.getByRole("status").filter({ hasText: "hết thời gian Live Credit" }).waitFor();
        if (name === "nostop") assert.doesNotMatch(body, /hết thời gian Live Credit/);
        await page.screenshot({
          path: path.join(output, "live-credit-" + name + "-" + width + ".png"),
          fullPage: true,
        });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        );
        assert.equal(overflow, false, "overflow at " + width + " in " + name);
        assert.deepEqual(errors, []);
        results.push({ width, name, overflow, errors });
        await page.close();
      }
    }
    console.log(JSON.stringify(results));
  } finally {
    await browser.close();
    if (!process.env.KEEP) fs.unlinkSync(preview);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
