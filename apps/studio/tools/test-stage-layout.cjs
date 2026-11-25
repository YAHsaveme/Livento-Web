// Browser check of the shared stage layout on the real studio-layout page: placed overlays, the
// keyed avatar and the order-code card land where the manifest's % layout says, and without a
// layout nothing moves. The page is mounted for real (vite dev server, own port) with a fake
// manifest; LiveKit is unreachable, so a fake avatar <video> is injected for the keyed cases.
// Run: node tools/test-stage-layout.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { after, before, test } = require("node:test");
const { chromium } = require("playwright");

const cwd = path.resolve(__dirname, "..");
const port = process.env.LIVENTO_STAGE_LAYOUT_PORT || "46300";
const origin = `http://127.0.0.1:${port}`;
const MANIFEST_PATH = "/api/v1/studio-layout/fake-manifest";
const OVERLAY_ID = "fake-overlay";
const PAGE_URL = `${origin}/studio-layout.html#${new URLSearchParams({
  url: "ws://127.0.0.1:1",
  token: "fixture",
  manifest: MANIFEST_PATH,
})}`;
const PORTRAIT = { width: 1080, height: 1920 };
const VIDEO = { width: 987, height: 1594 };
const KEY = "#04FB04";
const svg = (width, height, fill) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${fill}"/></svg>`;

let server;
let browser;
let log = "";

before(async () => {
  server = spawn(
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
  server.stdout.on("data", (x) => (log += x));
  server.stderr.on("data", (x) => (log += x));
  for (let i = 0; i < 200; i++) {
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
});

after(async () => {
  await browser?.close();
  server?.kill();
});

const overlayAsset = (id, url, layout) => ({
  attachment_id: id,
  role: "overlay",
  sort_order: 0,
  type: "image",
  url,
  playback: layout === undefined ? {} : { layout },
});

async function open({ viewport = PORTRAIT, manifest = {}, code = null } = {}) {
  const context = await browser.newContext({ viewport });
  await context.route(`**${MANIFEST_PATH}`, (r) =>
    r.fulfill({
      json: {
        success: true,
        data: {
          stream_session_id: "s-1",
          title: "Phiên livestream thử",
          canvas_format: "portrait",
          cast: [{ ai_host_id: "h-1", role: "primary", position: 0 }],
          ...manifest,
        },
        request_id: "x",
      },
    }),
  );
  await context.route(`**/api/v1/studio-layout/${OVERLAY_ID}/overlay`, (r) =>
    r.fulfill({ json: { v: 1, code, seq: 1 } }),
  );
  await context.route("**/__wide.svg", (r) =>
    r.fulfill({ contentType: "image/svg+xml", body: svg(200, 100, "#c0392b") }),
  );
  await context.route("**/__tall.svg", (r) =>
    r.fulfill({ contentType: "image/svg+xml", body: svg(100, 200, "#2471a3") }),
  );
  const page = await context.newPage();
  await page.goto(PAGE_URL);
  await page.addStyleTag({ content: ".livento-output-status{display:none!important}" });
  await page.locator(".livento-output-cast").waitFor();
  return { context, page };
}

// Runs fn against a fresh page and always closes it, so one test never leaks a context.
async function withPage(options, fn) {
  const { context, page } = await open(options);
  try {
    return await fn(page);
  } finally {
    await context.close();
  }
}

const imagesLoaded = (page) =>
  page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));

const rectOf = (page, selector) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selector);

const centerOf = (rect) => [
  Math.round(rect.x + rect.width / 2),
  Math.round(rect.y + rect.height / 2),
];

async function placedOverlayRect(layout, url = "/__wide.svg") {
  const manifest = { assets: [overlayAsset("o-1", url, layout)] };
  return withPage({ manifest }, async (page) => {
    await imagesLoaded(page);
    return rectOf(page, ".livento-stage-object");
  });
}

// A lime portrait "avatar" streamed as a real video track; resolves once the keyed canvas drew.
async function keyedAvatarRect(manifestLayout) {
  const manifest = { chroma: { key: KEY }, layout: manifestLayout };
  return withPage({ manifest }, async (page) => {
    await injectFakeAvatar(page);
    await page
      .locator('.livento-output-cast[data-chroma-state="ready"]')
      .waitFor({ timeout: 15000 });
    return rectOf(page, "canvas.livento-output-chroma-avatar");
  });
}

