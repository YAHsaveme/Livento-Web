// Visual + DOM check of the order-code tag on the real studio-layout page (A3).
// The page is mounted for real (vite dev server, own port) with a fake manifest and a fake
// /overlay route answering A01 -> B02 -> null; LiveKit itself is not reachable, so a fake avatar
// element is injected and the "preparing" status cover is hidden (it never shows in a recording).
// Run: node tools/test-order-code-tag.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_ORDER_CODE_TAG_PORT || "46280";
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

const MANIFEST_PATH = "/api/v1/studio-layout/fake-manifest";
const OVERLAY_ID = "fake-overlay";
const OVERLAY_PATH = `/api/v1/studio-layout/${OVERLAY_ID}/overlay`;
const PAGE_URL = `${origin}/studio-layout.html#${new URLSearchParams({
  url: "ws://127.0.0.1:1",
  token: "fixture",
  manifest: MANIFEST_PATH,
})}`;
const SIZES = [
  { name: "portrait", format: "portrait", width: 1080, height: 1920 },
  { name: "landscape", format: "landscape", width: 1920, height: 1080 },
  { name: "square", format: "square", width: 1080, height: 1080 },
];
// Portrait face is measured on the real 9:16 live: hair at ~0-8%, chin ~35%, collar from ~36%.
// Landscape and square keep the earlier unmeasured assumption (face in the centre, y 32%-55%).
const AVATAR_FACE = { x0: 0.36, x1: 0.64, y0: 0.32, y1: 0.55 };
const PORTRAIT_FACE = { x0: 0.36, x1: 0.64, y0: 0.0, y1: 0.36 };
// Portrait tag band: below the chin, above Facebook's comment list (left, from ~57%).
const PORTRAIT_BAND = { top: 0.4, bottom: 0.56 };
// Console noise that comes from LiveKit being unreachable in this fixture, not from the page code.
const IGNORED_CONSOLE = /WebSocket|ws:\/\/|livekit|ERR_UNSAFE_PORT|ERR_CONNECTION_REFUSED/i;

const answer = { kind: "code", code: "A01" };
let overlayCalls = 0;
const manifestFor = (size, extra) => ({
  stream_session_id: "s-1",
  title: "Phiên livestream thử",
  canvas_format: size.format,
  cast: [{ ai_host_id: "h-1", role: "primary", position: 0 }],
  ...extra,
});

async function open(size, extra) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !IGNORED_CONSOLE.test(m.text())) consoleErrors.push(m.text());
  });
  await context.route(`**${MANIFEST_PATH}`, (r) =>
    r.fulfill({
      json: { success: true, data: manifestFor(size, extra), request_id: "x" },
      headers: { "cache-control": "no-store" },
    }),
  );
  await context.route(`**${OVERLAY_PATH}`, async (r) => {
    overlayCalls += 1;
    assert.equal(new URL(r.request().url()).origin, origin, "overlay uses the manifest origin");
    if (answer.kind === "hang") return; // never answered: the page must time the poll out itself
    if (answer.kind === "500") return r.fulfill({ status: 500, body: "boom: internal error" });
    r.fulfill({
      json: { v: 1, code: answer.kind === "null" ? null : answer.code, seq: overlayCalls },
      headers: { "cache-control": "no-store" },
    });
  });
  await page.goto(PAGE_URL);
  await page.addStyleTag({ content: ".livento-output-status{display:none!important}" });
  await page.locator(".livento-output-cast").waitFor();
  await page.evaluate(() => {
    const avatar = document.createElement("div");
    avatar.className = "livento-output-participant-video";
    avatar.style.background = "linear-gradient(180deg,#8d6e63,#3e2723)";
    document.querySelector(".livento-output-cast").appendChild(avatar);
  });
  return { context, page, pageErrors, consoleErrors };
}

const tag = (page) => page.locator(".livento-order-tag");
const shown = (page, code, timeout = 8000) =>
  page.waitForFunction(
    (c) => {
      const el = document.querySelector(".livento-order-tag");
      return (
        el?.getAttribute("data-state") === "visible" &&
        el.querySelector(".livento-order-tag-code")?.textContent === c &&
        getComputedStyle(el).opacity === "1"
      );
    },
    code,
    { timeout },
  );
