// Tests appended to the shared editor fixture by tools/test-stage-framing.cjs (see there). In scope:
// test, assert, browser, origin, withEditor, calls, waitForCalls, settle, frameBox, objectBox,
// center, near, button, mouseDrag, STICKER, withSticker.
const sharp = require(path.join(studio, "../../node_modules/sharp"));
const ARTIFACTS = path.resolve(studio, "../../../_artifacts/stage-editor");
fs.mkdirSync(ARTIFACTS, { recursive: true });

// Pictures whose pixels say where they were drawn: a red | blue split and a solid green block.
const SPLIT = svgUrl2(
  400,
  200,
  '<rect width="200" height="200" fill="#ff0000"/><rect x="200" width="200" height="200" fill="#0000ff"/>',
);
const GREEN = svgUrl2(200, 100, '<rect width="200" height="100" fill="#00ff00"/>');
function svgUrl2(width, height, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const HIDE_CHROME =
  ".livento-output-title,.livento-output-live,.livento-order-tag,.stage-editor-avatar,.stage-safe-zone,.stage-chrome,.livento-output-status{visibility:hidden!important}";

async function pixels(buffer) {
  const { data, info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

const isRed = (r, g, b) => r > g + 60 && r > b + 60;
const isBlue = (r, g, b) => b > r + 60 && b > g + 30;
const isGreen = (r, g, b) => g > r + 60 && g > b + 60;

// Where red turns blue on the row at `yFrac`, as a fraction of the width.
function splitAt(img, yFrac) {
  const y = Math.round(img.height * yFrac);
  let lastRed = -1;
  let firstBlue = -1;
  for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * img.channels;
    const [r, g, b] = [img.data[i], img.data[i + 1], img.data[i + 2]];
    if (isRed(r, g, b)) lastRed = x;
    if (isBlue(r, g, b) && firstBlue < 0) firstBlue = x;
  }
  return firstBlue < 0 ? null : (lastRed + 1 + firstBlue) / 2 / img.width;
}

function greenBox(img) {
  let minX = Infinity;
  let maxX = -1;
  let minY = Infinity;
  let maxY = -1;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * img.channels;
      if (isGreen(img.data[i], img.data[i + 1], img.data[i + 2])) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  if (maxX < 0) return null;
  return {
    cx: ((minX + maxX + 1) / 2 / img.width) * 100,
    cy: ((minY + maxY + 1) / 2 / img.height) * 100,
    w: ((maxX - minX + 1) / img.width) * 100,
    h: ((maxY - minY + 1) / img.height) * 100,
  };
}

const VIEWPORTS = {
  portrait: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
};
const MANIFEST = "/api/v1/studio-layout/fake-manifest";
const LIVE = `${origin}/studio-layout.html#${new URLSearchParams({ url: "ws://127.0.0.1:1", token: "fixture", manifest: MANIFEST })}`;

// The real egress page fed a manifest, screenshotted at the output resolution.
async function liveShot(format, assets, name) {
  const context = await browser.newContext({ viewport: VIEWPORTS[format] });
  try {
    await context.route(`**${MANIFEST}`, (r) =>
      r.fulfill({
        json: {
          success: true,
          data: { stream_session_id: "s-1", title: "Phiên thử", canvas_format: format, assets },
          request_id: "x",
        },
      }),
    );
    const page = await context.newPage();
    await page.goto(LIVE);
    await page.addStyleTag({ content: HIDE_CHROME });
    await page.locator(".livento-output-stage").waitFor();
    await page.waitForFunction(
      () => [...document.images].length > 0 && [...document.images].every((i) => i.complete),
    );
    await page.waitForTimeout(300);
    const shot = await page.screenshot();
    fs.writeFileSync(path.join(ARTIFACTS, `${name}-live.png`), shot);
    return pixels(shot);
  } finally {
    await context.close();
  }
}

async function editorShot(page, name) {
  await page.addStyleTag({ content: HIDE_CHROME });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await settle(page);
  const shot = await page.locator("[data-stage-editor]").screenshot();
  fs.writeFileSync(path.join(ARTIFACTS, `${name}-editor.png`), shot);
  return pixels(shot);
}

const lastUpdate = async (page) => (await calls(page, "update")).at(-1).playback;
const backdrop = (page) => page.locator(".stage-editor-backdrop");

// Background --------------------------------------------------------------------------------------

test("the background is selected from the object list and shows its own buttons", async () => {
  const shown = await withEditor({ background: {} }, {}, async (page) => {
    await page.locator(".stage-toolbar-objects").getByRole("button", { name: "Ảnh nền" }).click();
    return button(page, /^Phủ kín khung:/).isVisible();
  });
  assert.equal(shown, true);
});

test("dragging the background pans it and saves a fit (no layout)", async () => {
  const playback = await withEditor({ background: {}, urls: { m1: SPLIT } }, {}, async (page) => {
    const frame = await frameBox(page);
    const from = { x: frame.x + frame.width * 0.5, y: frame.y + frame.height * 0.2 };
    await mouseDrag(page, from, { x: from.x + frame.width * 0.3, y: from.y });
    await waitForCalls(page, "update");
    return lastUpdate(page);
  });
  assert.equal(playback.fit.mode, "cover");
  assert.ok(playback.fit.focus_x_pct < 50, `focus ${playback.fit.focus_x_pct}`);
  assert.equal(playback.fit.focus_y_pct, 50);
  assert.equal("layout" in playback, false);
});

test("a background frame corner zooms the background", async () => {
  const fit = await withEditor({ background: {} }, {}, async (page) => {
    await backdrop(page).click({ position: { x: 40, y: 40 } });
    const handle = page.locator(".stage-editor-backdrop .stage-handle.is-se");
    const box = await handle.boundingBox();
    const frame = await frameBox(page);
    const start = center(box);
    // Away from the focus (the frame centre) to about 1.5x the distance.
    const cx = frame.x + frame.width / 2;
    const cy = frame.y + frame.height / 2;
    await mouseDrag(page, start, { x: cx + (start.x - cx) * 1.5, y: cy + (start.y - cy) * 1.5 });
    await waitForCalls(page, "update");
    return (await lastUpdate(page)).fit;
  });
  near(fit.zoom, 1.5, 0.08, "zoom");
});

test("Hiện trọn ảnh shows the whole background", async () => {
  const fit = await withEditor({ background: {} }, {}, async (page) => {
    await page.locator(".stage-toolbar-objects").getByRole("button", { name: "Ảnh nền" }).click();
    await button(page, /^Hiện trọn ảnh:/).click();
    await waitForCalls(page, "update");
    return (await lastUpdate(page)).fit;
  });
  assert.deepEqual(fit, { mode: "contain", zoom: 1, focus_x_pct: 50, focus_y_pct: 50 });
});

test("Hoàn tác undoes a background change and Làm lại redoes it", async () => {
  const sent = await withEditor({ background: {} }, {}, async (page) => {
    await page.locator(".stage-toolbar-objects").getByRole("button", { name: "Ảnh nền" }).click();
    await button(page, /^Phóng to:/).click();
    await waitForCalls(page, "update", 1);
    await button(page, /^Hoàn tác:/).click();
    await waitForCalls(page, "update", 2);
    await button(page, /^Làm lại:/).click();
    await waitForCalls(page, "update", 3);
    return (await calls(page, "update")).map((c) => c.playback.fit?.zoom ?? null);
  });
  assert.deepEqual(sent, [1.25, null, 1.25]);
});

test("Ctrl+Z undoes the last change from the keyboard", async () => {
  const sent = await withEditor(withSticker(), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).focus();
    await button(page, /^Giữa:/).click();
    await waitForCalls(page, "update", 1);
    await page.locator(`[data-stage-object="${STICKER.id}"]`).focus();
    await page.keyboard.press("Control+z");
    await waitForCalls(page, "update", 2);
    return (await calls(page, "update")).map((c) => c.playback.layout.x_pct);
  });
  assert.deepEqual(sent, [50, 40]);
});