function injectFakeAvatar(page, sid = "TR_FIXTURE") {
  return page.evaluate(
    async ({ v, sid }) => {
      const { attachTrackElement } = await import("/src/layoutTrackElements.ts");
      const source = document.createElement("canvas");
      source.width = v.width;
      source.height = v.height;
      const ctx = source.getContext("2d");
      const paint = () => {
        ctx.fillStyle = "#04fb04";
        ctx.fillRect(0, 0, v.width, v.height);
        ctx.fillStyle = "rgb(200,140,110)";
        ctx.fillRect(300, 400, 390, 800);
      };
      paint();
      setInterval(paint, 66);
      const element = document.createElement("video");
      element.muted = true;
      element.srcObject = source.captureStream(15);
      attachTrackElement({ kind: "video", attach: () => element }, sid, "avatar", 0, {
        video: document.querySelector(".livento-output-cast"),
        audio: null,
      });
      await element.play();
    },
    { v: VIDEO, sid },
  );
}

const tagSettled = (page) =>
  page.waitForFunction(() => {
    const el = document.querySelector(".livento-order-tag");
    return el?.getAttribute("data-state") === "visible" && el.getAnimations().length === 0;
  });

async function orderTag(layout, viewport = PORTRAIT) {
  const manifest = { overlay_token: OVERLAY_ID, layout: { order_tag: layout } };
  return withPage({ manifest, code: "A01", viewport }, async (page) => {
    await tagSettled(page);
    return page.evaluate(() => {
      const el = document.querySelector(".livento-order-tag");
      const r = el.getBoundingClientRect();
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return {
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        rotation: Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI),
        zIndex: getComputedStyle(el).zIndex,
      };
    });
  });
}

// Placed overlays -----------------------------------------------------------------------------

test("centres a placed overlay on x_pct / y_pct", async () => {
  const rect = await placedOverlayRect({ x_pct: 25, y_pct: 70, w_pct: 40 });
  assert.deepEqual(centerOf(rect), [270, 1344]);
});

test("sizes a placed overlay by w_pct of the frame width", async () => {
  const rect = await placedOverlayRect({ x_pct: 50, y_pct: 50, w_pct: 40 });
  assert.equal(Math.round(rect.width), 432);
});

test("keeps the overlay image aspect ratio when placed", async () => {
  const rect = await placedOverlayRect({ x_pct: 50, y_pct: 50, w_pct: 40 });
  assert.equal(Math.round(rect.height), 216);
});

test("a 90 degree rotation swaps the overlay's bounding box", async () => {
  const rect = await placedOverlayRect({ x_pct: 50, y_pct: 50, w_pct: 40, rotation_deg: 90 });
  assert.equal(Math.round(rect.width), 216);
});

test("a rotated overlay stays centred on its point", async () => {
  const rect = await placedOverlayRect({ x_pct: 50, y_pct: 50, w_pct: 40, rotation_deg: 90 });
  assert.deepEqual(centerOf(rect), [540, 960]);
});

test("an overlay may sit partly outside the frame", async () => {
  const rect = await placedOverlayRect({ x_pct: 110, y_pct: 50, w_pct: 40 });
  assert.equal(Math.round(rect.x), 1188 - 216);
});

test("an overlay without a layout still covers the whole frame", async () => {
  const manifest = { assets: [overlayAsset("o-1", "/__wide.svg")] };
  const rect = await withPage({ manifest }, async (page) => {
    await imagesLoaded(page);
    return rectOf(page, "img.livento-output-overlay");
  });
  assert.deepEqual(rect, { x: 0, y: 0, width: 1080, height: 1920 });
});

test("an overlay with an unusable layout falls back to the whole frame", async () => {
  const manifest = { assets: [overlayAsset("o-1", "/__wide.svg", { x_pct: "50", w_pct: 40 })] };
  const count = await withPage({ manifest }, (page) =>
    page.locator("img.livento-output-overlay").count(),
  );
  assert.equal(count, 1);
});

test("a layout-less overlay keeps the default overlay z of 40", async () => {
  const manifest = { assets: [overlayAsset("o-1", "/__wide.svg")] };
  const z = await withPage({ manifest }, (page) =>
    page.locator("img.livento-output-overlay").evaluate((el) => getComputedStyle(el).zIndex),
  );
  assert.equal(z, "40");
});

