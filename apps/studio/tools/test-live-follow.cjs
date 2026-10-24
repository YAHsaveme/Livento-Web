const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_LIVE_FOLLOW_PORT || "46240";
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
const url = (scenario) => `${origin}/tools/fixtures/live-follow.html?scenario=${scenario}`;

// Expected badge text per commenter in the "normal" scenario.
const EXPECTED = {
  "Lan Anh": "AI đã trả lời chung",
  "Minh Trang": "AI đang chuẩn bị trả lời chung",
  Hùng: "AI đã trả lời chung",
  "Thu Hà": "Không trả lời · Chưa nhận diện câu hỏi",
  Bảo: "AI đã phản hồi · Chưa đủ thông tin",
  Ngọc: "Đã lọc · Nội dung không phù hợp",
  Khoa: "AI đã phản hồi",
  Mai: "Đang chờ AI · Chủ đề vừa được trả lời",
  Tuấn: "Trả lời chưa hoàn tất",
  Vy: "Chưa xác nhận",
  Đức: "Chưa xác nhận",
  Quỳnh: "Đang chờ AI",
};

(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ headless: true });
    const output = path.join(cwd, "test-results/live-follow");
    fs.mkdirSync(output, { recursive: true });

    for (const width of [390, 1280])
      for (const theme of ["light", "dark"]) {
        const page = await browser.newPage({
          viewport: { width, height: 1100 },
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
        const strip = page.locator(".live-follow");
        const badge = (author) =>
          page
            .locator(".studio-live-chat article", {
              has: page.locator(`strong:text-is("${author}")`),
            })
            .locator(".live-follow-badge");
        const noOverflow = async (label) =>
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
            `no horizontal scroll: ${label} ${width}`,
          );
        const contrast = async (selector, label) => {
          const ratios = await page.$$eval(selector, (nodes) => {
            const parse = (value) => value.match(/[\d.]+/g).map(Number);
            const luminance = ([r, g, b]) => {
              const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
              return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            const backgroundOf = (node) => {
              for (let n = node; n; n = n.parentElement) {
                const rgba = parse(getComputedStyle(n).backgroundColor);
                if (rgba.length === 3 || rgba[3] === 1) return rgba.slice(0, 3);
              }
              return [255, 255, 255];
            };
            return nodes.map((node) => {
              const a = luminance(parse(getComputedStyle(node).color).slice(0, 3));
              const b = luminance(backgroundOf(node));
              return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            });
          });
          for (const ratio of ratios)
            assert.ok(ratio >= 4.5, `contrast ${ratio.toFixed(2)} ${label}`);
        };

        // 1. Normal: speaking (media started) with the verified approved paragraph.
        await page.goto(url("normal"));
        await strip.waitFor();
        await page.locator(".live-follow-badge").first().waitFor();
        assert.match(
          await strip.locator(".live-follow-line").innerText(),
          /AI:\s*Đang nói\s*· Phần 2\/10\s*· Serum dưỡng ẩm/,
        );
        const content = strip.locator(".live-follow-text");
        assert.match(await content.innerText(), /Serum này giá một trăm chín mươi chín nghìn/);
        assert.equal(await content.getAttribute("aria-expanded"), "false");
        assert.ok((await content.boundingBox()).height >= 44, "content toggle is 44px tall");
        // Collapsed content is one line; the whole strip is two lines of text.
        assert.ok(
          (await strip.boundingBox()).height < 120,
          `strip stays compact: ${(await strip.boundingBox()).height}`,
        );
        await content.focus();
        await page.keyboard.press("Enter");
        assert.equal(await content.getAttribute("aria-expanded"), "true");
        assert.ok((await content.locator("span").innerText()).includes("hoàn tiền trong bảy ngày"));
        await page.keyboard.press("Enter");
        assert.equal(await content.getAttribute("aria-expanded"), "false");

        for (const [author, expected] of Object.entries(EXPECTED))
          assert.equal(
            (await badge(author).innerText()).replace(/\s+/g, " ").trim(),
            expected,
            `label for ${author}`,
          );
        // No technical code and no "Không trả lời" without a final fact.
        const body = await page.locator("body").innerText();
        assert.doesNotMatch(
          body,
          /brand_new_code|topic_recently_answered|unclassified|turn_cancelled/,
        );
        assert.equal(
          (await page.locator(".live-follow-badge button, .live-follow-text").count()) > 0,
          true,
        );
        // The chat still has one row per comment: labels are not new chat messages.
        assert.equal(await page.locator(".studio-live-chat article").count(), 12);
        // Not announced one by one.
        assert.equal(
          await page
            .locator(".live-follow-badge")
            .evaluateAll((n) => n.every((x) => x.getAttribute("aria-live") === "off")),
          true,
        );
        assert.match(await strip.locator(".live-follow-sr").innerText(), /phần 2 trên 10/);

        // Detail opens on tap and by keyboard; targets are 44px.
        const group = badge("Hùng").locator("button");
        assert.ok((await group.boundingBox()).height >= 44);
        assert.equal(await group.getAttribute("aria-expanded"), "false");
        await group.focus();
        await page.keyboard.press("Enter");
        assert.match(
          await badge("Hùng").innerText(),
          /Cùng 3 bình luận về giá · Có thể xuất hiện trên Facebook muộn hơn/,
        );
        await group.click();
        assert.equal(await group.getAttribute("aria-expanded"), "false");
        await noOverflow("normal");
        await contrast(
          ".live-follow, .live-follow-line, .live-follow-text, .live-follow-note",
          "strip",
        );
        await contrast(".live-follow-badge", "badge");
        await page.screenshot({
          path: path.join(output, `normal-${theme}-${width}.png`),
          fullPage: true,
        });

        // 2. Live facts update the strip and the labels in place.
        await page.evaluate(() => {
          window.pushFact({
            type: "live_follow.turn.completed",
            schema_version: 1,
            source_event_id: "e-6",
            follow_sequence: 6,
            stream_epoch: "e1",
            generation: "g1",
            turn_id: "t-ship",
            response_kind: "answer",
            topic_code: "shipping",
          });
          window.pushFact({
            type: "live_follow.position.updated",
            schema_version: 1,
            source_event_id: "e-7",
            follow_sequence: 7,
            stream_epoch: "e1",
            generation: "g1",
            position: {
              phase: "answering_comment",
              turn_kind: "qa",
              product_id: "serum",
              topic_code: "price",
              unit_count: 10,
              script_cursor: { next_unit_index: 2, unit_count: 10 },
            },
          });
        });
        await page.waitForFunction(() =>
          document.querySelector(".live-follow-line")?.textContent?.includes("giá"),
        );
        assert.match(
          await strip.locator(".live-follow-line").innerText(),
          /Đang trả lời câu hỏi về giá\s*· Sau đó tiếp Phần 3/,
        );
        assert.equal(await content.count(), 0, "no script text while answering");
        assert.equal((await badge("Minh Trang").innerText()).trim(), "AI đã trả lời chung");

        // 3. Old data: the strip no longer claims a state.
        await page.evaluate(() => {
          window.skew = 20000;
          window.follow.tick();
        });
        await page.waitForFunction(() => document.querySelector(".live-follow.is-stale"));
        assert.match(await strip.innerText(), /Chưa cập nhật\s*· lúc \d{2}:\d{2}/);
        assert.doesNotMatch(await strip.innerText(), /Đang trả lời|Phần/);
        await contrast(".live-follow, .live-follow-line, .live-follow-note", "stale strip");
        await noOverflow("stale");
        await page.screenshot({
          path: path.join(output, `stale-${theme}-${width}.png`),
          fullPage: true,
        });

        // 4. Answering / holding / unverifiable text / feature off.
        await page.goto(url("answering"));
        await strip.waitFor();
        assert.match(
          await strip.locator(".live-follow-line").innerText(),
          /Đang trả lời câu hỏi về giao hàng\s*· Sau đó tiếp Phần 3/,
        );
        await noOverflow("answering");
        await page.screenshot({
          path: path.join(output, `answering-${theme}-${width}.png`),
          fullPage: true,
        });

        await page.goto(url("hold"));
        await strip.waitFor();
        assert.match(await strip.innerText(), /AI đang tạm giữ/);

        await page.goto(url("preparing"));
        await strip.waitFor();
        assert.match(await strip.locator(".live-follow-line").innerText(), /Đang chuẩn bị nói/);

        await page.goto(url("notext"));
        await strip.waitFor();
        assert.match(await strip.locator(".live-follow-line").innerText(), /Phần 2\/10/);
        assert.equal(
          await page.locator(".live-follow-text").count(),
          0,
          "unverified text is not shown",
        );

        for (const scenario of ["off", "failing", "flagoff"]) {
          await page.goto(url(scenario));
          await page.locator(".studio-live-chat article").first().waitFor();
          await page.waitForTimeout(400);
          assert.equal(await page.locator(".live-follow").count(), 0, scenario);
          assert.equal(await page.locator(".live-follow-badge").count(), 0, scenario);
          assert.equal(await page.locator(".studio-live-chat article").count(), 12);
          await noOverflow(scenario);
        }
        await page.screenshot({
          path: path.join(output, `off-${theme}-${width}.png`),
          fullPage: true,
        });
        assert.deepEqual(errors, []);
        await page.close();
      }
    console.log("live follow visual checks passed");
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  server.kill();
});