test("WYSIWYG 9:16: a zoomed, panned background is drawn the same on the live page", async () => {
  const fit = { mode: "cover", zoom: 1.6, focus_x_pct: 45, focus_y_pct: 40 };
  const editor = await withEditor({ background: { fit }, urls: { m1: SPLIT } }, {}, (page) =>
    editorShot(page, "bg-portrait"),
  );
  const live = await liveShot(
    "portrait",
    [
      {
        attachment_id: "att-bg",
        role: "background",
        sort_order: 0,
        type: "image",
        url: SPLIT,
        playback: { fit },
      },
    ],
    "bg-portrait",
  );
  // Expected from the fit: the split (picture x 0.5) sits at 0.45 + 1.6 * (32/9) * 0.05 of the width.
  const expected = 0.45 + 1.6 * (32 / 9) * 0.05;
  near(splitAt(editor, 0.3), expected, 0.01, "editor");
  near(splitAt(live, 0.3), expected, 0.01, "live");
});

test("WYSIWYG 16:9: a zoomed, panned background is drawn the same on the live page", async () => {
  const fit = { mode: "cover", zoom: 2, focus_x_pct: 30, focus_y_pct: 50 };
  const editor = await withEditor(
    { background: { fit }, urls: { m1: SPLIT }, metadata: { studio_canvas_format: "landscape" } },
    {},
    async (page) => {
      const frame = await frameBox(page);
      near(frame.width / frame.height, 16 / 9, 0.02, "editor frame ratio");
      return editorShot(page, "bg-landscape");
    },
  );
  const live = await liveShot(
    "landscape",
    [
      {
        attachment_id: "att-bg",
        role: "background",
        sort_order: 0,
        type: "image",
        url: SPLIT,
        playback: { fit },
      },
    ],
    "bg-landscape",
  );
  // 2:1 picture on 16:9 covers by height: drawn width = (16/9 ... ) 2 * 9/16 = 1.125 frame widths.
  const expected = 0.3 + 2 * 1.125 * 0.2;
  near(splitAt(editor, 0.3), expected, 0.012, "editor");
  near(splitAt(live, 0.3), expected, 0.012, "live");
});