test("a placed overlay takes the default overlay z of 40", async () => {
  const manifest = {
    assets: [overlayAsset("o-1", "/__wide.svg", { x_pct: 50, y_pct: 50, w_pct: 40 })],
  };
  const z = await withPage({ manifest }, (page) =>
    page.locator(".livento-stage-object").evaluate((el) => getComputedStyle(el).zIndex),
  );
  assert.equal(z, "40");
});

test("the higher z wins where two placed overlays overlap, even when listed first", async () => {
  const at = { x_pct: 50, y_pct: 50, w_pct: 40 };
  const manifest = {
    assets: [
      overlayAsset("top", "/__wide.svg", { ...at, z: 50 }),
      overlayAsset("under", "/__tall.svg", { ...at, z: 45 }),
    ],
  };
  const topId = await withPage({ manifest }, async (page) => {
    await imagesLoaded(page);
    // The frame ignores pointer events, which also hides it from elementFromPoint.
    await page.addStyleTag({ content: ".livento-stage-canvas *{pointer-events:auto!important}" });
    return page.evaluate(
      () => document.elementFromPoint(540, 960)?.closest("[data-stage-id]")?.dataset.stageId,
    );
  });
  assert.equal(topId, "top");
});

test("a sticker keeps its kind on the placed wrapper", async () => {
  const manifest = {
    assets: [
      overlayAsset("s-1", "/__wide.svg", { kind: "sticker", x_pct: 50, y_pct: 50, w_pct: 20 }),
    ],
  };
  const kind = await withPage({ manifest }, (page) =>
    page.locator(".livento-stage-object").getAttribute("data-stage-kind"),
  );
  assert.equal(kind, "sticker");
});

test("minimal mode draws no placed overlays", async () => {
  const manifest = {
    minimal: true,
    assets: [overlayAsset("o-1", "/__wide.svg", { x_pct: 50, y_pct: 50, w_pct: 40 })],
  };
  const count = await withPage({ manifest }, (page) =>
    page.locator(".livento-stage-object").count(),
  );
  assert.equal(count, 0);
});

// Keyed avatar --------------------------------------------------------------------------------

test("centres the keyed avatar on x_pct / y_pct", async () => {
  const rect = await keyedAvatarRect({ avatar: { x_pct: 30, y_pct: 60, w_pct: 50 } });
  assert.deepEqual(centerOf(rect), [324, 1152]);
});

test("sizes the keyed avatar by w_pct", async () => {
  const rect = await keyedAvatarRect({ avatar: { x_pct: 30, y_pct: 60, w_pct: 50 } });
  assert.equal(Math.round(rect.width), 540);
});

test("keeps the keyed avatar's video aspect ratio", async () => {
  const rect = await keyedAvatarRect({ avatar: { x_pct: 30, y_pct: 60, w_pct: 50 } });
  assert.ok(Math.abs(rect.height / rect.width - VIDEO.height / VIDEO.width) <= 0.002);
});

test("rotates the keyed avatar about its centre", async () => {
  const manifest = {
    chroma: { key: KEY },
    layout: { avatar: { x_pct: 50, y_pct: 50, w_pct: 40, rotation_deg: 20 } },
  };
  const transform = await withPage({ manifest }, async (page) => {
    await injectFakeAvatar(page);
    await page.locator('.livento-output-cast[data-chroma-state="ready"]').waitFor();
    return page.locator("canvas.livento-output-chroma-avatar").evaluate((el) => el.style.transform);
  });
  assert.equal(transform, "rotate(20deg)");
});

test("the keyed avatar stays bottom-anchored when only the order tag has a layout", async () => {
  const rect = await keyedAvatarRect({ order_tag: { x_pct: 50, y_pct: 20, w_pct: 60 } });
  assert.equal(Math.round(rect.y + rect.height), PORTRAIT.height);
});

test("the keyed avatar keeps the chroma width when it has no layout", async () => {
  const rect = await keyedAvatarRect(undefined);
  assert.equal(Math.round(rect.width), Math.round(0.62 * PORTRAIT.width));
});

