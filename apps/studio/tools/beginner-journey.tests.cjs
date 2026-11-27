// Tests of the unbroken beginner journey. Loaded by tools/test-beginner-journey.cjs after the
// script-first fixture prefix (open, button, rail, calls, ... are defined there).

const FIRST_BUTTON = "Thêm sản phẩm đầu tiên";
const FACT = "Vải cotton 100%";

// What a screen reader or a thumb would trip over: controls without a name, and buttons smaller
// than the 24px WCAG 2.2 minimum target (a checkbox counts by its label box).
const audit = (page) =>
  page.evaluate(() => {
    const shown = (el) =>
      el.checkVisibility({
        contentVisibilityAuto: true,
        visibilityProperty: true,
        opacityProperty: true,
      }) &&
      el.getBoundingClientRect().width > 0 &&
      // Hidden from assistive technology and out of the tab order on purpose (the visually hidden
      // file pickers behind the upload buttons).
      !el.closest('[aria-hidden="true"]');
    const nameOf = (el) => {
      const ids = (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean);
      const labelled = ids.map((id) => document.getElementById(id)?.textContent || "").join(" ");
      const labels = [...(el.labels || [])].map((l) => l.textContent).join(" ");
      return (
        el.getAttribute("aria-label") ||
        labelled ||
        labels ||
        el.textContent ||
        el.getAttribute("title") ||
        ""
      ).trim();
    };
    const controls = [
      ...document.querySelectorAll(
        "button, summary, select, textarea, input:not([type=hidden]), [role=button]",
      ),
    ].filter(shown);
    const unnamed = controls.filter((el) => !nameOf(el)).map((el) => el.outerHTML.slice(0, 80));
    const small = controls
      .filter((el) => el.matches("button, summary, [role=button]"))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width < 24 || r.height < 24;
      })
      .map(
        (el) =>
          `${nameOf(el).slice(0, 40)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`,
      );
    return {
      controls: controls.length,
      unnamed,
      small,
      overflow: document.documentElement.scrollWidth - innerWidth,
      scrollY: Math.round(scrollY),
      pageHeight: document.documentElement.scrollHeight,
    };
  });

const VIEWS = [
  { width: 375, height: 812, keyboard: true },
  { width: 390, height: 844, keyboard: false },
  { width: 768, height: 1024, keyboard: false },
  { width: 1440, height: 900, keyboard: false },
];

for (const { width, height, keyboard } of VIEWS)
  test(`beginner journey, product to approved script and stage preview, ${width}px ${keyboard ? "keyboard only" : "pointer"}`, async () => {
    const { context, page, errors } = await open(
      { emptyProducts: true, script: "none" },
      { width, height },
    );
    page.setDefaultTimeout(20000);
    let taps = 0;
    const act = async (locator) => {
      taps += 1;
      if (keyboard) {
        await locator.focus();
        await page.keyboard.press("Enter");
      } else await locator.click();
    };
    const marks = [];
    const mark = async (step) => {
      const found = await audit(page);
      marks.push({ step, ...found });
      assert.deepEqual(found.unnamed, [], `${step}: controls without a name`);
      assert.deepEqual(found.small, [], `${step}: buttons under 24px`);
      assert.ok(found.overflow <= 1, `${step}: horizontal overflow ${found.overflow}px`);
    };

    // 1. First product, with one approved fact.
    const first = button(page, FIRST_BUTTON);
    await first.waitFor();
    await mark("empty session");
    await act(first);
    await page.getByLabel("Tên sản phẩm (bắt buộc)").fill("Áo thun cotton nam");
    await page.getByLabel("Giá bán (đồng, bắt buộc)").fill("159000");
    await act(page.locator("summary", { hasText: /Thêm thông tin cho người dẫn AI/ }));
    await page.getByRole("textbox", { name: /^Đặc điểm nổi bật/ }).fill(FACT);
    await mark("product form with the optional box open");
    const confirm = page.getByRole("checkbox", { name: /^Tôi xác nhận/ });
    if (keyboard) {
      await confirm.focus();
      await page.keyboard.press("Space");
    } else await confirm.check();
    assert.equal(await confirm.isChecked(), true);
    await act(page.getByRole("button", { name: /^Lưu sản phẩm/ }));

    // 2. Chosen for the session, back on the content step.
    const back = button(page, "Lưu lựa chọn và quay lại phiên");
    await back.waitFor();
    await act(back);
    await page.getByText("Sản phẩm giới thiệu (1)").waitFor();
    await mark("content step with the product chosen");
    assert.deepEqual(
      (await calls(page)).filter((c) => c !== "preview"),
      ["createProduct", "claim", "approve-fact", "set-products"],
      "the product, its fact (created and approved) and the session choice went out in order",
    );

    // 3. AI writes the script (fixture text), the seller edits and saves it.
    await act(button(page, "AI soạn kịch bản"));
    const box = page.locator(".merchant-script textarea").first();
    await box.waitFor();
    const written = await box.inputValue();
    assert.match(written, /Áo thun cotton nam/);
    assert.ok(written.includes(FACT), "the approved fact is in the script the fixture wrote");
    const edited = "Chào cả nhà! " + written;
    await box.fill(edited);
    await mark("script written and edited, unsaved");
    await act(button(page, "Lưu bản nháp"));
    await page.waitForFunction(() => window.fixtureCalls.includes("save-script"));
    assert.equal(await page.evaluate(() => window.savedDrafts[0].display_text), edited);

    // 4. Reopen (reload): the saved edit is there and nothing is sent or regenerated.
    await page.reload();
    const reopened = page.locator(".merchant-script textarea").first();
    await reopened.waitFor();
    assert.equal(await reopened.inputValue(), edited, "the saved edit survived the reopen");
    assert.deepEqual(
      (await calls(page)).filter((c) => c !== "preview"),
      [],
      "reopening sends nothing and does not regenerate",
    );
    assert.equal(await button(page, FIRST_BUTTON).count(), 0);
    await mark("script reopened");

    // 5. Check and approve, then the stage preview.
    await act(button(page, "Kiểm tra và duyệt"));
    await page.getByText("Đã duyệt xong", { exact: true }).waitFor();
    const stage = page.getByRole("region", { name: "Bố cục khung hình" });
    await stage.scrollIntoViewIfNeeded();
    await stage.waitFor();
    const fit = await stage.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, height: r.height, vw: innerWidth };
    });
    assert.ok(
      fit.left >= -1 && fit.right <= fit.vw + 1,
      `stage preview fits the screen ${JSON.stringify(fit)}`,
    );
    assert.ok(fit.height > 100, "the stage preview has a real size");
    await mark("approved, stage preview in view");

    assert.deepEqual(errors, [], "no page errors");
    console.log(
      `   ${width}px ${keyboard ? "keyboard" : "pointer"}: ${taps} activations from the empty session to the approved script; ` +
        marks
          .map(
            (m) =>
              `[${m.step}: y=${m.scrollY}/${m.pageHeight}, ${m.controls} controls, overflow ${m.overflow}]`,
          )
          .join(" "),
    );
    await context.close();
  });