// Overlay over the whole frame -------------------------------------------------------------------

test("a full-frame overlay can be dragged and is saved as a placed overlay", async () => {
  const playback = await withEditor({ flatOverlay: true }, {}, async (page) => {
    const overlay = page.locator('[data-stage-object="att-flat"]');
    await overlay.waitFor();
    const box = await overlay.boundingBox();
    const frame = await frameBox(page);
    const from = center(box);
    await mouseDrag(page, from, { x: from.x, y: from.y + frame.height * 0.2 });
    await waitForCalls(page, "update");
    return lastUpdate(page);
  });
  assert.equal(playback.layout.kind, "overlay");
  assert.equal(playback.layout.w_pct, 100);
  near(playback.layout.y_pct, 70, 0.6, "y");
  assert.equal("fit" in playback, false);
});

test("Đặt lại sends a moved overlay back to the whole frame", async () => {
  const playback = await withEditor({ flatOverlay: true }, {}, async (page) => {
    const overlay = page.locator('[data-stage-object="att-flat"]');
    await overlay.waitFor();
    const frame = await frameBox(page);
    const from = center(await overlay.boundingBox());
    await mouseDrag(page, from, { x: from.x, y: from.y + frame.height * 0.2 });
    await waitForCalls(page, "update", 1);
    await settle(page);
    await page
      .locator(".stage-toolbar-objects")
      .getByRole("button", { name: /Lớp phủ/ })
      .click();
    await button(page, /^Đặt lại:/).click();
    await waitForCalls(page, "update", 2);
    return lastUpdate(page);
  });
  assert.equal("layout" in playback, false);
});

// Crop and presets --------------------------------------------------------------------------------

test("cropping the left quarter narrows the picture and keeps the rest in place", async () => {
  const layout = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await button(page, /^Cắt ảnh:/).click();
    const box = await page.locator("[data-crop-box]").boundingBox();
    const west = center(await page.locator('[data-crop-handle="w"]').boundingBox());
    await mouseDrag(page, west, { x: west.x + box.width * 0.25, y: west.y });
    await button(page, /^Xong:/).click();
    await waitForCalls(page, "update");
    return (await lastUpdate(page)).layout;
  });
  near(layout.crop.left_pct, 25, 0.6, "crop");
  near(layout.w_pct, 30, 0.4, "width");
  near(layout.x_pct, 55, 0.4, "x");
});