test("the avatar takes its layout z", async () => {
  const manifest = {
    chroma: { key: KEY },
    layout: { avatar: { x_pct: 50, y_pct: 50, w_pct: 40, z: 55 } },
  };
  const z = await withPage({ manifest }, async (page) => {
    await injectFakeAvatar(page);
    await page.locator('.livento-output-cast[data-chroma-state="ready"]').waitFor();
    return page.locator(".livento-output-cast").evaluate((el) => getComputedStyle(el).zIndex);
  });
  assert.equal(z, "55");
});

test("the avatar defaults to z 30 with a layout and no z", async () => {
  const manifest = {
    chroma: { key: KEY },
    layout: { avatar: { x_pct: 50, y_pct: 50, w_pct: 40 } },
  };
  const z = await withPage({ manifest }, async (page) => {
    await injectFakeAvatar(page);
    await page.locator('.livento-output-cast[data-chroma-state="ready"]').waitFor();
    return page.locator(".livento-output-cast").evaluate((el) => getComputedStyle(el).zIndex);
  });
  assert.equal(z, "30");
});

// Avatar without a key ------------------------------------------------------------------------
// The stage editor lets the avatar be moved whatever its background; the on-air page must follow.

const LANDSCAPE = { width: 1920, height: 1080 };

async function rawAvatarRect(layout, viewport = LANDSCAPE) {
  const manifest = { canvas_format: "landscape", layout };
  return withPage({ manifest, viewport }, async (page) => {
    await injectFakeAvatar(page);
    await page.waitForFunction(
      (placed) =>
        document.querySelector("video.livento-output-participant-video")?.videoWidth > 0 &&
        (!placed || document.querySelector(".livento-output-cast").style.width),
      layout !== undefined,
    );
    return rectOf(page, "video.livento-output-participant-video");
  });
}

test("an unkeyed avatar is centred on x_pct / y_pct", async () => {
  const rect = await rawAvatarRect({ avatar: { x_pct: 50, y_pct: 60, w_pct: 20 } });
  assert.deepEqual(centerOf(rect), [960, 648]);
});

test("an unkeyed avatar is sized by w_pct and keeps its aspect ratio", async () => {
  const rect = await rawAvatarRect({ avatar: { x_pct: 50, y_pct: 60, w_pct: 20 } });
  assert.equal(Math.round(rect.width), 384);
  assert.ok(Math.abs(rect.height / rect.width - VIDEO.height / VIDEO.width) <= 0.002);
});

test("an unkeyed avatar without a layout keeps the CSS band", async () => {
  const rect = await rawAvatarRect(undefined);
  assert.equal(Math.round(rect.y), Math.round(0.02 * LANDSCAPE.height));
});

// Order-code card -----------------------------------------------------------------------------

test("centres the order card on x_pct / y_pct", async () => {
  const { rect } = await orderTag({ x_pct: 50, y_pct: 20, w_pct: 60 });
  assert.deepEqual(centerOf(rect), [540, 384]);
});

test("the order card keeps its centre when scaled", async () => {
  const { rect } = await orderTag({ x_pct: 30, y_pct: 80, w_pct: 30 });
  assert.deepEqual(centerOf(rect), [324, 1536]);
});

test("halving w_pct halves the order card", async () => {
  const full = await orderTag({ x_pct: 50, y_pct: 20, w_pct: 60 });
  const half = await orderTag({ x_pct: 50, y_pct: 20, w_pct: 30 });
  assert.ok(Math.abs(half.rect.width / full.rect.width - 0.5) <= 0.01);
});

test("rotates the order card", async () => {
  const { rotation } = await orderTag({ x_pct: 50, y_pct: 20, w_pct: 60, rotation_deg: 30 });
  assert.equal(rotation, 30);
});

test("the order card defaults to z 70", async () => {
  const { zIndex } = await orderTag({ x_pct: 50, y_pct: 20, w_pct: 60 });
  assert.equal(zIndex, "70");
});

test("the order card takes its layout z", async () => {
  const { zIndex } = await orderTag({ x_pct: 50, y_pct: 20, w_pct: 60, z: 90 });
  assert.equal(zIndex, "90");
});

