// Visual + DOM check of the client-side chroma key on the real studio-layout page.
// The page is mounted for real (vite dev server, own port) with a fake manifest; LiveKit itself is
// not reachable, so a fake avatar <video> (canvas.captureStream, lime background) is injected.
// WebGL runs on SwiftShader so no GPU is needed.
// Run: node tools/test-chroma-key.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_CHROMA_KEY_PORT || "46290";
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
const PAGE_URL = `${origin}/studio-layout.html#${new URLSearchParams({
  url: "ws://127.0.0.1:1",
  token: "fixture",
  manifest: MANIFEST_PATH,
})}`;
const SIZE = { width: 1080, height: 1920 };
const VIDEO = { width: 987, height: 1594 };
const KEY = "#04FB04";
const OVERLAY_ID = "fake-overlay";
// Console noise that comes from LiveKit being unreachable in this fixture, not from the page code.
const IGNORED_CONSOLE = /WebSocket|ws:\/\/|livekit|ERR_UNSAFE_PORT|ERR_CONNECTION_REFUSED/i;

async function open(extraManifest, { noWebGL = false, overlayCode = null } = {}) {
  const context = await browser.newContext({ viewport: SIZE });
  if (overlayCode) {
    await context.route(`**/api/v1/studio-layout/${OVERLAY_ID}/overlay`, (r) =>
      r.fulfill({
        json: { v: 1, code: overlayCode, seq: 1 },
        headers: { "cache-control": "no-store" },
      }),
    );
  }
  if (noWebGL) {
    await context.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (type === "webgl" || type === "webgl2") return null;
        return original.call(this, type, ...rest);
      };
    });
  }
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const warnings = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !IGNORED_CONSOLE.test(m.text())) consoleErrors.push(m.text());
    if (m.type() === "warning" && /chroma key/.test(m.text())) warnings.push(m.text());
  });
  await context.route(`**${MANIFEST_PATH}`, (r) =>
    r.fulfill({
      json: {
        success: true,
        data: {
          stream_session_id: "s-1",
          title: "Phiên livestream thử",
          canvas_format: "portrait",
          cast: [{ ai_host_id: "h-1", role: "primary", position: 0 }],
          ...extraManifest,
        },
        request_id: "x",
      },
      headers: { "cache-control": "no-store" },
    }),
  );
  await page.goto(PAGE_URL);
  await page.addStyleTag({ content: ".livento-output-status{display:none!important}" });
  await page.locator(".livento-output-cast").waitFor();
  return { context, page, pageErrors, consoleErrors, warnings };
}

// A lime-green portrait "avatar" with a skin-tone block, streamed as a real video track.
function injectFakeAvatar(page, video) {
  return page.evaluate(async (v) => {
    const source = document.createElement("canvas");
    source.width = v.width;
    source.height = v.height;
    const ctx = source.getContext("2d");
    let tick = 0;
    const paint = () => {
      ctx.fillStyle = "#04fb04";
      ctx.fillRect(0, 0, v.width, v.height);
      ctx.fillStyle = "rgb(200,140,110)";
      ctx.fillRect(300, 400, 390, 800);
      ctx.fillStyle = "rgb(30,30,200)";
      ctx.fillRect(320 + (tick++ % 20), 420, 20, 20);
    };
    paint();
    setInterval(paint, 66);
    const element = document.createElement("video");
    element.className = "livento-output-participant-video";
    element.muted = true;
    element.autoplay = true;
    element.playsInline = true;
    element.srcObject = source.captureStream(15);
    document.querySelector(".livento-output-cast").appendChild(element);
    await element.play();
  }, video);
}

// Decodes a PNG screenshot inside the page and returns the RGBA of the requested points.
function samplePixels(page, png, points) {
  return page.evaluate(
    async ({ b64, points }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const surface = document.createElement("canvas");
      surface.width = image.naturalWidth;
      surface.height = image.naturalHeight;
      const ctx = surface.getContext("2d");
      ctx.drawImage(image, 0, 0);
      return points.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
    },
    { b64: png.toString("base64"), points },
  );
}

const isLime = ([r, g, b]) => g > 200 && r < 80 && b < 80;
const near = (a, b, tol) => a.every((value, i) => Math.abs(value - b[i]) <= tol);

