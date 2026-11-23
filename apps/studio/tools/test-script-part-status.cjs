const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_SCRIPT_STATUS_PORT || "46227";
const origin = `http://127.0.0.1:${port}`;
const server = spawn(
  process.execPath,
  [
    path.join(cwd, "node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    port,
    "--strictPort",
  ],
  { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
);
let log = "",
  browser;
server.stdout.on("data", (x) => (log += x));
server.stderr.on("data", (x) => (log += x));
const ask16 = (page) => page.getByRole("group", { name: "Chọn ý cho phần này" });
const url = (query = "") => `${origin}/tools/fixtures/script-part-status.html${query}`;
const FALLBACK_TEXT = "Áo khoác denim giá 180.000 đ. Bảo hành 7 ngày.";

(async () => {
  try {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true });
    const output = path.join(cwd, "test-results/script-part-status");
    fs.mkdirSync(output, { recursive: true });
    for (const width of [390, 1280])
      for (const theme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width, height: 1000 },
          colorScheme: theme,
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.addInitScript(
          (theme) =>
            document.addEventListener("DOMContentLoaded", () =>
              document.documentElement.setAttribute("data-theme", theme),
            ),
          theme,
        );
        const cards = page.locator(".merchant-script-part");
        // Cards render by review group; their headings retain the source part index.
        const part = (index) => cards.filter({ has: page.locator("#script-part-denim-" + index) });
        const expandClearParts = async () => {
          for (const details of await page
            .locator(".merchant-script-item > details.merchant-script-group")
            .all())
            if ((await details.getAttribute("open")) === null)
              await details.locator(":scope > summary").click();
        };
        const summary = page.getByRole("group", { name: "Phần cần xem" });
        const noOverflow = async (label) =>
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
            `no horizontal scroll: ${label}`,
          );
        const open = async (query) => {
          await page.goto(url(query));
          // Earlier edits live in sessionStorage: every scenario starts clean.
          await page.evaluate(() => sessionStorage.clear());
          await page.reload();
          await cards.first().waitFor();
          await expandClearParts();
        };

        // 1. Flagged cards render first; each source part keeps its own state.
        await open("");
        assert.equal(await cards.count(), 4);
        assert.match(await summary.innerText(), /2 phần cần xem/);
        assert.deepEqual(await cards.evaluateAll((n) => n.map((c) => c.dataset.status)), [
          "attention",
          "attention",
          "llm",
          "manual",
        ]);
        assert.match(await part(0).innerText(), /AI đã viết/);
        assert.match(await part(1).innerText(), /Cần xem/);
        assert.match(
          await part(1).innerText(),
          /AI chưa viết được lời thoại phù hợp\. Phần này lấy nguyên từ thông tin sản phẩm\./,
        );
        assert.match(await part(2).innerText(), /Đã sửa tay/);
        assert.doesNotMatch(await part(0).innerText(), /Cần xem/);
        // The friendly reason hides behind "Vì sao?" and never shows a technical code.
        const why = part(1).getByText("Vì sao?");
        await why.click();
        assert.match(await part(1).innerText(), /Chưa giữ đủ thông tin/);
        assert.doesNotMatch(
          await page.locator("body").innerText(),
          /coverage_missing|fallback_reason/,
        );
        // Targets and type size.
        for (const button of await page.getByRole("button", { name: "Tạo lại phần này" }).all())
          assert.ok((await button.boundingBox()).height >= 44, "regenerate target is 44px tall");
        for (const link of await summary.getByRole("button").all())
          assert.ok((await link.boundingBox()).height >= 44, "summary link is 44px tall");
        assert.equal(
          await cards
            .nth(1)
            .locator(".merchant-script-badge")
            .evaluate((n) => parseFloat(getComputedStyle(n).fontSize) >= 14),
          true,
        );
        await noOverflow("states");
        await page.setViewportSize({ width, height: 2600 });
        await page.screenshot({
          path: path.join(output, `states-${theme}-${width}.png`),
          fullPage: true,
        });
        await page.setViewportSize({ width, height: 1000 });

        // 2. The summary jumps to the right card and focuses its heading.
        await summary.getByRole("button", { name: "Xem phần 4" }).click();
        assert.equal(await page.evaluate(() => document.activeElement?.id), "script-part-denim-3");
        assert.match(await page.locator(":focus").innerText(), /Phần 4/);
        await summary.getByRole("button", { name: "Xem phần 2" }).focus();
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => document.activeElement?.id), "script-part-denim-1");

        // 3. Editing hides the warning at once; undo brings it back; spacing is not an edit.
        const box = part(1).locator("textarea");
        await box.focus();
        await box.fill(FALLBACK_TEXT + "  ");
        assert.match(await part(1).innerText(), /Cần xem/, "trailing spaces are not an edit");
        await box.fill("Mình sửa lại cho đúng ý.");
        assert.match(await part(1).innerText(), /Đã sửa · Chưa lưu/);
        assert.doesNotMatch(
          await part(1).innerText(),
          /Cần xem|Phần này lấy nguyên từ thông tin sản phẩm/,
        );
        assert.match(await summary.innerText(), /1 phần cần xem/);
        await box.fill(FALLBACK_TEXT);
        assert.match(await part(1).innerText(), /Cần xem/, "undo restores the warning");
        assert.match(await summary.innerText(), /2 phần cần xem/);
        await box.fill("Mình sửa lại cho đúng ý.");
        await page.reload();
        await cards.first().waitFor();
        await expandClearParts();
        assert.equal(await part(1).locator("textarea").inputValue(), "Mình sửa lại cho đúng ý.");
        assert.match(await part(1).innerText(), /Đã sửa · Chưa lưu/, "draft survives reload");

        // 4. Successful rewrite: only the target loads, a double click makes one call.
        await open("?result=success");
        const regen = part(1).getByRole("button", { name: "Tạo lại phần này" });
        // Two clicks in the same tick, as a fast double click would.
        await regen.evaluate((button) => {
          button.click();
          button.click();
        });
        await part(1).getByRole("button", { name: "Đang tạo lại…" }).waitFor();
        assert.equal(
          await part(3).getByRole("button", { name: "Tạo lại phần này" }).count(),
          1,
          "other cards keep their label",
        );
        await page
          .getByRole("status")
          .filter({ hasText: "Đã viết lại phần 2." })
          .waitFor({ state: "attached" });
        assert.equal(await page.getByLabel("Số lần gọi AI").textContent(), "1");
        assert.match(await part(1).innerText(), /AI đã viết/);
        assert.doesNotMatch(await part(1).innerText(), /Cần xem/);
        assert.match(await summary.innerText(), /1 phần cần xem/);
        assert.match(await part(1).locator("textarea").inputValue(), /cả nhà yên tâm/);
        assert.equal(
          await page.locator("[role=status][aria-live=polite]", { hasText: "Đã viết lại" }).count(),
          1,
          "one aggregate live region",
        );
        await noOverflow("success");
        await page.screenshot({
          path: path.join(output, `rewritten-${theme}-${width}.png`),
          fullPage: true,
        });

        // 5. Failure keeps the text and the warning.
        await open("?result=fail");
        await part(1).getByRole("button", { name: "Tạo lại phần này" }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "Chưa viết lại được. Nội dung hiện tại được giữ." })
          .waitFor({ state: "attached" });
        assert.match(await part(1).innerText(), /Cần xem/);
        assert.equal(await part(1).locator("textarea").inputValue(), FALLBACK_TEXT);
        assert.match(await summary.innerText(), /2 phần cần xem/);

        // 6. A 200 answer that is still the fallback is not a success.
        await open("?result=still-fallback");
        await part(1).getByRole("button", { name: "Tạo lại phần này" }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "Chưa viết lại được" })
          .waitFor({ state: "attached" });
        assert.match(await part(1).innerText(), /Cần xem/);
        assert.match(await summary.innerText(), /2 phần cần xem/);

        // 7. Older server: no AI label, no fallback label, no new summary.
        await open("?legacy=1");
        const text = await page.locator(".merchant-script").innerText();
        assert.doesNotMatch(text, /AI đã viết|Cần xem|Đã sửa tay/);
        assert.equal(await summary.count(), 0);
        assert.equal(
          await cards.first().getByRole("button", { name: "Tạo lại phần này" }).count(),
          1,
        );
        await noOverflow("legacy");

        // 8. Two products: the summary names the product.
        await open("?multi=1");
        const names = await summary.getByRole("button").allInnerTexts();
        assert.deepEqual(names, ["Áo denim · phần 2", "Áo denim · phần 4", "Quần kaki · phần 1"]);
        await summary.getByRole("button", { name: "Xem quần kaki · phần 1" }).click();
        assert.equal(await page.evaluate(() => document.activeElement?.id), "script-part-quan-0");
        await noOverflow("multi");
        await page.setViewportSize({ width, height: 2600 });
        await page.screenshot({
          path: path.join(output, `multi-${theme}-${width}.png`),
          fullPage: true,
        });

        // 9. Removing every part clears the count: no warning comes back from the old server count.
        await open("");
        for (let i = 0; i < 4; i++)
          await cards.first().getByRole("button", { name: "Xóa phần", exact: true }).click();
        assert.equal(await summary.count(), 0, "no stale attention after deleting all parts");

        // 10. Moving a part first, then rewriting it: the rewrite lands on that same part.
        await open("?result=success");
        await part(1).getByRole("button", { name: "Đưa phần này lên trên" }).click();
        assert.match(await part(0).locator("textarea").inputValue(), /Áo khoác denim giá/);
        await part(0).getByRole("button", { name: "Tạo lại phần này" }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "Đã viết lại phần 1." })
          .waitFor({ state: "attached" });
        assert.match(await part(0).locator("textarea").inputValue(), /cả nhà yên tâm/);
        assert.match(await part(0).innerText(), /AI đã viết/);
        assert.equal(
          await part(1).locator("textarea").inputValue(),
          "Chào cả nhà, hôm nay mình giới thiệu áo khoác denim.",
        );

        // 11. Older server: a rewrite is never reported as confirmed.
        await open("?legacy=1&result=success");
        await part(1).getByRole("button", { name: "Tạo lại phần này" }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "chưa xác nhận kết quả" })
          .waitFor({ state: "attached" });
        assert.doesNotMatch(
          await page.locator(".merchant-script").innerText(),
          /Đã viết lại phần|AI đã viết/,
        );

        // 12. Approved: the source stays, the "needs a look" nag and the summary go.
        await open("?approved=1");
        assert.equal(await summary.count(), 0);
        const approvedText = await page.locator(".merchant-script").innerText();
        assert.match(approvedText, /Lấy nguyên từ thông tin sản phẩm/);
        assert.doesNotMatch(approvedText, /Cần xem|Phần này lấy nguyên từ thông tin sản phẩm/);
        await page.setViewportSize({ width, height: 2600 });
        await page.screenshot({
          path: path.join(output, `approved-${theme}-${width}.png`),
          fullPage: true,
        });
        await page.setViewportSize({ width, height: 1000 });

        // 13. An older part with no saved purpose: ask recap or intro, then rewrite with that choice.
        await open("?result=needs-intent");
        await part(1).getByRole("button", { name: "Tạo lại phần này" }).click();
        const ask = page.getByRole("group", { name: "Chọn ý cho phần này" });
        await ask.waitFor();
        assert.match(
          await ask.innerText(),
          /Phần này dùng để[\s\S]*Giới thiệu sản phẩm lần đầu[\s\S]*Nhắc lại cho người mới[\s\S]*Tự sửa/,
        );
        for (const button of await ask.getByRole("button").all())
          assert.ok((await button.boundingBox()).height >= 44, "intent button is 44px tall");
        assert.match(await part(1).innerText(), /Cần xem/, "nothing changed yet");
        await noOverflow("intent");
        await page.screenshot({
          path: path.join(output, `intent-${theme}-${width}.png`),
          fullPage: true,
        });
        await ask.getByRole("button", { name: "Tự sửa" }).click();
        assert.equal(await ask.count(), 0);
        assert.equal(await page.evaluate(() => document.activeElement?.tagName), "TEXTAREA");
        await part(1).getByRole("button", { name: "Tạo lại phần này" }).click();
        await ask.waitFor();
        await ask.getByRole("button", { name: "Nhắc lại cho người mới vào xem" }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "Đã viết lại phần 2." })
          .waitFor({ state: "attached" });
        assert.equal(await page.getByLabel("Ý đã chọn").textContent(), "recap");
        assert.equal(await ask.count(), 0);
        assert.match(await part(1).innerText(), /AI đã viết/);

        // 14. A part the owner added gets its server id after saving: it can be rewritten, and the
        // next save sends that id instead of a new part.
        await open("?save=assign");
        await page.getByRole("button", { name: "Thêm phần", exact: true }).click();
        await part(4).locator("textarea").fill("Phần tôi thêm");
        assert.equal(
          await part(4).getByRole("button", { name: "Tạo lại phần này" }).count(),
          0,
          "no rewrite before it has a server identity",
        );
        await page.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
        await part(4).getByText("tạo lại chưa hỗ trợ").waitFor();
        assert.match(await part(4).innerText(), /Đã sửa tay/);
        assert.doesNotMatch(await part(4).innerText(), /Phần tự thêm/);
        assert.equal(
          await part(4).getByRole("button", { name: "Tạo lại phần này" }).count(),
          0,
          "a part the owner wrote cannot be rewritten",
        );
        await part(0).locator("textarea").fill("Chào cả nhà, mình sửa mở đầu.");
        await page.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
        await page.waitForFunction(
          () =>
            JSON.parse(document.querySelector("[aria-label='Các lần lưu']").textContent).length ===
            2,
        );
        const saves = JSON.parse(await page.getByLabel("Các lần lưu").textContent());
        const second = JSON.parse(saves[1]);
        assert.equal(second.length, 5);
        assert.match(
          second[4].part_id,
          /^part:/,
          "the added part is sent with its id the second time",
        );
        assert.equal(JSON.parse(saves[0])[4].part_id, undefined, "first time it had no id");
        assert.equal(second.filter((part) => part.part_id).length, 5, "no part is re-created");

        // 15. Parts the owner wrote (no brief) show a short note instead of a rewrite button.
        await open("");
        assert.equal(await part(2).getByRole("button", { name: "Tạo lại phần này" }).count(), 0);
        assert.match(
          await part(2).innerText(),
          /Phần bạn tự viết — tạo lại chưa hỗ trợ\. Bạn có thể sửa trực tiếp\./,
        );
        assert.equal(
          await page.getByRole("button", { name: "Tạo lại phần này" }).count(),
          3,
          "AI parts with a brief keep the button",
        );

        // 15b. An AI part with no brief gets the neutral wording, not the "you wrote it" one.
        await open("?nobrief=1");
        assert.match(
          await part(0).innerText(),
          /Phần này chưa hỗ trợ tạo lại\. Bạn có thể sửa trực tiếp\./,
        );
        assert.doesNotMatch(await part(0).innerText(), /Phần bạn tự viết/);
        assert.equal(await part(0).getByRole("button", { name: "Tạo lại phần này" }).count(), 0);

        // 16. Asked once; if it still cannot be rewritten after the choice, say so, never ask again.
        await open("?result=needs-intent-always");
        await part(1).getByRole("button", { name: "Tạo lại phần này" }).click();
        await ask16(page).waitFor();
        await ask16(page).getByRole("button", { name: "Giới thiệu" }).click();
        await page
          .getByRole("status")
          .filter({ hasText: "Chưa tạo lại được phần này. Bạn có thể sửa trực tiếp." })
          .waitFor({ state: "attached" });
        assert.equal(await ask16(page).count(), 0, "no second question");
        assert.match(await part(1).innerText(), /Cần xem/);

        assert.deepEqual(errors, []);
        console.log(`PASS script part status ${theme} ${width}`);
        await page.close();
      }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  console.error(log);
  process.exitCode = 1;
});
