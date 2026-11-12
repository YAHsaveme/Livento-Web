const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/012-facebook");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main>
<script type="module">

import React from 'react';
import {createRoot} from 'react-dom/client';
await import('/src/styles.scss'); await import('/src/studio-experience.scss'); await import('/src/components/studio/guided-studio.scss');
const {api}=await import('/src/api.ts');
const {GuidedPlatformIdentity}=await import('/src/components/studio/GuidedPlatformIdentity.tsx');
const {FacebookPreparationStatus}=await import('/src/components/studio/FacebookPreparationStatus.tsx');
const caseName=new URL(location.href).searchParams.get('case');
const connection={id:'dev-connection',tenant_id:'fixture-tenant',platform:'facebook',external_account_id:'dev-page',account_name:'Page dev (fixture)',status:'active',facebook_comment_access:{allowed:true,mode:'DEVELOPMENT_TEST'}};
api.listPlatformConnections=async(_tenant,platform)=>platform==='facebook'?[connection,{...connection,id:'expired',account_name:'Page hết hạn',token_expires_at:'2000-01-01T00:00:00Z'}, {...connection,id:'blocked',account_name:'Page thiếu quyền',facebook_comment_access:{allowed:false,mode:'DEVELOPMENT_TEST',blocked_reason:'required_permissions_missing',missing_permissions:['pages_manage_posts']}}]:[];
api.getFacebookLiveBinding=async()=>({state:'bound',external_session_id:'fixture-live-009'});
api.getStreamReadiness=async()=>({session_id:'fixture-session',status:caseName==='ready'||caseName==='unbound-ready'?'ready':'preparing',preparation_mode:'merchant_preparation_required',dependency_ready:caseName==='ready',runtime:{status:'active',merchant_binding_verified:caseName==='ready'},platform:{platform:'facebook',live_bound:caseName!=='unbound-ready',live_binding_state:'bound'},media_ready:false,viewer_ready:false,blockers:caseName==='unbound-ready'?['facebook_live_binding_required']:caseName==='ready'?['media_capability_unavailable']:['merchant_binding_required','session_not_ready','media_capability_unavailable'],evidence_source:'server_verified'});
if(caseName==='binding-failed'||caseName==='ancillary-failed') api.getFacebookLiveBinding=async()=>{throw {code:'FACEBOOK_LIVE_RECONCILIATION_REQUIRED',status:409}};
if(caseName==='connections-failed'||caseName==='ancillary-failed') api.listPlatformConnections=async()=>{throw new Error('Fixture: connections unavailable')};
if(caseName==='readiness-failed') api.getStreamReadiness=async()=>{throw new Error('Fixture: readiness unavailable')};
const props=caseName==='identity'?{tenantID:'fixture-tenant',disabled:false,onChange:(value)=>window.selectedIdentity=value,onOpenPlatforms:()=>{}}:{stream:{id:'fixture-session',tenant_id:'fixture-tenant',platform:'facebook',platform_connection_id:'dev-connection',platform_account_id:'dev-page',status:caseName==='ready'?'ready':'preparing'}};
const component = caseName.startsWith('journey') ? (await import('/tools/fixtures/guided-facebook.tsx')).GuidedFacebookFixture : caseName==='identity'?GuidedPlatformIdentity:FacebookPreparationStatus;
if(caseName.endsWith('-failed')||caseName==='unbound-ready') props.onContinue=()=>{};
if(caseName==='preparing'||caseName==='ready') props.onEnd=()=>{window.endCalls=(window.endCalls||0)+1};
createRoot(document.getElementById('fixture')).render(React.createElement(component,props));
</script></body></html>`;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = [];
  const preview = path.join(__dirname, ".012-preview.html");
  fs.writeFileSync(preview, html);
  try {
    for (const width of [1440, 390])
      for (const caseName of [
        "identity",
        "preparing",
        "ready",
        "journey",
        "journey-retry",
        "binding-failed",
        "connections-failed",
        "ancillary-failed",
        "readiness-failed",
        "unbound-ready",
      ]) {
        const page = await browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 1000 },
        });
        const errors = [];
        page.on("pageerror", (error) => {
          errors.push(error.message);
          console.error(error.message);
        });
        page.on("console", (message) => {
          if (message.type() === "error") console.error(message.text());
        });

        await page.goto(base + "/tools/.012-preview.html?case=" + caseName);
        if (caseName.startsWith("journey")) {
          await page
            .getByRole("button", { name: /^Phiên mới/ })
            .first()
            .click();
          await page
            .getByLabel("Page hoặc tài khoản", { exact: true })
            .selectOption("dev-connection");
          await page.getByRole("button", { name: "Tạo phiên và tiếp tục", exact: true }).click();
          await page.getByRole("button", { name: "Bắt đầu chuẩn bị", exact: true }).click();
          if (caseName === "journey-retry") {
            await page
              .getByRole("alert")
              .filter({ hasText: "Fixture: start response lost" })
              .waitFor();
            await page.getByRole("button", { name: "Bắt đầu chuẩn bị", exact: true }).click();
          }
          await page.getByText("Người dẫn AI", { exact: true }).last().waitFor();
          await page.waitForFunction(
            () => document.querySelector(".studio-project-title input")?.disabled,
          );
          // The frame picker (Khung phát) is hidden in step 2, so no radio may appear there.
          assert.equal(await page.getByRole("radiogroup", { name: "Tỷ lệ màn hình" }).count(), 0);
          // One clear next action: the old "Chuẩn bị để rà soát" button must not exist any more.
          assert.equal(
            await page.getByRole("button", { name: "Chuẩn bị để rà soát", exact: true }).count(),
            0,
          );
          const aiPath = caseName === "journey";
          await page
            .getByRole("button", {
              name: aiPath ? "AI soạn kịch bản" : "Tôi tự viết kịch bản",
              exact: true,
            })
            .first()
            .click();
          await page
            .getByRole("region", { name: "Soạn kịch bản cho Người dẫn AI" })
            .getByRole("button", { name: "Kiểm tra", exact: true })
            .click();
          await page.getByRole("button", { name: "Duyệt", exact: true }).click();
          assert.equal(
            await page.getByRole("button", { name: "Tiếp tục chọn kênh", exact: true }).count(),
            0,
          );
          await page.getByRole("button", { name: "Dùng cho phiên phát", exact: true }).click();
          const rail = page.getByRole("navigation", { name: "Các bước chuẩn bị livestream" });
          await rail.getByText("Bước 2 / 5", { exact: true }).waitFor();
          await page.getByRole("button", { name: "Tiếp tục chọn kênh", exact: true }).click();
          await page
            .getByRole("heading", { name: "Phiên đã sẵn sàng — chưa phát tới người xem" })
            .waitFor();
          await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
          await page.getByRole("button", { name: "Hoàn tất kiểm tra", exact: true }).click();
          await page
            .getByRole("heading", { name: "Phiên đã sẵn sàng — chưa phát tới người xem" })
            .waitFor();
          assert.equal(
            await page
              .locator(".studio-current-step")
              .getByRole("button", { name: /Lên sóng|Phát trực tiếp/ })
              .count(),
            0,
          );
          // Reopening the same fresh journey must re-enable recovery; manual navigation before
          // reopening must not strand it on the script step. This fixture's selected snapshot
          // stays "preparing" until refreshed, so recovery truthfully restores preflight (step 4).
          await rail.getByRole("button", { name: "Nội dung, đã hoàn thành", exact: true }).click();
          await rail.getByText("Bước 2 / 5", { exact: true }).waitFor();
          await page.getByRole("button", { name: "Danh sách phiên", exact: true }).click();
          await page.locator(".studio-project-card-main").first().click();
          await rail.getByText("Bước 4 / 5", { exact: true }).waitFor();
          await page.getByRole("button", { name: "Hoàn tất kiểm tra", exact: true }).click();
          await rail.getByText("Bước 5 / 5", { exact: true }).waitFor();
          assert.deepEqual(await page.evaluate(() => window.journeyCalls), [
            "create",
            "save",
            "binding",
            "start",
            "prepare-content",
            ...(aiPath ? ["generate"] : []),
            "review",
            "approve",
            "bind-content",
          ]);
        } else if (caseName === "identity") {
          const select = page.getByLabel("Page hoặc tài khoản", { exact: true });
          await select.selectOption("dev-connection");
          assert.deepEqual(await page.evaluate(() => window.selectedIdentity), {
            platform: "facebook",
            platform_connection_id: "dev-connection",
            platform_account_id: "dev-page",
          });
          assert.equal(
            await select.locator('option[value="expired"]').evaluate((option) => option.disabled),
            true,
          );
          assert.equal(
            await select.locator('option[value="blocked"]').evaluate((option) => option.disabled),
            true,
          );
        } else if (caseName === "unbound-ready") {
          await page
            .getByRole("status")
            .filter({ hasText: "Cần liên kết Facebook Live hợp lệ" })
            .waitFor();
          assert.equal(
            await page.getByRole("button", { name: "Tiếp tục", exact: true }).isDisabled(),
            true,
          );
        } else if (caseName.endsWith("-failed")) {
          const next = page.getByRole("button", { name: "Tiếp tục", exact: true });
          if (caseName === "readiness-failed") {
            await page
              .getByRole("alert")
              .filter({ hasText: "Fixture: readiness unavailable" })
              .waitFor();
            assert.equal(await next.isDisabled(), true);
            assert.equal(await page.getByRole("status").count(), 0);
            assert.equal(await page.getByText("Live đã liên kết:", { exact: false }).count(), 0);
          } else {
            await page
              .getByRole("status")
              .filter({ hasText: "Máy chủ chưa xác nhận phiên sẵn sàng" })
              .waitFor();
            assert.equal(await next.isDisabled(), false);
            if (caseName === "binding-failed" || caseName === "ancillary-failed") {
              await page
                .getByRole("alert")
                .filter({ hasText: "Kết quả tạo Live cần được đối soát" })
                .waitFor();
              assert.equal(await page.getByText("Live đã liên kết:", { exact: false }).count(), 0);
            }
            if (caseName === "connections-failed" || caseName === "ancillary-failed") {
              await page
                .getByText("Chưa xác định được chế độ truy cập Meta.", { exact: true })
                .waitFor();
              assert.equal(await page.getByText("Chế độ phát triển", { exact: false }).count(), 0);
            }
          }
        } else {
          await page.getByText("Live đã liên kết:", { exact: false }).waitFor();
          assert.equal(
            await page.getByRole("button", { name: "Lên sóng", exact: true }).count(),
            0,
          );
          if (caseName === "ready")
            await page
              .getByRole("heading", { name: "Phiên đã sẵn sàng — chưa phát tới người xem" })
              .waitFor();
          if (caseName === "ready" || caseName === "preparing") {
            // Ending a session that is still being prepared needs a deliberate second click.
            const end = page.getByRole("button", { name: "Kết thúc phiên", exact: true });
            await end.click();
            assert.equal(await page.evaluate(() => window.endCalls || 0), 0);
            await page
              .getByRole("button", { name: "Xác nhận kết thúc phiên", exact: true })
              .click();
            assert.equal(await page.evaluate(() => window.endCalls || 0), 1);
          }
        }
        if (!["connections-failed", "ancillary-failed", "readiness-failed"].includes(caseName))
          await page.getByText("Đang dùng thử với Facebook", { exact: false }).waitFor();
        await page.screenshot({
          path: path.join(output, caseName + "-" + width + ".png"),
          fullPage: true,
        });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        );
        assert.equal(overflow, false, caseName + " overflow");
        assert.deepEqual(errors, []);
        results.push({ case: caseName, width, overflow, errors, fixture: true });
        await page.close();
      }
    fs.writeFileSync(path.join(output, "results.json"), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results));
  } finally {
    await browser.close();
    fs.unlinkSync(preview);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
