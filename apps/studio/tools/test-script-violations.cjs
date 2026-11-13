// Real MerchantScriptReview: a failed check says WHICH part is wrong and WHAT text was flagged, and after three
// regenerations of the same part the owner is told to edit it by hand. Fixture only, no network.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_SCRIPT_VIOLATIONS_PORT || "46281";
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
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(
        `${origin}/tools/fixtures/script-part-status.html?gate=1&save=1&result=still-fallback`,
      );
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      const cards = page.locator(".merchant-script-part");
      await cards.first().waitFor();
      for (const details of await page
        .locator(".merchant-script-item > details.merchant-script-group")
        .all())
        if ((await details.getAttribute("open")) === null)
          await details.locator(":scope > summary").click();
      const part = (index) => cards.filter({ has: page.locator("#script-part-denim-" + index) });

      // Violations sit inside the part they belong to, with the flagged text, and nowhere else.
      const flagged = part(1);
      const list = flagged.locator(".merchant-script-part-violations");
      assert.equal(await list.count(), 1, `${width}: part 2 shows its own violations`);
      const text = await list.innerText();
      assert.match(text, /Giá trong lời thoại chưa khớp/);
      assert.match(text, /180\.000 đ/);
      assert.match(text, /bảo hành 7 ngày/);
      assert.doesNotMatch(text, /authoritative|Price|Claim/, "never the raw English message");
      assert.match(await flagged.innerText(), /Cần sửa/);
      for (const index of [0, 2, 3])
        assert.equal(
          await part(index).locator(".merchant-script-part-violations").count(),
          0,
          `${width}: part ${index + 1} has no violation list`,
        );
      assert.equal(await flagged.locator("textarea").getAttribute("aria-invalid"), "true");
      assert.equal(await part(0).locator("textarea").getAttribute("aria-invalid"), null);

      // The product-level block keeps only the general problem and lists the parts to fix.
      const bottom = page.locator(".merchant-script-violations");
      assert.match(await bottom.innerText(), /mâu thuẫn/);
      assert.doesNotMatch(await bottom.innerText(), /Giá trong lời thoại/);
      const jump = page.getByRole("button", { name: /Phần 2/ }).first();
      assert.match(await page.locator("body").innerText(), /Cần sửa ở/);
      await jump.click();
      assert.equal(
        await page.evaluate(() => document.activeElement?.id),
        "script-part-denim-1",
        `${width}: the part name moves focus to that part`,
      );

      // After three regenerations that do not fix the part, tell the owner to edit by hand.
      const regen = part(1).getByRole("button", { name: "Tạo lại phần này" });
      const nudge = part(1).getByText(/tự sửa trực tiếp/);
      for (let n = 1; n <= 3; n++) {
        assert.equal(await nudge.count(), 0, `${width}: no nudge before attempt ${n}`);
        await regen.click();
        await page.getByRole("status").filter({ hasText: /./ }).first().waitFor();
        await page.waitForTimeout(400);
        if (n < 3) await part(1).getByRole("button", { name: "Tạo lại phần này" }).waitFor();
      }
      await nudge.waitFor({ timeout: 5000 });
      assert.match(await nudge.innerText(), /3 lần/);

      // Swap the two flagged parts and save so the server renumbers their segment indexes.
      await part(1).getByRole("button", { name: "Đưa phần này xuống dưới" }).click();
      await part(2).getByRole("button", { name: "Đưa phần này xuống dưới" }).click();
      await part(2).getByRole("button", { name: "Đưa phần này lên trên" }).click();
      await page.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
      await page.waitForFunction(() => {
        const saves = JSON.parse(document.querySelector('[aria-label="Các lần lưu"]').textContent);
        return saves.length === 1;
      });
      assert.deepEqual(
        JSON.parse(JSON.parse(await page.getByLabel("Các lần lưu").textContent())[0]).map(
          (entry) => entry.part_id,
        ),
        ["part:a1", "part:a4", "part:a3", "part:a2"],
        `${width}: save swaps the flagged parts while preserving their ids`,
      );
      const movedNudge = part(3).getByText(/tự sửa trực tiếp/);
      await movedNudge.waitFor();
      assert.match(await movedNudge.innerText(), /3 lần/);
      assert.equal(
        await part(1)
          .getByText(/tự sửa trực tiếp/)
          .count(),
        0,
        `${width}: the other flagged part does not inherit the retry nudge`,
      );
      // Editing the text by hand clears the nudge.
      await part(3).locator("textarea").fill("Áo khoác denim bền đẹp, giá như đã duyệt.");
      assert.equal(
        await movedNudge.count(),
        0,
        `${width}: nudge disappears once the part is edited`,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        `${width}: no horizontal scroll`,
      );
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log("PASS script violations: location, flagged text, hand-edit nudge (390 / 1280)");
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
