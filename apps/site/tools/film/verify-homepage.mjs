#!/usr/bin/env node
/**
 * Browser check for the homepage films against a running Site (next start / next dev).
 *
 *   node tools/film/verify-homepage.mjs http://127.0.0.1:4180 <output-dir>
 *
 * For a 1440×900 desktop and a 390×844 phone it confirms that each film mounts the right
 * rendition, really plays (currentTime advances), records the media bytes transferred and saves
 * screenshots. It also confirms that reduced motion and Save-Data keep the poster only.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:4180";
const out = path.resolve(process.argv[3] ?? "film-verify");
mkdirSync(out, { recursive: true });

const viewports = [
  { name: "desktop-1440x900", viewport: { width: 1440, height: 900 }, isMobile: false },
  { name: "mobile-390x844", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];

async function probeVideo(page, selector) {
  const video = page.locator(selector);
  await video.waitFor({ state: "attached", timeout: 20_000 });
  await page.waitForFunction(
    (sel) => {
      const node = document.querySelector(sel);
      return node && node.readyState >= 2 && !node.paused;
    },
    selector,
    { timeout: 20_000 },
  );
  const first = await video.evaluate((node) => node.currentTime);
  await page.waitForTimeout(2500);
  return video.evaluate(
    (node, start) => ({
      src: node.currentSrc.replace(location.origin, ""),
      width: node.videoWidth,
      height: node.videoHeight,
      duration: Number(node.duration.toFixed(3)),
      paused: node.paused,
      start: Number(start.toFixed(3)),
      end: Number(node.currentTime.toFixed(3)),
      advanced: node.currentTime > start + 1,
      ariaHidden: node.getAttribute("aria-hidden"),
      muted: node.muted,
      decodedFrames: node.getVideoPlaybackQuality().totalVideoFrames,
      droppedFrames: node.getVideoPlaybackQuality().droppedVideoFrames,
    }),
    first,
  );
}

async function check({ name, viewport, isMobile, hasTouch }, browser) {
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const media = [];
  page.on("requestfinished", async (request) => {
    const url = request.url();
    if (!/\/assets\/livento\/film\/|_next\/image\?url=%2Fassets%2Flivento%2Ffilm/.test(url)) return;
    const sizes = await request.sizes().catch(() => null);
    const response = await request.response();
    media.push({
      url: url.replace(base, ""),
      status: response?.status(),
      bytes: sizes ? sizes.responseBodySize + sizes.responseHeadersSize : null,
    });
  });
  await page.goto(base, { waitUntil: "load" });
  const hero = await probeVideo(page, ".cinematic-hero__media video");
  await page.screenshot({ path: path.join(out, `${name}-hero.png`) });

  await page.locator("#san-khau-ai .host-stage__screen").scrollIntoViewIfNeeded();
  const story = await probeVideo(page, ".host-stage__cinematic video");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await page
    .locator("#san-khau-ai .host-stage__screen")
    .screenshot({ path: path.join(out, `${name}-story.png`) });
  await page.waitForTimeout(500);
  await context.close();
  const total = media.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0);
  return { name, hero, story, media, mediaBytes: total, overflow };
}

async function staticOnly(browser, label, options, init) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const filmRequests = [];
  page.on("request", (request) => {
    if (/\/assets\/livento\/film\/.*\.(mp4|webm)/.test(request.url())) filmRequests.push(request.url());
  });
  await page.goto(base, { waitUntil: "load" });
  await page.waitForTimeout(4000);
  await page.locator("#san-khau-ai").scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  const videos = await page.locator(".cinematic-home video").count();
  const posters = await page.locator(".cinematic-media__poster").count();
  await page.screenshot({ path: path.join(out, `${label}.png`) });
  await context.close();
  return { label, videos, posters, filmRequests };
}

const browser = await chromium.launch();
try {
  const results = [];
  for (const entry of viewports) results.push(await check(entry, browser));
  const fallbacks = [
    await staticOnly(browser, "reduced-motion-desktop", { reducedMotion: "reduce" }),
    await staticOnly(browser, "save-data-desktop", {}, () =>
      Object.defineProperty(Navigator.prototype, "connection", {
        get: () => ({ saveData: true }),
        configurable: true,
      }),
    ),
  ];
  const report = { base, checkedAt: new Date().toISOString(), results, fallbacks };
  writeFileSync(path.join(out, "verify-homepage.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  const failed =
    results.some((r) => r.overflow || [r.hero, r.story].some((v) =>
      !v.advanced || !v.muted || v.ariaHidden !== "true" || v.decodedFrames < 2 ||
      (r.name.startsWith("mobile") ? v.width >= v.height : v.width <= v.height))) ||
    fallbacks.some((f) => f.videos !== 0 || f.posters < 2 || f.filmRequests.length !== 0);
  process.exitCode = failed ? 1 : 0;
} finally {
  await browser.close();
}