test("Hủy cắt leaves the picture untouched", async () => {
  const count = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await button(page, /^Cắt ảnh:/).click();
    const west = center(await page.locator('[data-crop-handle="w"]').boundingBox());
    await mouseDrag(page, west, { x: west.x + 30, y: west.y });
    await button(page, /^Hủy cắt:/).click();
    await settle(page);
    return (await calls(page, "update")).length;
  });
  assert.equal(count, 0);
});

test("Đặt dưới đáy puts the picture across the bottom edge", async () => {
  const layout = await withEditor(withSticker(), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await button(page, /^Đặt dưới đáy:/).click();
    await waitForCalls(page, "update");
    return (await lastUpdate(page)).layout;
  });
  // 2:1 picture across a 9:16 frame is 9/2/16 of the frame tall.
  const height = (9 / 2 / 16) * 100;
  assert.equal(layout.w_pct, 100);
  near(layout.y_pct + height / 2, 100, 0.1, "bottom edge");
});

test("the ] key turns a picture 5 degrees a press and saves the presses as one change", async () => {
  const result = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    for (let i = 0; i < 3; i++) await page.keyboard.press("]");
    await waitForCalls(page, "update");
    await settle(page);
    return { count: (await calls(page, "update")).length, layout: (await lastUpdate(page)).layout };
  });
  assert.equal(result.count, 1);
  near(result.layout.rotation_deg, 15, 0.01, "rotation");
  near(result.layout.x_pct, 50, 0.01, "x stays");
});

test("the [ key turns a picture back and a brace key takes the larger step", async () => {
  const layout = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await page.keyboard.press("{");
    await waitForCalls(page, "update");
    return (await lastUpdate(page)).layout;
  });
  near(layout.rotation_deg, -15, 0.01, "rotation");
});

test("a picture's rotation key does nothing while the background is selected", async () => {
  const count = await withEditor({ background: {} }, {}, async (page) => {
    await page.locator(".stage-toolbar-objects").getByRole("button", { name: "Ảnh nền" }).click();
    await backdrop(page).focus();
    await page.keyboard.press("]");
    await settle(page);
    return (await calls(page, "update")).length;
  });
  assert.equal(count, 0);
});

// Reopening what was saved ----------------------------------------------------------------------------
// Whatever the editor saved is fed back to a fresh page as the session's saved state: the picture
// must be drawn where it was left. (Fixture API: this proves the editor reads back what it writes,
// not that any server stores it.)

