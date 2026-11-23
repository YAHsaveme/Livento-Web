#!/usr/bin/env node
/**
 * Real-browser check of the Homepage DEMO SAAS film against a running Site (next start).
 *
 *   node tools/film/verify-homepage.mjs http://127.0.0.1:4195 <output-dir> [--expect-missing]
 *
 * Needs a browser that can decode H.264 + AAC. Playwright's bundled Chromium cannot, so the system
 * Microsoft Edge / Google Chrome is used (BROWSER_CHANNEL=msedge|chrome, default msedge).
 *
 * For 1440x900, 390x844 and 375x812 it proves: the hero loop really plays muted (currentTime
 * advances), the served MP4 and poster hash to the committed manifest, the keyboard-started story
 * player plays with sound while the hero pauses, nothing overflows horizontally, and neither the
 * HTML nor any request ever mentions a historical film. Reduced motion, Save-Data and
 * prefers-reduced-data must request no video at all. With --expect-missing (a deployment that
 * lacks the files) it proves the placeholder renders and no <video> exists.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(here, "demo-saas.manifest.json"), "utf8"));
const base = (process.argv[2] ?? "http://127.0.0.1:4180").replace(/\/$/, "");
const out = path.resolve(process.argv[3] ?? "film-verify");
const expectMissing = process.argv.includes("--expect-missing");
const channel = process.env.BROWSER_CHANNEL ?? "msedge";
mkdirSync(out, { recursive: true });

const OLD_FILM = /livento-film-|\/assets\/livento\/cinematic\//;
const sha = (buffer) => createHash("sha256").update(buffer).digest("hex").toUpperCase();
const failures = [];
const expect = (condition, message) => {
  if (!condition) failures.push(message);
};

const viewports = [
  { name: "desktop-1440x900", viewport: { width: 1440, height: 900 }, isMobile: false },
  { name: "mobile-390x844", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "mobile-375x812", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
];

function track(page) {
  const requests = [];
  page.on("request", (request) => requests.push(request.url().replace(base, "")));
  return requests;
}

async function sample(page, selector, ms = 3000) {
  const read = () =>
    page.evaluate((sel) => {
      const node = document.querySelector(sel);
      if (!node) return null;
      return {
        currentSrc: node.currentSrc.replace(location.origin, ""),
        currentTime: node.currentTime,
        paused: node.paused,
        muted: node.muted,
        volume: node.volume,
        readyState: node.readyState,
        videoWidth: node.videoWidth,
        videoHeight: node.videoHeight,
        duration: node.duration,
        decodedFrames: node.getVideoPlaybackQuality?.().totalVideoFrames ?? null,
      };
    }, selector);
  const first = await read();
  await page.waitForTimeout(ms);
  const last = await read();
  return { first, last, advanced: Boolean(first && last && last.currentTime > first.currentTime + 1) };
}

async function playbackRun({ name, viewport, isMobile, hasTouch }, browser) {
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const requests = track(page);
  const response = await page.goto(base, { waitUntil: "load" });
  const html = await response.text();
  expect(!OLD_FILM.test(html), `${name}: HTML mentions a historical film`);

  // Hero loop: wait for real playback, then watch it advance.
  await page.waitForSelector(".cinematic-hero__media video", { state: "attached", timeout: 25_000 });
  await page.waitForFunction(
    () => {
      const node = document.querySelector(".cinematic-hero__media video");
      return node && node.readyState >= 2 && !node.paused && node.currentTime > 0.3;
    },
    undefined,
    { timeout: 25_000 },
  );
  const hero = await sample(page, ".cinematic-hero__media video");
  expect(hero.advanced, `${name}: hero video did not advance`);
  expect(hero.last.muted, `${name}: hero video is not muted`);
  expect(hero.last.videoWidth === 1920 && hero.last.videoHeight === 1080, `${name}: hero is not 1920x1080`);
  expect(hero.last.currentSrc.endsWith("livento-demo-saas-homepage.mp4"), `${name}: hero src ${hero.last.currentSrc}`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, `${name}-hero.png`) });

  // The served bytes are the committed manifest bytes.
  const served = await page.request.get(`${base}/assets/livento/film/livento-demo-saas-homepage.mp4`);
  const servedBody = await served.body();
  expect(sha(servedBody) === manifest.video.sha256, `${name}: served MP4 hash differs`);
  const servedPoster = await page.request.get(`${base}/assets/livento/film/livento-demo-saas-poster.webp`);
  expect(sha(await servedPoster.body()) === manifest.poster.sha256, `${name}: served poster hash differs`);
  const headers = served.headers();

  // Story: reach the real button with the keyboard, start with Enter, expect sound.
  await page.locator("#phim-demo-saas").scrollIntoViewIfNeeded();
  await page.waitForSelector(".demo-saas-play", { timeout: 10_000 });
  await page.screenshot({ path: path.join(out, `${name}-story-before.png`) });
  await page.locator(".demo-saas-play").focus();
  const focused = await page.evaluate(() => document.activeElement?.className ?? "");
  expect(String(focused).includes("demo-saas-play"), `${name}: play button not keyboard focusable`);
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => {
      const node = document.querySelector(".host-stage__cinematic video");
      return node && !node.paused && node.currentTime > 0.3;
    },
    undefined,
    { timeout: 25_000 },
  );
  const story = await sample(page, ".host-stage__cinematic video");
  expect(story.advanced, `${name}: story video did not advance`);
  expect(story.last.muted === false && story.last.volume > 0, `${name}: story audio is muted`);
  const heroPaused = await page.evaluate(() => document.querySelector(".cinematic-hero__media video")?.paused);
  expect(heroPaused === true, `${name}: hero kept playing while the story played`);
  const controls = await page.evaluate(() => document.querySelector(".host-stage__cinematic video")?.controls);
  expect(controls === true, `${name}: native controls missing after start`);
  await page.screenshot({ path: path.join(out, `${name}-story-playing.png`) });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(!overflow, `${name}: horizontal overflow`);
  const mp4Requests = requests.filter((url) => /\.mp4/.test(url));
  expect(!requests.some((url) => OLD_FILM.test(url)), `${name}: requested a historical film`);
  await context.close();
  return {
    name,
    hero,
    story,
    heroPausedWhileStoryPlays: heroPaused,
    overflow,
    mp4Requests: mp4Requests.length,
    served: { bytes: servedBody.length, status: served.status(), contentType: headers["content-type"], acceptRanges: headers["accept-ranges"], cacheControl: headers["cache-control"] },
  };
}

async function staticOnly(browser, label, options, init) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const requests = track(page);
  const response = await page.goto(base, { waitUntil: "load" });
  expect(!OLD_FILM.test(await response.text()), `${label}: HTML mentions a historical film`);
  await page.waitForTimeout(4500);
  await page.locator("#phim-demo-saas").scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  const heroVideos = await page.locator(".cinematic-hero__media video").count();
  const posters = await page.locator(".cinematic-hero__media .cinematic-media__poster").count();
  const posterLoaded = await page.evaluate(
    () => document.querySelector(".cinematic-hero__media img")?.complete && document.querySelector(".cinematic-hero__media img")?.naturalWidth > 0,
  );
  await page.screenshot({ path: path.join(out, `${label}.png`) });
  await context.close();
  const videoRequests = requests.filter((url) => /\.(mp4|webm)/.test(url));
  expect(heroVideos === 0, `${label}: hero <video> mounted`);
  expect(videoRequests.length === 0, `${label}: video requested: ${videoRequests.join(", ")}`);
  expect(posters === 1 && posterLoaded, `${label}: poster not shown`);
  return { label, heroVideos, posters, posterLoaded, videoRequests, requests: requests.length };
}

async function missingRun(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = track(page);
  const response = await page.goto(base, { waitUntil: "load" });
  const html = await response.text();
  await page.waitForTimeout(3000);
  const videos = await page.locator("video").count();
  const placeholder = await page.locator(".cinematic-media--unavailable").count();
  const text = await page.locator("#phim-demo-saas").innerText();
  await page.locator("#phim-demo-saas").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(out, "missing-assets.png") });
  await context.close();
  expect(videos === 0, "missing: a <video> exists");
  expect(placeholder === 2, `missing: placeholders ${placeholder}`);
  expect(/đang được cập nhật/.test(text), "missing: placeholder text absent");
  expect(!OLD_FILM.test(html) && !requests.some((url) => OLD_FILM.test(url) || /\.(mp4|webm)/.test(url)), "missing: old/any film referenced");
  return { videos, placeholder, text, filmRequests: requests.filter((url) => /\.(mp4|webm)|livento-film/.test(url)) };
}

const browser = await chromium.launch({ channel });
try {
  const report = { base, channel, browserVersion: browser.version(), checkedAt: new Date().toISOString() };
  if (expectMissing) report.missing = await missingRun(browser);
  else {
    report.results = [];
    for (const entry of viewports) report.results.push(await playbackRun(entry, browser));
    report.fallbacks = [
      await staticOnly(browser, "reduced-motion-desktop", { reducedMotion: "reduce" }),
      await staticOnly(browser, "save-data-desktop", {}, () =>
        Object.defineProperty(Navigator.prototype, "connection", { get: () => ({ saveData: true }), configurable: true }),
      ),
      await staticOnly(browser, "reduced-motion-mobile-375", { reducedMotion: "reduce", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }),
    ];
  }
  report.failures = failures;
  writeFileSync(path.join(out, expectMissing ? "verify-missing.json" : "verify-homepage.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