test("an order card without a layout keeps the portrait band at 41%", async () => {
  const manifest = { overlay_token: OVERLAY_ID };
  const top = await withPage({ manifest, code: "A01" }, async (page) => {
    await tagSettled(page);
    return (await rectOf(page, ".livento-order-tag")).y / PORTRAIT.height;
  });
  assert.ok(Math.abs(top - 0.41) <= 0.002);
});

// Container units -----------------------------------------------------------------------------

// The stage is shrunk to half the viewport: viewport units would keep the full-size text.
async function inHalfSizeStage(manifest, code, read) {
  return withPage({ manifest, code }, async (page) => {
    await page.evaluate(() => {
      const root = document.getElementById("studio-layout-root");
      root.style.width = "540px";
      root.style.height = "960px";
    });
    return read(page);
  });
}

test("order card text scales with the stage height, not the viewport", async () => {
  const px = await inHalfSizeStage({ overlay_token: OVERLAY_ID }, "A01", async (page) => {
    await tagSettled(page);
    return page
      .locator(".livento-order-tag-code")
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  });
  assert.equal(Math.round(px), 48);
});

test("the title text scales with the stage width, not the viewport", async () => {
  const px = await inHalfSizeStage({}, null, (page) =>
    page
      .locator(".livento-output-title strong")
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  );
  assert.equal(Math.round(px * 10), 108);
});

test("every container-unit declaration has its viewport-unit fallback right before it", () => {
  const lines = fs.readFileSync(path.join(cwd, "src/studio-layout.scss"), "utf8").split("\n");
  const orphans = lines.filter(
    (line, i) =>
      /\dcq(w|h)\b/.test(line) &&
      line.replace(/(\d)cqw\b/g, "$1vw").replace(/(\d)cqh\b/g, "$1vh") !== lines[i - 1],
  );
  assert.deepEqual(orphans, []);
});

// Live edits ----------------------------------------------------------------------------------
// The page re-reads its manifest while on air, so a Studio edit lands without a restart.

async function openChanging(first, second) {
  const state = { manifest: first };
  const context = await browser.newContext({ viewport: PORTRAIT });
  await context.route(`**${MANIFEST_PATH}`, (r) =>
    r.fulfill({
      json: {
        success: true,
        data: {
          stream_session_id: "s-1",
          title: "Phiên livestream thử",
          canvas_format: "portrait",
          cast: [{ ai_host_id: "h-1", role: "primary", position: 0 }],
          ...state.manifest,
        },
        request_id: "x",
      },
    }),
  );
  await context.route("**/__wide.svg", (r) =>
    r.fulfill({ contentType: "image/svg+xml", body: svg(200, 100, "#c0392b") }),
  );
  const page = await context.newPage();
  await page.goto(PAGE_URL);
  await page.addStyleTag({ content: ".livento-output-status{display:none!important}" });
  await page.locator(".livento-output-cast").waitFor();
  return { context, page, change: () => (state.manifest = second) };
}

test("a sticker moved in Studio moves on air without reloading the page", async () => {
  const placed = (x) => ({
    assets: [
      overlayAsset("s-1", "/__wide.svg", { kind: "sticker", x_pct: x, y_pct: 50, w_pct: 20 }),
    ],
  });
  const { context, page, change } = await openChanging(placed(25), placed(75));
  try {
    await imagesLoaded(page);
    await page.evaluate(() => (window.__sameDocument = true));
    assert.deepEqual(centerOf(await rectOf(page, ".livento-stage-object")), [270, 960]);
    change();
    await page.waitForFunction(
      () =>
        Math.round(document.querySelector(".livento-stage-object").getBoundingClientRect().x) > 600,
      null,
      { timeout: 8000 },
    );
    assert.deepEqual(centerOf(await rectOf(page, ".livento-stage-object")), [810, 960]);
    assert.equal(await page.evaluate(() => window.__sameDocument), true);
  } finally {
    await context.close();
  }
});

test("a new sticker attached in Studio appears on air", async () => {
  const none = { assets: [] };
  const one = {
    assets: [
      overlayAsset("s-1", "/__wide.svg", { kind: "sticker", x_pct: 50, y_pct: 50, w_pct: 20 }),
    ],
  };
  const { context, page, change } = await openChanging(none, one);
  try {
    assert.equal(await page.locator(".livento-stage-object").count(), 0);
    change();
    await page.locator(".livento-stage-object").waitFor({ timeout: 8000 });
  } finally {
    await context.close();
  }
});