for (const format of ["portrait", "landscape"]) {
  const metadata = { studio_canvas_format: format };
  const relative = async (page) => {
    const frame = await frameBox(page);
    const box = await objectBox(page, STICKER.id);
    return {
      x: (box.x - frame.x) / frame.width,
      y: (box.y - frame.y) / frame.height,
      w: box.width / frame.width,
      h: box.height / frame.height,
    };
  };

  test(`reopening a cropped, turned, moved picture draws it where it was left (${format})`, async () => {
    const first = await withEditor(
      { ...withSticker({ x: 40, y: 55, w: 30 }), metadata },
      {},
      async (page) => {
        const object = page.locator(`[data-stage-object="${STICKER.id}"]`);
        await object.click();
        await button(page, /^Cắt ảnh:/).click();
        const box = await page.locator("[data-crop-box]").boundingBox();
        const west = center(await page.locator('[data-crop-handle="w"]').boundingBox());
        await mouseDrag(page, west, { x: west.x + box.width * 0.25, y: west.y });
        await button(page, /^Xong:/).click();
        await waitForCalls(page, "update", 1);
        await settle(page);
        await object.click();
        for (let i = 0; i < 3; i++) await page.keyboard.press("]");
        for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowRight");
        await waitForCalls(page, "update", 2);
        await settle(page);
        return { layout: (await lastUpdate(page)).layout, box: await relative(page) };
      },
    );
    const l = first.layout;
    assert.ok(l.crop && l.crop.left_pct > 20, "the crop was saved");
    near(l.rotation_deg, 15, 0.01, "rotation saved");
    const second = await withEditor(
      {
        stickers: [
          {
            ...STICKER,
            kind: l.kind,
            x: l.x_pct,
            y: l.y_pct,
            w: l.w_pct,
            rot: l.rotation_deg,
            z: l.z,
            crop: l.crop,
          },
        ],
        metadata,
      },
      {},
      relative,
    );
    for (const key of ["x", "y", "w", "h"]) near(second[key], first.box[key], 0.003, key);
  });

  test(`reopening a zoomed, moved background shows the same part of the picture (${format})`, async () => {
    const first = await withEditor(
      { background: {}, urls: { m1: SPLIT }, metadata },
      {},
      async (page) => {
        await page
          .locator(".stage-toolbar-objects")
          .getByRole("button", { name: "Ảnh nền" })
          .click();
        await button(page, /^Phóng to:/).click();
        await waitForCalls(page, "update", 1);
        await settle(page);
        await button(page, /^Phóng to:/).click();
        await waitForCalls(page, "update", 2);
        await settle(page);
        await backdrop(page).focus();
        for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
        await waitForCalls(page, "update", 3);
        await settle(page);
        return {
          fit: (await lastUpdate(page)).fit,
          shot: await editorShot(page, `reopen-bg-${format}`),
        };
      },
    );
    assert.ok(first.fit && first.fit.zoom > 1.5, "the zoom was saved");
    const second = await withEditor(
      { background: { fit: first.fit }, urls: { m1: SPLIT }, metadata },
      {},
      (page) => editorShot(page, `reopen-bg-${format}-reopened`),
    );
    const before = splitAt(first.shot, 0.3);
    assert.ok(before !== null, "the split is visible");
    near(splitAt(second, 0.3), before, 0.004, "the red | blue split");
  });
}

// The host on the stage ------------------------------------------------------------------------------

const LOOK = svgUrl2(100, 100, '<rect width="100" height="100" fill="#00ff00"/>');

test("the host on the stage is drawn with the look chosen for it", async () => {
  const shown = await withEditor({ realHost: true, hostThumb: LOOK }, {}, async (page) => {
    await page.locator(".stage-editor-avatar").waitFor();
    return {
      src: await page.locator(".stage-editor-avatar img").getAttribute("src"),
      initials: await page.locator(".stage-editor-avatar span").count(),
    };
  });
  assert.equal(shown.src, LOOK);
  assert.equal(shown.initials, 0);
});

test("a look without a thumbnail leaves the host's initials on the stage", async () => {
  const shown = await withEditor({ realHost: true }, {}, async (page) => {
    await page.locator(".stage-editor-avatar").waitFor();
    return {
      images: await page.locator(".stage-editor-avatar img").count(),
      initials: await page.locator(".stage-editor-avatar span").innerText(),
    };
  });
  assert.equal(shown.images, 0);
  assert.match(shown.initials, /\S/);
});

// Edits made while a save is outstanding ------------------------------------------------------------

const holdSaves = (page) =>
  page.evaluate(() => {
    window.fixtureGate = new Promise((release) => (window.fixtureRelease = release));
  });
const releaseSaves = (page) =>
  page.evaluate(() => {
    window.fixtureGate = null;
    window.fixtureRelease();
  });
const startedRequests = (page, count) =>
  page.waitForFunction((n) => (window.fixtureStarts || 0) >= n, count, { timeout: 8000 });
const savedXs = async (page) => (await calls(page, "update")).map((c) => c.playback.layout.x_pct);
const saveStatus = (page) => page.locator(".stage-save-status").textContent();

test("arrow presses made while a save is in flight are kept and saved after it", async () => {
  const xs = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await holdSaves(page);
    await page.keyboard.press("ArrowRight");
    await startedRequests(page, 1); // the first change has left the editor and is unanswered
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await releaseSaves(page);
    await waitForCalls(page, "update", 2);
    await settle(page);
    return savedXs(page);
  });
  assert.deepEqual(xs, [51, 54]);
});

test("presses on a held save do not start a second request until the first is answered", async () => {
  const started = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await holdSaves(page);
    await page.keyboard.press("ArrowRight");
    await startedRequests(page, 1);
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(1200); // longer than the wait before a change is saved
    const whileHeld = await page.evaluate(() => window.fixtureStarts);
    await releaseSaves(page);
    await waitForCalls(page, "update", 2);
    return whileHeld;
  });
  assert.equal(started, 1);
});

