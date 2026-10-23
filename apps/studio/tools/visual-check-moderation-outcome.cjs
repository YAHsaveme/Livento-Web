// P0-FB-015: approved manual moderation never reads as delivered or answered.
// Renders ModerationPanel fixtures against a running Vite dev server
// (LIVENTO_VISUAL_BASE_URL, default http://127.0.0.1:4174). Screenshots go to
// the git-ignored output/ directory.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = process.env.LIVENTO_VISUAL_BASE_URL || "http://127.0.0.1:4174";
const output = path.resolve(__dirname, "../../../output/playwright/015-moderation");
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><main id="fixture" style="padding:24px;max-width:100%;box-sizing:border-box"></main>
<script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
await import('/src/styles.scss'); await import('/src/studio-experience.scss');
const {ModerationPanel}=await import('/src/components/ModerationPanel.tsx');
const item=(id,status,text)=>({id,tenant_id:'t',platform:'facebook',source_type:'chat_message',subject_type:'comment',author_username:'Người xem '+id,content_text:text,severity:'low',priority:1,status});
const items=[item('a','approved','Áo này còn size M không?'),item('b','approved','Giao hàng bao lâu vậy?'),item('c','pending','Có giảm giá không?')];
const events={b:[{id:'e',item_id:'b',event_type:'approved_not_delivered',metadata:{reason:'hard_expired',delivered:false}}]};
createRoot(document.getElementById('fixture')).render(React.createElement(ModerationPanel,{items,approvalEvents:events,text:'',result:null,autoModeration:true,busyAction:null,onText(){},onAutoModeration(){},onEvaluate(){},onApprove(){}}));
</script></body></html>`;
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const preview = path.join(__dirname, ".015-preview.html");
  fs.writeFileSync(preview, html);
  const results = [];
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(base + "/tools/.015-preview.html");
      const statuses = page.getByRole("status");
      await statuses.first().waitFor();
      assert.equal(await statuses.count(), 2, "one status note per approved chat item");
      await page.getByText("Đã duyệt · chưa xác nhận đã chuyển", { exact: true }).waitFor();
      await page.getByText("Đã duyệt · không chuyển cho người dẫn AI", { exact: true }).waitFor();
      await page
        .getByText("bình luận đã quá hạn tính từ thời điểm gốc", { exact: false })
        .waitFor();
      assert.equal(await page.getByText("Đã duyệt", { exact: true }).count(), 0);
      assert.equal((await page.getByText("đã trả lời", { exact: false }).count()) >= 1, true);
      await page.screenshot({
        path: path.join(output, "moderation-" + width + ".png"),
        fullPage: true,
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      assert.equal(overflow, false, "overflow at " + width);
      assert.deepEqual(errors, []);
      results.push({ width, overflow, errors, fixture: true });
      await page.close();
    }
    console.log(JSON.stringify(results));
  } finally {
    await browser.close();
    fs.unlinkSync(preview);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