test("moving the avatar in Studio moves the keyed canvas without restarting it", async () => {
  const keyed = (x) => ({
    chroma: { key: KEY },
    layout: { avatar: { x_pct: x, y_pct: 60, w_pct: 50 } },
  });
  const { context, page, change } = await openChanging(keyed(30), keyed(70));
  try {
    await injectFakeAvatar(page);
    await page
      .locator('.livento-output-cast[data-chroma-state="ready"]')
      .waitFor({ timeout: 15000 });
    await page.evaluate(() => {
      window.__canvas = document.querySelector("canvas.livento-output-chroma-avatar");
      window.__rawShown = false;
      new MutationObserver(() => {
        if (!document.querySelector(".livento-output-stage.is-chroma")) window.__rawShown = true;
      }).observe(document.querySelector(".livento-output-stage"), {
        attributes: true,
        attributeFilter: ["class"],
      });
    });
    assert.deepEqual(
      centerOf(await rectOf(page, "canvas.livento-output-chroma-avatar")),
      [324, 1152],
    );
    change();
    await page.waitForFunction(
      () =>
        document.querySelector("canvas.livento-output-chroma-avatar").getBoundingClientRect().x >
        400,
      null,
      { timeout: 8000 },
    );
    assert.deepEqual(
      centerOf(await rectOf(page, "canvas.livento-output-chroma-avatar")),
      [756, 1152],
    );
    assert.equal(
      await page.evaluate(
        () => window.__canvas === document.querySelector("canvas.livento-output-chroma-avatar"),
      ),
      true,
    );
    assert.equal(await page.evaluate(() => window.__rawShown), false);
  } finally {
    await context.close();
  }
});

// Avatar swap (the Runtime replaces the provider avatar ~21 minutes into a live) -----------------
// livekit-client detaches a remote track before it emits TrackUnsubscribed, so the page must remove
// the old avatar's <video> by its track id; a left-over one is counted as a second avatar and keeps
// the green-screen key off until the live ends. The fake track below detaches itself first, like the SDK.

const fakeTrackScript = `
  const makeTrack = (sid) => {
    const track = {
      kind: "video",
      sid,
      attached: [],
      attach() {
        const element = document.createElement("video");
        track.attached.push(element);
        return element;
      },
      detach() {
        const elements = track.attached;
        track.attached = [];
        return elements;
      },
    };
    return track;
  };
  const mounts = { video: document.querySelector(".livento-output-cast"), audio: null };
  const sids = () => [...mounts.video.querySelectorAll("video")].map((v) => v.getAttribute("data-track-sid"));
`;

test("an avatar's video leaves the page when its track is unsubscribed after the SDK detached it", async () => {
  await withPage({}, async (page) => {
    const sids = await page.evaluate(async (script) => {
      const { attachTrackElement, detachTrackElements } =
        await import("/src/layoutTrackElements.ts");
      return new Function(
        "attachTrackElement",
        "detachTrackElements",
        `${script}
        const oldTrack = makeTrack("TR_OLD");
        attachTrackElement(oldTrack, "TR_OLD", "avatar", 0, mounts);
        oldTrack.detach(); // what livekit-client does before it emits TrackUnsubscribed
        detachTrackElements(oldTrack, "TR_OLD", mounts);
        return sids();`,
      )(attachTrackElement, detachTrackElements);
    }, fakeTrackScript);
    assert.deepEqual(sids, []);
  });
});

test("a swapped avatar leaves exactly one video: the new one", async () => {
  await withPage({}, async (page) => {
    const sids = await page.evaluate(async (script) => {
      const { attachTrackElement, detachTrackElements } =
        await import("/src/layoutTrackElements.ts");
      return new Function(
        "attachTrackElement",
        "detachTrackElements",
        `${script}
        const oldTrack = makeTrack("TR_OLD");
        attachTrackElement(oldTrack, "TR_OLD", "avatar", 0, mounts);
        oldTrack.detach();
        detachTrackElements(oldTrack, "TR_OLD", mounts);
        const newTrack = makeTrack("TR_NEW");
        attachTrackElement(newTrack, "TR_NEW", "avatar", 0, mounts);
        return sids();`,
      )(attachTrackElement, detachTrackElements);
    }, fakeTrackScript);
    assert.deepEqual(sids, ["TR_NEW"]);
  });
});