test("a scale step made while a save is in flight is applied on top of the saved size", async () => {
  const widths = await withEditor(withSticker({ x: 50, y: 50, w: 30 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await holdSaves(page);
    await page.keyboard.press("ArrowRight");
    await startedRequests(page, 1);
    await page.keyboard.press("+");
    await releaseSaves(page);
    await waitForCalls(page, "update", 2);
    await settle(page);
    return (await calls(page, "update")).map((c) => c.playback.layout);
  });
  assert.equal(widths[0].w_pct, 30);
  near(widths[1].w_pct, 33, 0.05, "width after +");
  near(widths[1].x_pct, 51, 0.01, "x kept");
});

test("a failed save puts the picture back, says so, and drops the presses that waited", async () => {
  const result = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await holdSaves(page);
    await page.keyboard.press("ArrowRight");
    await startedRequests(page, 1);
    await page.keyboard.press("ArrowRight");
    await page.evaluate(() => (window.fixtureFail = true));
    await releaseSaves(page);
    await page.waitForFunction(() =>
      document.querySelector(".stage-save-status")?.textContent?.includes("Chưa lưu được"),
    );
    await settle(page);
    return { started: await page.evaluate(() => window.fixtureStarts), saved: await savedXs(page) };
  });
  assert.equal(result.started, 1);
  assert.deepEqual(result.saved, []);
});

test("after a failed save the next press is saved from the old position", async () => {
  const xs = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await page.evaluate(() => (window.fixtureFail = true));
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => (window.fixtureStarts || 0) >= 1);
    await settle(page);
    await page.evaluate(() => (window.fixtureFail = false));
    await page.keyboard.press("ArrowRight");
    await waitForCalls(page, "update");
    return savedXs(page);
  });
  assert.deepEqual(xs, [51]);
});

// A refused save is explained in Vietnamese ---------------------------------------------------------

const refuseWith = (page, code, message) =>
  page.evaluate(
    ([c, m]) => {
      window.fixtureFail = true;
      window.fixtureFailCode = c;
      window.fixtureFailMessage = m;
    },
    [code, message],
  );

const REFUSALS = [
  ["BAD_REQUEST", "Invalid request body", /chưa được cập nhật/],
  [
    "VALIDATION_ERROR",
    "playback layout w_pct must be between 2 and 200",
    /không chấp nhận thay đổi này/,
  ],
  ["SESSION_NOT_EDITABLE", "session is not editable", /không cho sửa phần này nữa/],
  ["INTERNAL_ERROR", "An unexpected error occurred", /Hệ thống đang bận/],
];

for (const [code, english, vietnamese] of REFUSALS) {
  test(`a save refused with ${code} is explained in Vietnamese, not with the server's English`, async () => {
    const shown = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
      await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
      await refuseWith(page, code, english);
      await page.keyboard.press("ArrowRight");
      const toast = page.locator(".action-toast[role=alert] span");
      await toast.waitFor();
      await page.waitForFunction(() =>
        document.querySelector(".stage-save-status")?.textContent?.includes("Chưa lưu được"),
      );
      return { toast: await toast.innerText(), saved: await savedXs(page) };
    });
    assert.match(shown.toast, /thất bại:/);
    assert.match(shown.toast, vietnamese);
    assert.ok(!shown.toast.includes(english), `the English text is shown: ${shown.toast}`);
    assert.deepEqual(shown.saved, []);
  });
}

// The host and the order card are saved with the session (PATCH of the stream).
const CARD = '[data-stage-object="order_tag"]';
const cardXs = async (page) =>
  (await calls(page, "stream")).map((c) => c.body.metadata.studio_layout.order_tag.x_pct);

const SESSION_REFUSALS = [
  ["BAD_REQUEST", "Invalid request body", /chưa được cập nhật/],
  [
    "VALIDATION_ERROR",
    "validation failed: studio_layout.order_tag.w_pct",
    /không chấp nhận thay đổi này/,
  ],
  ["INVALID_TRANSITION", "invalid status transition", /không cho sửa phần này nữa/],
  ["NOT_FOUND", "session not found", /Không tìm thấy mục này/],
  ["INTERNAL_ERROR", "An unexpected error occurred", /Hệ thống đang bận/],
];