const hidden = (page, timeout = 8000) =>
  page.waitForFunction(
    () => {
      const el = document.querySelector(".livento-order-tag");
      return el?.getAttribute("data-state") === "hidden" && getComputedStyle(el).opacity === "0";
    },
    undefined,
    { timeout },
  );

async function geometry(page, size) {
  const m = await page.evaluate(() => {
    const el = document.querySelector(".livento-order-tag");
    const r = el.getBoundingClientRect();
    const px = (sel) => parseFloat(getComputedStyle(el.querySelector(sel)).fontSize);
    const lum = (rgb) => {
      const [R, G, B] = rgb
        .match(/\d+/g)
        .slice(0, 3)
        .map((v) => {
          const c = Number(v) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    };
    const bg = lum(getComputedStyle(el).backgroundColor);
    const contrast = (sel) => {
      const fg = lum(getComputedStyle(el.querySelector(sel)).color);
      return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    };
    return {
      box: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
      codePx: px(".livento-order-tag-code"),
      lines: el.children.length,
      contrasts: [
        ".livento-order-tag-kicker",
        ".livento-order-tag-code",
        ".livento-order-tag-hint",
      ].map(contrast),
      overflowsX: document.documentElement.scrollWidth > innerWidth,
    };
  });
  const { box } = m;
  const label = size.name;
  const portrait = size.format === "portrait";
  const minTop = portrait ? PORTRAIT_BAND.top : 0.12 - 0.002;
  const maxBottom = portrait ? PORTRAIT_BAND.bottom : 0.4;
  assert.ok(box.top / size.height >= minTop, `${label}: tag top ${box.top / size.height}`);
  assert.ok(
    box.bottom / size.height <= maxBottom,
    `${label}: tag bottom ${box.bottom / size.height}`,
  );
  assert.ok(box.left / size.width >= 0.05, `${label}: left margin ${box.left / size.width}`);
  assert.ok(1 - box.right / size.width >= 0.05, `${label}: right margin`);
  assert.ok(Math.abs((box.left + box.right) / 2 - size.width / 2) <= 2, `${label}: centred`);
  assert.ok(m.codePx / size.height >= 0.042, `${label}: code size ${m.codePx / size.height}`);
  assert.ok(m.lines <= 3, `${label}: ${m.lines} lines`);
  m.contrasts.forEach((c) => assert.ok(c >= 7, `${label}: contrast ${c}`));
  const f = portrait ? PORTRAIT_FACE : AVATAR_FACE;
  const face = {
    left: f.x0 * size.width,
    right: f.x1 * size.width,
    top: f.y0 * size.height,
    bottom: f.y1 * size.height,
  };
  const overlap =
    box.left < face.right &&
    box.right > face.left &&
    box.top < face.bottom &&
    box.bottom > face.top;
  assert.equal(overlap, false, `${label}: tag ${JSON.stringify(box)} overlaps avatar face`);
  assert.equal(m.overflowsX, false, `${label}: horizontal overflow`);
  return m;
}

async function noErrorText(page, label) {
  const text = await page.evaluate(() => document.body.innerText);
  assert.doesNotMatch(
    text,
    /lỗi|error|boom|500|fail|không thể|thất bại/i,
    `${label}: error text on frame`,
  );
}

(async () => {
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw Error(log);
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const output = path.join(cwd, "test-results/order-code-tag");
    fs.mkdirSync(output, { recursive: true });
    const minimalOn = { minimal: true, overlay_token: OVERLAY_ID };

    // Minimal mode: A01 -> B02 -> null at every aspect ratio, geometry + screenshots.
    for (const size of SIZES) {
      Object.assign(answer, { kind: "code", code: "A01" });
      const { context, page, pageErrors, consoleErrors } = await open(size, minimalOn);
      assert.equal(await page.locator(".livento-output-title, .livento-output-live").count(), 0);
      assert.equal(await page.locator(".livento-output-brand-background").count(), 0);
      await shown(page, "A01");
      const t = tag(page);
      assert.equal(
        (await t.innerText()).replace(/\s+/g, " ").trim(),
        "CHỐT ĐƠN A01 Bình luận: Chốt A01 + số lượng",
      );
      await geometry(page, size);
      await page.screenshot({
        path: path.join(output, `${size.name}-${size.width}x${size.height}-A01.png`),
      });

      answer.code = "B02";
      await shown(page, "B02");
      assert.match(await t.innerText(), /Chốt B02 \+ số lượng/);
      await geometry(page, size);

      answer.kind = "null";
      await hidden(page);
      assert.equal(await t.innerText(), "", `${size.name}: hidden tag keeps no text`);
      await noErrorText(page, size.name);
      assert.deepEqual([pageErrors, consoleErrors], [[], []], `${size.name}: console clean`);
      await context.close();
    }

    // Avatar is full-bleed in minimal mode (covers the whole frame).
    {
      const size = SIZES[0];
      const { context, page } = await open(size, { minimal: true, overlay_token: "" });
      const box = await page.locator(".livento-output-participant-video").boundingBox();
      assert.deepEqual(
        [box.x, box.y, box.width, box.height],
        [0, 0, size.width, size.height],
        "minimal avatar full-bleed",
      );
      assert.equal(await tag(page).count(), 0, "no tag without an overlay token");
      await context.close();
    }

    // Failing poll (500): keep the last code up to 10s, then hide, never print an error, recover.
    {
      const size = SIZES[0];
      Object.assign(answer, { kind: "code", code: "A01" });
      const { context, page, pageErrors, consoleErrors } = await open(size, minimalOn);
      await shown(page, "A01");
      answer.kind = "500";
      const failedAt = Date.now();
      await page.waitForTimeout(5000);
      assert.equal(await tag(page).getAttribute("data-state"), "visible", "held while polls fail");
      await noErrorText(page, "500 hold");
      await hidden(page, 9000);
      const heldMs = Date.now() - failedAt;
      assert.ok(heldMs >= 7500 && heldMs <= 12500, `hidden after ${heldMs}ms of failures`);
      await noErrorText(page, "500 hidden");
      await page.screenshot({ path: path.join(output, "portrait-1080x1920-poll-500-hidden.png") });
      answer.kind = "code";
      await shown(page, "A01");
      assert.deepEqual(pageErrors, [], "no uncaught page errors on failing polls");
      assert.deepEqual(
        consoleErrors.filter((e) => !/Failed to load resource/.test(e)),
        [],
      );
      await context.close();
    }

    // Poll that never answers (timeout): same behaviour as errors.
    {
      const size = SIZES[1];
      Object.assign(answer, { kind: "code", code: "B02" });
      const { context, page, pageErrors } = await open(size, minimalOn);
      await shown(page, "B02");
      answer.kind = "hang";
      const hangAt = Date.now();
      await hidden(page, 14000);
      const heldMs = Date.now() - hangAt;
      assert.ok(heldMs >= 7500 && heldMs <= 13500, `hidden after ${heldMs}ms of timeouts`);
      await noErrorText(page, "timeout");
      // The API answers again after several timed-out polls: the tag must come back.
      answer.kind = "code";
      await shown(page, "B02", 15000); // next poll is up to 5s away after a 4s timeout
      assert.deepEqual(pageErrors, []);
      await context.close();
    }

    // Not minimal (background/chroma layout): title + LIVE + brand background stay, and the tag shows on top.
    for (const size of SIZES.slice(0, 2)) {
      Object.assign(answer, { kind: "code", code: "A01" });
      const { context, page } = await open(size, { overlay_token: OVERLAY_ID });
      await page.locator(".livento-output-title").waitFor();
      assert.match(await page.locator(".livento-output-title").innerText(), /Phiên livestream thử/);
      assert.equal(await page.locator(".livento-output-live").count(), 1);
      assert.equal(await page.locator(".livento-output-brand-background").count(), 1);
      await shown(page, "A01");
      await geometry(page, size);
      answer.kind = "null";
      await hidden(page);
      await context.close();
    }

    // Not minimal and no overlay token: no tag, no overlay polling.
    for (const size of SIZES.slice(0, 2)) {
      Object.assign(answer, { kind: "code", code: "A01" });
      const before = overlayCalls;
      const { context, page } = await open(size, { overlay_token: "" });
      await page.locator(".livento-output-title").waitFor();
      assert.equal(await tag(page).count(), 0);
      await page.waitForTimeout(2500);
      assert.equal(overlayCalls, before, "no overlay token never polls /overlay");
      await context.close();
    }
    console.log("order code tag visual checks passed");
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  console.error("vite log:", log.slice(-2000));
  process.exitCode = 1;
  server.kill();
});