test("the replacement avatar is keyed without changing saved overlay fit and crop", async () => {
  const flat = overlayAsset("flat", "/__wide.svg");
  flat.playback.fit = { mode: "contain", zoom: 1.2, focus_x_pct: 30, focus_y_pct: 60 };
  const placed = overlayAsset("placed", "/__tall.svg", {
    x_pct: 40,
    y_pct: 70,
    w_pct: 25,
    crop: { left_pct: 10, top_pct: 5, right_pct: 20, bottom_pct: 0 },
  });
  const avatar = { x_pct: 30, y_pct: 60, w_pct: 50 };
  await withPage(
    { manifest: { chroma: { key: KEY }, layout: { avatar }, assets: [flat, placed] } },
    async (page) => {
      const ready = page.locator('.livento-output-cast[data-chroma-state="ready"]');
      const canvas = "canvas.livento-output-chroma-avatar";
      await injectFakeAvatar(page, "TR_OLD");
      await ready.waitFor({ timeout: 15000 });
      const oldCanvas = await page.locator(canvas).elementHandle();

      await injectFakeAvatar(page, "TR_NEW");
      await page.evaluate(async () => {
        const { detachTrackElements } = await import("/src/layoutTrackElements.ts");
        const video = document.querySelector(".livento-output-cast");
        video.querySelector('video[data-track-sid="TR_OLD"]').srcObject = null;
        detachTrackElements({ detach: () => [] }, "TR_OLD", { video, audio: null });
      });

      await page.waitForFunction((element) => !element.isConnected, oldCanvas);
      await ready.waitFor({ timeout: 15000 });
      assert.equal(await ready.locator("video").count(), 1);
      assert.equal(await ready.locator("video").getAttribute("data-track-sid"), "TR_NEW");
      assert.deepEqual(centerOf(await rectOf(page, canvas)), [324, 1152]);
      assert.equal(Math.round((await rectOf(page, canvas)).width), 540);
      assert.deepEqual(
        await page
          .locator("img.livento-output-overlay")
          .evaluate((img) => [img.style.objectFit, img.style.objectPosition, img.style.transform]),
        ["contain", "30% 60%", "scale(1.2)"],
      );
      assert.equal(
        await page.locator("img.livento-output-placed-media").evaluate((img) => img.style.clipPath),
        "inset(5% 20% 0% 10%)",
      );
    },
  );
});

test("unsubscribing one track keeps the element of another", async () => {
  await withPage({}, async (page) => {
    const sids = await page.evaluate(async (script) => {
      const { attachTrackElement, detachTrackElements } =
        await import("/src/layoutTrackElements.ts");
      return new Function(
        "attachTrackElement",
        "detachTrackElements",
        `${script}
        const keep = makeTrack("TR_KEEP");
        const gone = makeTrack("TR_GONE");
        attachTrackElement(keep, "TR_KEEP", "avatar-1", 0, mounts);
        attachTrackElement(gone, "TR_GONE", "avatar-2", 1, mounts);
        gone.detach();
        detachTrackElements(gone, "TR_GONE", mounts);
        return sids();`,
      )(attachTrackElement, detachTrackElements);
    }, fakeTrackScript);
    assert.deepEqual(sids, ["TR_KEEP"]);
  });
});

test("an attached avatar video keeps the class and data the stage reads", async () => {
  await withPage({}, async (page) => {
    const attrs = await page.evaluate(async (script) => {
      const { attachTrackElement } = await import("/src/layoutTrackElements.ts");
      return new Function(
        "attachTrackElement",
        `${script}
        attachTrackElement(makeTrack("TR_A"), "TR_A", "avatar", 2, mounts);
        const v = mounts.video.querySelector("video");
        return { cls: v.className, who: v.dataset.participantIdentity, src: v.dataset.sourceIndex, auto: v.autoplay, inline: v.playsInline };`,
      )(attachTrackElement);
    }, fakeTrackScript);
    assert.deepEqual(attrs, {
      cls: "livento-output-participant-video",
      who: "avatar",
      src: "2",
      auto: true,
      inline: true,
    });
  });
});