for (const [code, english, vietnamese] of SESSION_REFUSALS) {
  test(`the order card refused with ${code} is explained in Vietnamese, not with the server's English`, async () => {
    const shown = await withEditor({}, {}, async (page) => {
      await page.locator(CARD).click();
      await refuseWith(page, code, english);
      await page.keyboard.press("ArrowRight");
      const toast = page.locator(".action-toast[role=alert] span");
      await toast.waitFor();
      await page.waitForFunction(() =>
        document.querySelector(".stage-save-status")?.textContent?.includes("Chưa lưu được"),
      );
      return { toast: await toast.innerText(), saved: await cardXs(page) };
    });
    assert.match(shown.toast, /thất bại:/);
    assert.match(shown.toast, vietnamese);
    assert.ok(!shown.toast.includes(english), `the English text is shown: ${shown.toast}`);
    assert.deepEqual(shown.saved, []);
  });
}

test("after a refused card save the next press is saved from where the card was", async () => {
  const xs = await withEditor({}, {}, async (page) => {
    await page.locator(CARD).click();
    await refuseWith(page, "VALIDATION_ERROR", "validation failed");
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() =>
      document.querySelector(".stage-save-status")?.textContent?.includes("Chưa lưu được"),
    );
    await page.evaluate(() => (window.fixtureFail = false));
    await page.keyboard.press("ArrowRight");
    await waitForCalls(page, "stream");
    await settle(page);
    return cardXs(page);
  });
  assert.equal(xs.length, 1);
  // The refused press changed nothing: the saved position is one step from the start, not two.
  const start = await withEditor({}, {}, async (page) => {
    await page.locator(CARD).click();
    await page.keyboard.press("ArrowRight");
    await waitForCalls(page, "stream");
    return (await cardXs(page))[0];
  });
  near(xs[0], start, 0.01, "one step from the start");
});

test("a refused card save with a code the layout save does not know keeps the server's own text", async () => {
  const toast = await withEditor({}, {}, async (page) => {
    await page.locator(CARD).click();
    await refuseWith(page, "SOMETHING_NEW", "Máy chủ đang bảo trì");
    await page.keyboard.press("ArrowRight");
    const alert = page.locator(".action-toast[role=alert] span");
    await alert.waitFor();
    return alert.innerText();
  });
  assert.match(toast, /Máy chủ đang bảo trì/);
});

test("a refusal with a code the asset actions do not know keeps the server's own text", async () => {
  const toast = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await refuseWith(page, "SOMETHING_NEW", "Máy chủ đang bảo trì");
    await page.keyboard.press("ArrowRight");
    const alert = page.locator(".action-toast[role=alert] span");
    await alert.waitFor();
    return alert.innerText();
  });
  assert.match(toast, /Máy chủ đang bảo trì/);
});

test("the status reads Đang lưu while saving and Đã lưu after", async () => {
  const seen = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await holdSaves(page);
    await page.keyboard.press("ArrowRight");
    await startedRequests(page, 1);
    const saving = await saveStatus(page);
    await releaseSaves(page);
    await page.waitForFunction(
      () => document.querySelector(".stage-save-status")?.textContent === "Đã lưu",
    );
    return saving;
  });
  assert.equal(seen, "Đang lưu…");
});

test("a picture snaps to the safe margin and shows the guide while dragged", async () => {
  const result = await withEditor(withSticker({ x: 50, y: 50 }), {}, async (page) => {
    const frame = await frameBox(page);
    const from = center(await objectBox(page, STICKER.id));
    // Left edge from 30% to about 5.8% of the frame: inside the snap distance of the 5% line.
    await mouseDrag(page, from, { x: from.x - frame.width * 0.242, y: from.y }, { release: false });
    const guides = await page
      .locator("[data-guide]")
      .evaluateAll((els) => els.map((e) => e.dataset.guide));
    await page.mouse.up();
    await waitForCalls(page, "update");
    return { guides, layout: (await lastUpdate(page)).layout };
  });
  assert.ok(result.guides.includes("x:5"), `guides ${result.guides}`);
  assert.equal(result.layout.x_pct, 25);
});