async function checkRendererPixels(page) {
  const result = await page.evaluate(async () => {
    const { createChromaRenderer, parseChromaConfig } = await import("/src/chromaKey.ts");
    const source = document.createElement("canvas");
    source.width = 200;
    source.height = 300;
    const ctx = source.getContext("2d");
    ctx.fillStyle = "#04fb04";
    ctx.fillRect(0, 0, 200, 300);
    ctx.fillStyle = "rgb(200,140,110)";
    ctx.fillRect(60, 100, 80, 100);
    // Green-dominant yellow: must keep its alpha but lose the spill.
    ctx.fillStyle = "rgb(200,230,120)";
    ctx.fillRect(60, 220, 80, 40);
    const target = document.createElement("canvas");
    const renderer = createChromaRenderer(target);
    if (!renderer) return null;
    const config = parseChromaConfig({ key: "#04FB04" });
    renderer.render(source, config);
    // Read back in the same task: the drawing buffer is not preserved after compositing.
    const readback = document.createElement("canvas");
    readback.width = target.width;
    readback.height = target.height;
    const rctx = readback.getContext("2d");
    rctx.drawImage(target, 0, 0);
    const px = (x, y) => Array.from(rctx.getImageData(x, y, 1, 1).data);
    const out = {
      size: [target.width, target.height],
      corner: px(2, 2),
      skin: px(100, 150),
      spill: px(100, 240),
    };
    renderer.dispose();
    return out;
  });
  assert.ok(result, "renderer must be created with SwiftShader WebGL");
  assert.deepEqual(result.size, [200, 300], "canvas follows the source aspect");
  assert.equal(result.corner[3], 0, `corner must be fully transparent: ${result.corner}`);
  assert.equal(result.skin[3], 255, `skin pixel must stay opaque: ${result.skin}`);
  assert.ok(near(result.skin.slice(0, 3), [200, 140, 110], 3), `skin colour kept: ${result.skin}`);
  assert.equal(result.spill[3], 255, `spill pixel must stay opaque: ${result.spill}`);
  assert.ok(result.spill[1] < 230 - 10, `green spill removed: ${result.spill}`);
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
    browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
    const output = path.join(cwd, "test-results/chroma-key");
    fs.mkdirSync(output, { recursive: true });

    // 1. The real renderer: key colour -> alpha 0, other colours opaque, spill removed.
    {
      const { context, page } = await open({ chroma: { key: KEY } });
      await checkRendererPixels(page);
      await context.close();
    }

    // 2. Full page: keyed canvas over the brand background, raw video hidden but still playing.
    {
      const { context, page, pageErrors, consoleErrors, warnings } = await open({
        chroma: { key: KEY },
      });
      await injectFakeAvatar(page, VIDEO);
      await page
        .locator('.livento-output-cast[data-chroma-state="ready"]')
        .waitFor({ timeout: 15000 });
      await page.locator(".livento-output-stage.is-chroma").waitFor();
      const state = await page.evaluate(() => {
        const cast = document.querySelector(".livento-output-cast");
        const video = cast.querySelector("video.livento-output-participant-video");
        const canvas = cast.querySelector("canvas.livento-output-chroma-avatar");
        const rect = canvas.getBoundingClientRect();
        const t0 = video.currentTime;
        return {
          videoOpacity: getComputedStyle(video).opacity,
          videoDisplay: getComputedStyle(video).display,
          videoPaused: video.paused,
          videoReady: video.readyState,
          t0,
          castZ: getComputedStyle(cast).zIndex,
          canvasParentIsCast: canvas.parentElement === cast,
          canvas: [rect.left, rect.top, rect.width, rect.height],
          internal: [canvas.width, canvas.height],
          counted: document.querySelectorAll(".livento-output-participant-video").length,
        };
      });
      assert.equal(state.videoOpacity, "0", "raw video is invisible");
      assert.notEqual(state.videoDisplay, "none", "raw video must not be display:none");
      assert.equal(state.videoPaused, false, "raw video keeps playing");
      assert.ok(state.videoReady >= 2, "raw video keeps decoding");
      assert.equal(state.castZ, "30", "keyed canvas keeps the cast z-order (default avatar z)");
      assert.ok(state.canvasParentIsCast, "canvas lives inside .livento-output-cast");
      assert.equal(state.counted, 1, "participant video is still counted");
      const [left, top, width, height] = state.canvas;
      assert.ok(Math.abs(width - 0.62 * SIZE.width) <= 1, `width 62%: ${width}`);
      assert.ok(Math.abs(height / width - VIDEO.height / VIDEO.width) <= 0.002, "aspect kept");
      assert.ok(Math.abs(left + width / 2 - SIZE.width / 2) <= 1, "centred");
      assert.ok(Math.abs(top + height - SIZE.height) <= 1, "bottom-anchored");
      assert.ok(Math.max(...state.internal) <= 1280, `internal capped: ${state.internal}`);
      await page.waitForTimeout(600);
      const t1 = await page.evaluate(
        () => document.querySelector("video.livento-output-participant-video").currentTime,
      );
      assert.ok(t1 > state.t0, "raw video time advances");

      const png = await page.screenshot({
        path: path.join(output, "portrait-1080x1920-keyed.png"),
      });
      const x0 = left + width / 2;
      const [cornerOfAvatar, skin] = await samplePixels(page, png, [
        [Math.round(left + 8), Math.round(top + 8)],
        [Math.round(x0), Math.round(top + height * (800 / VIDEO.height))],
      ]);
      assert.equal(isLime(cornerOfAvatar), false, `green removed: ${cornerOfAvatar}`);
      assert.ok(near(skin.slice(0, 3), [200, 140, 110], 6), `skin visible: ${skin}`);
      assert.deepEqual([pageErrors, consoleErrors, warnings], [[], [], []], "console clean");
      await context.close();
    }

    // 2b. Keyed avatar + order-code card: the card sits in the 34%-47% band and stays clear of the
    // avatar canvas. The canvas has empty (transparent) headroom above the head, so the card may reach
    // into the top of the canvas but never into its top 15% minus a 1%-of-frame margin.
    {
      const { context, page, pageErrors, consoleErrors } = await open(
        { chroma: { key: KEY }, overlay_token: OVERLAY_ID },
        { overlayCode: "A01" },
      );
      await injectFakeAvatar(page, VIDEO);
      await page
        .locator('.livento-output-cast[data-chroma-state="ready"]')
        .waitFor({ timeout: 15000 });
      await page.waitForFunction(
        () => {
          const el = document.querySelector(".livento-order-tag");
          return (
            el?.getAttribute("data-state") === "visible" && getComputedStyle(el).opacity === "1"
          );
        },
        undefined,
        { timeout: 10000 },
      );
      const geometry = await page.evaluate(() => {
        const box = (selector) => {
          const r = document.querySelector(selector).getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, height: r.height };
        };
        return {
          tag: box(".livento-order-tag"),
          avatar: box("canvas.livento-output-chroma-avatar"),
        };
      });
      const margin = 0.01 * SIZE.height;
      const headroomEnd = geometry.avatar.top + 0.15 * geometry.avatar.height;
      assert.ok(
        Math.abs(geometry.tag.top / SIZE.height - 0.34) <= 0.002,
        `card top at 34%: ${geometry.tag.top / SIZE.height}`,
      );
      assert.ok(
        geometry.tag.bottom / SIZE.height <= 0.47,
        `card ends by 47%: ${geometry.tag.bottom / SIZE.height}`,
      );
      assert.ok(
        geometry.tag.bottom <= headroomEnd - margin,
        `card bottom ${geometry.tag.bottom} must stay above avatar canvas top 15% (${headroomEnd}) minus margin`,
      );
      await page.screenshot({ path: path.join(output, "portrait-1080x1920-keyed-order-tag.png") });
      assert.deepEqual([pageErrors, consoleErrors], [[], []], "console clean");
      await context.close();
    }

    // 3. Fail-open: no WebGL -> raw video stays visible, one warning, nothing thrown.
    {
      const { context, page, pageErrors, warnings } = await open(
        { chroma: { key: KEY } },
        { noWebGL: true },
      );
      await injectFakeAvatar(page, VIDEO);
      await page
        .locator('.livento-output-cast[data-chroma-state="failed"]')
        .waitFor({ timeout: 15000 });
      const state = await page.evaluate(() => ({
        isChroma: document.querySelector(".livento-output-stage").classList.contains("is-chroma"),
        canvases: document.querySelectorAll("canvas").length,
        opacity: getComputedStyle(document.querySelector("video.livento-output-participant-video"))
          .opacity,
      }));
      assert.deepEqual(state, { isChroma: false, canvases: 0, opacity: "1" });
      assert.equal(warnings.length, 1, `exactly one warning: ${warnings}`);
      assert.deepEqual(pageErrors, []);
      await context.close();
    }

    // 4. No chroma / invalid key / minimal: exactly today's behaviour (raw video, no canvas).
    for (const [label, extra] of [
      ["absent", {}],
      ["invalid key", { chroma: { key: "lime" } }],
      ["minimal", { minimal: true, chroma: { key: KEY } }],
    ]) {
      const { context, page } = await open(extra);
      await injectFakeAvatar(page, VIDEO);
      await page.waitForTimeout(1200);
      const state = await page.evaluate(() => ({
        isChroma: document.querySelector(".livento-output-stage").classList.contains("is-chroma"),
        canvases: document.querySelectorAll("canvas").length,
        chromaState: document.querySelector(".livento-output-cast").dataset.chromaState ?? null,
        opacity: getComputedStyle(document.querySelector("video.livento-output-participant-video"))
          .opacity,
      }));
      assert.deepEqual(
        state,
        { isChroma: false, canvases: 0, chromaState: null, opacity: "1" },
        label,
      );
      await context.close();
    }
    console.log("chroma key visual checks passed");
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
