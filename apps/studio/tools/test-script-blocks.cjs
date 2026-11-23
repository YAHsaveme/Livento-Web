const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_SCRIPT_TEST_PORT || "46226";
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
        await page.goto(`${origin}/tools/fixtures/script-blocks.html`);
        const blocks = page.locator(".merchant-script-part");
        const ai = blocks.first();
        await ai.locator("textarea").waitFor();
        assert.equal(await blocks.count(), 1, "two paragraphs from one AI segment share one block");
        assert.match(await ai.locator("textarea").inputValue(), /Thanh toán khi nhận hàng\./);
        assert.equal(
          await ai.getByRole("button", { name: "Tạo lại phần này", exact: true }).count(),
          1,
        );
        const output = path.join(cwd, "test-results/script-blocks");
        fs.mkdirSync(output, { recursive: true });
        assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
        assert.equal(
          await ai.locator("textarea").evaluate((element) => getComputedStyle(element).fontSize),
          "16px",
        );
        // A taller capture keeps the existing sticky review footer below the entire block.
        await page.setViewportSize({ width, height: 2200 });
        await page
          .locator(".merchant-script-item")
          .screenshot({ path: path.join(output, `layout-${theme}-${width}.png`) });
        await page.setViewportSize({ width, height: 1000 });
        await ai.locator("textarea").fill("Tôi đã sửa.\n\nThanh toán khi nhận hàng.");
        page.once("dialog", async (dialog) => {
          assert.match(dialog.message(), /Thay phần đã sửa bằng bản AI mới/);
          await dialog.dismiss();
        });
        await ai.getByRole("button", { name: "Tạo lại phần này", exact: true }).click();
        assert.equal(await page.getByLabel("Số lần gọi AI").textContent(), "0");
        await page.getByRole("button", { name: "Thêm phần", exact: true }).click();
        const manual = blocks.last();
        await manual.locator("textarea").fill("Phần tôi tự thêm");
        assert.match(await manual.innerText(), /Phần tự thêm/);
        assert.equal(
          await manual.getByRole("button", { name: "Tạo lại phần này", exact: true }).count(),
          0,
        );
        assert.equal(
          await manual.getByRole("button", { name: "Xóa phần", exact: true }).count(),
          1,
        );
        await manual.getByRole("button", { name: "Đưa phần này lên trên", exact: true }).click();
        await page.reload();
        assert.match(await blocks.first().innerText(), /Phần tự thêm/);
        const movedAI = blocks.last();
        page.once("dialog", (dialog) => dialog.accept());
        await movedAI.getByRole("button", { name: "Tạo lại phần này", exact: true }).focus();
        await page.keyboard.press("Enter");
        await page.getByRole("status").filter({ hasText: "Chưa viết lại được" }).waitFor();
        assert.equal(await page.getByLabel("Số lần gọi AI").textContent(), "1");
        assert.match(await movedAI.locator("textarea").inputValue(), /Tôi đã sửa/);
        assert.equal(await blocks.first().locator("textarea").inputValue(), "Phần tôi tự thêm");
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        await page.screenshot({ path: path.join(output, `${theme}-${width}.png`), fullPage: true });
        // A successful rewrite keeps the whole segment in one block, preserving manual neighbours.
        await page.goto(`${origin}/tools/fixtures/script-blocks.html?result=success`);
        page.once("dialog", (dialog) => dialog.accept());
        await blocks.last().getByRole("button", { name: "Tạo lại phần này", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "chưa xác nhận kết quả" }).waitFor();
        assert.equal(await blocks.count(), 2);
        assert.match(await blocks.last().locator("textarea").inputValue(), /Bản AI mới/);
        assert.equal(await blocks.first().locator("textarea").inputValue(), "Phần tôi tự thêm");
        // Rejected promises also retain the editor and show the friendly fallback.
        await page.goto(`${origin}/tools/fixtures/script-blocks.html?result=throw`);
        page.once("dialog", (dialog) => dialog.accept());
        await blocks.last().getByRole("button", { name: "Tạo lại phần này", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "Chưa viết lại được" }).waitFor();
        // An older edited draft has no reliable segment identity: retain it and explain manual editing.
        await page.goto(`${origin}/tools/fixtures/script-blocks.html?result=refresh-failure`);
        await blocks.first().getByRole("button", { name: "Tạo lại phần này", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "Chưa viết lại được" }).waitFor();
        assert.match(
          await blocks.first().locator("textarea").inputValue(),
          /Thanh toán khi nhận hàng\./,
        );
        await page.goto(`${origin}/tools/fixtures/script-blocks.html`);
        await page.evaluate(() =>
          sessionStorage.setItem(
            `livento.studio.script-draft.${encodeURIComponent("fixture:blocks:blocks-preparation")}.product`,
            JSON.stringify({
              savedText: "Sản phẩm có thông tin đã duyệt.\n\nThanh toán khi nhận hàng.",
              parts: ["Chữ đã sửa từ bản nháp cũ"],
            }),
          ),
        );
        await page.reload();
        await page
          .getByText("Bản chỉnh sửa đã khôi phục · Sửa tay phần này", { exact: true })
          .waitFor();
        assert.equal(
          await blocks.first().locator("textarea").inputValue(),
          "Chữ đã sửa từ bản nháp cũ",
        );
        assert.equal(
          await blocks.getByRole("button", { name: "Tạo lại phần này", exact: true }).count(),
          0,
        );
        await blocks.first().locator("textarea").fill("Bản nháp cũ vẫn sửa được");
        await page.reload();
        await page
          .getByText("Bản chỉnh sửa đã khôi phục · Sửa tay phần này", { exact: true })
          .waitFor();
        assert.equal(
          await blocks.first().locator("textarea").inputValue(),
          "Bản nháp cũ vẫn sửa được",
        );
        // The review workflow uses fresh results; warnings only block when the gate failed.
        const reviewCalls = async () =>
          JSON.parse(await page.getByLabel("Thao tác kịch bản").textContent());
        const reviewButton = () =>
          page.getByRole("button", { name: "Kiểm tra và duyệt", exact: true });
        // One main button at a time: "Lưu bản nháp" while there are unsaved edits, then the review.
        const saveButton = () => page.getByRole("button", { name: "Lưu bản nháp", exact: true });
        const openReview = async (mode) => {
          // Earlier steps may leave an unused once("dialog") handler; it must not answer this flow's confirm.
          page.removeAllListeners("dialog");
          await page.goto(`${origin}/tools/fixtures/script-review.html?review=${mode}`);
          await page.evaluate(() => sessionStorage.clear());
          await page.reload();
          await page.locator(".merchant-script-warnings").first().waitFor();
          await page.waitForFunction(
            () => document.querySelector("textarea")?.value === "Nội dung a",
          );
        };
        const noApprovalText =
          "Chưa có sản phẩm nào qua kiểm tra. Sửa các phần báo đỏ rồi bấm lại.";
        await openReview("pending");
        await reviewButton().click();
        await page.getByRole("button", { name: "Hoàn tất kiểm tra", exact: true }).waitFor();
        assert.deepEqual(await reviewCalls(), ["check"]);
        for (const textarea of await page.locator("textarea").all())
          assert.equal(await textarea.evaluate((element) => element.readOnly), true);
        for (const name of [
          "Đưa phần này lên trên",
          "Đưa phần này xuống dưới",
          "Xóa phần",
          "Thêm phần",
          "Tạo lại phần này",
        ]) {
          const controls = page.getByRole("button", { name, exact: true });
          assert.ok((await controls.count()) > 0, `${name} is present while checking`);
          for (const control of await controls.all())
            assert.equal(await control.isDisabled(), true);
        }
        // A dispatched paste must not bypass the read-only editor and split the pending snapshot.
        await page
          .locator("textarea")
          .first()
          .evaluate((element) => {
            const clipboardData = new DataTransfer();
            clipboardData.setData("text", "Phần mới\n\nPhần tiếp theo");
            element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }));
          });
        assert.equal(await page.locator("textarea").count(), 2);
        assert.equal(await page.locator("textarea").first().inputValue(), "Nội dung a");
        await page.getByRole("button", { name: "Hoàn tất kiểm tra", exact: true }).click();
        await page.getByText("Đã duyệt xong", { exact: true }).waitFor();
        assert.deepEqual(await reviewCalls(), ["check", "approve:a,b:checked-a,checked-b"]);

        await openReview("warnings");
        await page.screenshot({
          path: path.join(output, `review-warnings-${theme}-${width}.png`),
          fullPage: true,
        });
        assert.equal(
          await page.locator(".merchant-script-warnings").count(),
          4,
          "placed and product warnings",
        );
        assert.equal(await page.locator('.merchant-script-warnings[role="alert"]').count(), 0);
        assert.equal(await page.locator('textarea[aria-invalid="true"]').count(), 0);
        assert.equal(
          await page
            .getByRole("button", { name: "Duyệt các phần không có cảnh báo", exact: true })
            .count(),
          0,
        );
        assert.match(
          await page.locator(".merchant-script-warnings").first().innerText(),
          /Nên xem lại.*Giá/s,
        );
        assert.match(
          await page.locator(".merchant-script-warnings").first().innerText(),
          /Bạn vẫn duyệt được/,
        );
        assert.match(
          await page.locator(".merchant-script-warnings").first().innerText(),
          /299.000d/,
        );
        assert.ok((await reviewButton().boundingBox()).height >= 44);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
        await page.locator("textarea").first().fill("Nội dung đã sửa");
        assert.equal(
          await reviewButton().count(),
          0,
          "only the save button while edits are unsaved",
        );
        await saveButton().click();
        await reviewButton().waitFor();
        // Two synchronous clicks must still make a single check/approve sequence.
        await reviewButton().evaluate((button) => {
          button.click();
          button.click();
        });
        await page.getByText("Đã duyệt xong", { exact: true }).waitFor();
        assert.deepEqual(await reviewCalls(), ["save", "check", "approve:a,b:checked-a,checked-b"]);
        assert.equal(await reviewButton().count(), 0);

        for (const accept of [false, true]) {
          await openReview("partial");
          page.once("dialog", async (dialog) => {
            assert.match(dialog.message(), /Duyệt 1 sản phẩm.*Còn 1 sản phẩm chưa qua kiểm tra/s);
            await (accept ? dialog.accept() : dialog.dismiss());
          });
          await reviewButton().click();
          await page.waitForFunction(
            () => document.querySelector('textarea[aria-invalid="true"]') !== null,
          );
          if (accept)
            await page.waitForFunction(() =>
              document.querySelector("output").textContent.includes("approve:"),
            );
          else await reviewButton().waitFor({ state: "visible" });
          assert.deepEqual(
            await reviewCalls(),
            accept ? ["check", "approve:a:checked-a"] : ["check"],
          );
          assert.ok(
            (await page.locator('.merchant-script-part-violations[role="alert"]').count()) > 0,
          );
          assert.ok((await page.locator('.merchant-script-warnings[role="status"]').count()) > 0);
          assert.doesNotMatch(
            await page.locator(".merchant-script-part-violations").first().innerText(),
            /Giá trong lời thoại/,
          );
          const failedItem = page.locator(".merchant-script-item").nth(1);
          assert.match(
            await failedItem.locator(".merchant-script-warnings").first().innerText(),
            /Nên xem lại/,
          );
          assert.doesNotMatch(await failedItem.innerText(), /Bạn vẫn duyệt được/);
        }
        for (const mode of ["save-fail", "check-fail", "none", "warnings-only", "blocked"]) {
          await openReview(mode);
          await page.locator("textarea").first().fill("Bản chỉnh sửa cần giữ");
          assert.equal(await reviewButton().count(), 0);
          await saveButton().click();
          if (mode === "save-fail") {
            await page.waitForFunction(() =>
              document.querySelector("output").textContent.includes("save"),
            );
            assert.deepEqual(await reviewCalls(), ["save"]);
            assert.equal(
              await page.locator("textarea").first().inputValue(),
              "Bản chỉnh sửa cần giữ",
            );
            assert.equal(await saveButton().isDisabled(), false, "a failed save can be retried");
            continue;
          }
          await reviewButton().click();
          await page.waitForFunction(
            () =>
              !Array.from(document.querySelectorAll("button")).find(
                (b) => b.textContent.trim() === "Kiểm tra và duyệt",
              ).disabled,
          );
          assert.deepEqual(
            await reviewCalls(),
            mode === "blocked" ? ["save", "check", "reload"] : ["save", "check"],
          );
          assert.equal(
            await page.locator("textarea").first().inputValue(),
            "Bản chỉnh sửa cần giữ",
          );
          const expectedNotice =
            mode === "check-fail"
              ? "Chưa kiểm tra được. Thử lại sau ít phút."
              : mode === "blocked"
                ? "Kịch bản vừa thay đổi. Đã tải bản mới nhất, hãy đọc lại rồi bấm “Kiểm tra và duyệt”."
                : noApprovalText;
          await page.getByRole("status").filter({ hasText: expectedNotice }).waitFor();
          if (mode === "none" || mode === "warnings-only") {
            assert.equal(
              await page
                .locator(".merchant-script-part-violations")
                .first()
                .evaluate((element) => element === document.activeElement),
              true,
            );
            assert.doesNotMatch(
              await page.locator(".merchant-script-item").first().innerText(),
              /Bạn vẫn duyệt được/,
            );
          }
          if (mode === "warnings-only") {
            assert.equal(await page.locator(".merchant-script-warnings").count(), 0);
            assert.match(
              await page.locator(".merchant-script-part-violations").first().innerText(),
              /Giá trong lời thoại/,
            );
          }
          await page.locator("textarea").first().fill("Tiếp tục sửa nội dung");
          assert.equal(await page.getByText(expectedNotice, { exact: true }).count(), 0);
          await saveButton().click();
          await reviewButton().click();
          await page.getByRole("status").filter({ hasText: expectedNotice }).waitFor();
          await page.getByRole("button", { name: "Thêm phần", exact: true }).first().click();
          assert.equal(await page.getByText(expectedNotice, { exact: true }).count(), 0);
        }
        assert.deepEqual(errors, []);
        console.log(
          `PASS script blocks ${theme} ${width}: grouping, confirmation, manual/reorder/reload, review locking, warnings, blocked review feedback/focus, failure, success, keyboard, overflow`,
        );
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