test("WYSIWYG: a cropped picture is drawn the same on the live page", async () => {
  const crop = { left_pct: 25, top_pct: 0, right_pct: 0, bottom_pct: 20 };
  const layout = { kind: "image", x_pct: 50, y_pct: 40, w_pct: 40, rotation_deg: 0, z: 41, crop };
  const editor = await withEditor(
    {
      stickers: [{ id: "att-s1", artifact: "m1", kind: "image", x: 50, y: 40, w: 40, z: 41, crop }],
      urls: { m1: GREEN },
    },
    {},
    (page) => editorShot(page, "crop-portrait"),
  );
  const live = await liveShot(
    "portrait",
    [
      {
        attachment_id: "att-s1",
        role: "overlay",
        sort_order: 0,
        type: "image",
        url: GREEN,
        playback: { layout },
      },
    ],
    "crop-portrait",
  );
  const e = greenBox(editor);
  const l = greenBox(live);
  // Visible part: 40% wide, shape 2 * 0.75 / 0.8 = 1.875, so 40 * (9/16) / 1.875 = 12% tall.
  for (const [box, label] of [
    [e, "editor"],
    [l, "live"],
  ]) {
    near(box.w, 40, 0.8, `${label} width`);
    near(box.h, 12, 0.6, `${label} height`);
    near(box.cx, 50, 0.6, `${label} cx`);
    near(box.cy, 40, 0.6, `${label} cy`);
  }
});

// Phone -------------------------------------------------------------------------------------------

test("two fingers pinch the selected picture bigger on a phone", async () => {
  const width = await withEditor(
    withSticker({ x: 50, y: 50 }),
    { width: 390, height: 844, touch: true },
    async (page, context) => {
      await page.locator(`[data-stage-object="${STICKER.id}"]`).tap();
      const c = center(await objectBox(page, STICKER.id));
      const client = await context.newCDPSession(page);
      const send = (type, points) =>
        client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      const pts = (d) => [
        { x: c.x - d, y: c.y, id: 1 },
        { x: c.x + d, y: c.y, id: 2 },
      ];
      await send("touchStart", pts(20));
      for (let d = 22; d <= 40; d += 2) await send("touchMove", pts(d));
      await send("touchEnd", []);
      await waitForCalls(page, "update");
      return (await lastUpdate(page)).layout.w_pct;
    },
  );
  near(width, 80, 4, "pinched width");
});

test("every new button of the editor is at least 44px on a phone", async () => {
  const small = await withEditor(
    { ...withSticker(), background: {} },
    { width: 390, height: 844, touch: true },
    async (page) => {
      await page.locator(`[data-stage-object="${STICKER.id}"]`).tap();
      const shot = await page.locator(".session-object-editor").screenshot();
      fs.writeFileSync(path.join(ARTIFACTS, "phone-picture-selected.png"), shot);
      return page.evaluate(() =>
        [...document.querySelectorAll(".session-object-editor button, .stage-precise summary")]
          .filter((el) => el.getBoundingClientRect().width > 0)
          .filter(
            (el) =>
              el.getBoundingClientRect().height < 43.5 || el.getBoundingClientRect().width < 43.5,
          )
          .map((el) => el.textContent.trim()),
      );
    },
  );
  assert.deepEqual(small, []);
});

test("screenshots of the desktop editor for the record", async () => {
  await withEditor({ ...withSticker(), background: {}, urls: { m1: SPLIT } }, {}, async (page) => {
    await page.locator(".stage-toolbar-objects").getByRole("button", { name: "Ảnh nền" }).click();
    fs.writeFileSync(
      path.join(ARTIFACTS, "desktop-background-selected.png"),
      await page.locator(".session-object-editor").screenshot(),
    );
    await page.locator(`[data-stage-object="${STICKER.id}"]`).click();
    await button(page, /^Cắt ảnh:/).click();
    fs.writeFileSync(
      path.join(ARTIFACTS, "desktop-crop-mode.png"),
      await page.locator(".session-object-editor").screenshot(),
    );
  });
});
