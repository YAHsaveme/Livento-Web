#!/usr/bin/env node
/**
 * Real-browser check of the Homepage DEMO SAAS film against a running Site (next start).
 *
 *   node tools/film/verify-homepage.mjs http://127.0.0.1:4195 <output-dir> [--expect-missing]
 *
 * Needs a browser that can decode H.264 + AAC. Playwright's bundled Chromium cannot, so the system
 * Microsoft Edge / Google Chrome is used (BROWSER_CHANNEL=msedge|chrome, default msedge).
 *
 * Across five viewports it checks that the hero loop really plays muted (currentTime
 * advances), the served MP4 and poster hash to the committed manifest, the keyboard-started story
 * player plays with sound while the hero pauses, nothing overflows horizontally, and neither the
 * HTML nor any request mentions a historical film. It also checks keyboard pause/resume, live
 * preference changes and focus, persistent pause, and failed hero/story requests. Initial reduced motion
 * and Save-Data must request no video. With --expect-missing (a deployment that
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
const FILM_PATH = "/assets/livento/film/livento-demo-saas-homepage.mp4";
const HERO_VIDEO = ".cinematic-hero__media video";
const STORY_VIDEO = ".host-stage__cinematic video";
const sha = (buffer) => createHash("sha256").update(buffer).digest("hex").toUpperCase();
const failures = [];
const expect = (condition, message) => {
  if (!condition) failures.push(message);
};

const viewports = [
  { name: "desktop-1920x1080", viewport: { width: 1920, height: 1080 }, isMobile: false },
  { name: "desktop-1440x900", viewport: { width: 1440, height: 900 }, isMobile: false },
  {
    name: "tablet-768x1024",
    viewport: { width: 768, height: 1024 },
    isMobile: true,
    hasTouch: true,
  },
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
        controls: node.controls,
        muted: node.muted,
        defaultMuted: node.defaultMuted,
        playsInline: node.playsInline,
        loop: node.loop,
        autoplay: node.autoplay,
        preload: node.preload,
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
  return {
    first,
    last,
    advanced: Boolean(first && last && last.currentTime > first.currentTime + 1),
  };
}

async function tabTo(page, target) {
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Film control was not reachable by Tab");
}

async function keyboardHero(page, name) {
  const video = page.locator(HERO_VIDEO);
  const pause = page.getByRole("button", { name: "Tạm dừng phim nền", exact: true });
  const resume = page.getByRole("button", { name: "Phát phim nền", exact: true });
  await tabTo(page, pause);
  expect(
    await pause.evaluate((element) => element.matches(":focus-visible")),
    `${name}: pause lacks keyboard focus indication`,
  );
  await page.keyboard.press("Space");
  await resume.waitFor({ state: "visible" });
  await page.waitForFunction((selector) => document.querySelector(selector)?.paused, HERO_VIDEO);
  const paused = await sample(page, HERO_VIDEO, 500);
  expect(
    paused.last.paused && Math.abs(paused.last.currentTime - paused.first.currentTime) < 0.05,
    `${name}: hero playback did not stop after Space`,
  );
  expect(
    await resume.evaluate((element) => element === document.activeElement),
    `${name}: pause lost keyboard focus`,
  );
  await page.keyboard.press("Enter");
  await pause.waitFor({ state: "visible" });
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.paused === false,
    HERO_VIDEO,
  );
  const resumed = await sample(page, HERO_VIDEO, 1500);
  expect(
    resumed.advanced && !resumed.last.paused,
    `${name}: hero playback did not resume after Enter`,
  );

  const mountedVideo = await video.elementHandle();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await video.waitFor({ state: "detached" });
  await pause.waitFor({ state: "detached" });
  await page.waitForFunction(() => document.activeElement?.id === "home-title");
  const stopped = await mountedVideo.evaluate((element) => element.paused);
  expect(stopped, `${name}: reduced-motion change left the previous hero video playing`);
  expect(
    await page.locator(".cinematic-hero__media img").isVisible(),
    `${name}: reduced-motion change hid the poster`,
  );
  await mountedVideo.dispose();
  return { paused, resumed, stoppedOnReducedMotion: stopped };
}

async function heroTransitions(page) {
  const hero = page.locator(HERO_VIDEO);
  const toggle = page.locator(".hero-film-toggle");
  const waitForPlaying = () =>
    page.waitForFunction((selector) => {
      const video = document.querySelector(selector);
      return video && !video.paused && video.currentTime > 0.3;
    }, HERO_VIDEO);
  const setHidden = (hidden) =>
    page.evaluate((value) => {
      // Drive the visibility handler deterministically without relying on host window activation.
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  const setSaveData = (saveData) =>
    page.evaluate((value) => {
      navigator.connection.saveData = value;
      navigator.connection.dispatchEvent(new Event("change"));
    }, saveData);
  const scrollToStory = () => page.locator("#phim-demo-saas").scrollIntoViewIfNeeded();
  const scrollToHero = () => page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

  await waitForPlaying();
  await setHidden(true);
  await page.waitForFunction((selector) => document.querySelector(selector)?.paused, HERO_VIDEO);
  await setHidden(false);
  await waitForPlaying();

  await scrollToStory();
  await page.waitForFunction((selector) => document.querySelector(selector)?.paused, HERO_VIDEO);
  await scrollToHero();
  await waitForPlaying();

  await tabTo(page, toggle);
  await setSaveData(true);
  await hero.waitFor({ state: "detached" });
  await toggle.waitFor({ state: "detached" });
  await page.waitForFunction(() => document.activeElement?.id === "home-title");
  await setSaveData(false);
  await waitForPlaying();
  await toggle.focus();
  await page.keyboard.press("Space");
  await page.waitForFunction((selector) => document.querySelector(selector)?.paused, HERO_VIDEO);
  await page.evaluate(() => {
    window.heroRestarts = 0;
    document.querySelector(".cinematic-hero__media video").addEventListener("play", () => {
      window.heroRestarts++;
    });
  });
  await setHidden(true);
  await setHidden(false);

  await scrollToStory();
  await page.locator(".demo-saas-play").click();
  await page.waitForFunction((selector) => {
    const video = document.querySelector(selector);
    return video && !video.paused && video.currentTime > 0.3;
  }, STORY_VIDEO);
  await page.locator(STORY_VIDEO).evaluate((video) => video.pause());
  await scrollToHero();
  const paused = await sample(page, HERO_VIDEO, 750);
  expect(
    paused.last?.paused && Math.abs(paused.last.currentTime - paused.first.currentTime) < 0.05,
    "explicit pause: hero resumed after visibility, viewport, or story changes",
  );
  const restarts = await page.evaluate(() => window.heroRestarts);
  expect(restarts === 0, "explicit pause: hero emitted a play event during transitions");
  expect(
    (await toggle.getAttribute("data-state")) === "paused",
    "explicit pause: resume control lost",
  );
  await toggle.press("Enter");
  await waitForPlaying();
  return { paused, restarts };
}

async function heroFailure(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    let releaseRequest;
    const release = new Promise((resolve) => {
      releaseRequest = resolve;
    });
    let blocked = 0;
    await page.route(`**${FILM_PATH}`, async (route) => {
      await release;
      blocked++;
      await route.abort("failed");
    });
    try {
      await page.goto(base, { waitUntil: "domcontentloaded" });
      await tabTo(page, page.locator(".hero-film-toggle"));
    } finally {
      releaseRequest();
    }
    const hero = page.locator('.cinematic-hero__media[data-failed="true"][data-playing="false"]');
    await hero.waitFor();
    await page.waitForFunction(() => document.activeElement?.id === "home-title");
    await page.waitForFunction(
      () => document.querySelector(".cinematic-hero__media img")?.naturalWidth > 0,
    );
    expect(blocked > 0, "hero failure: no actual MP4 request was blocked");
    expect(await hero.locator("img").isVisible(), "hero failure: poster hidden");
    expect(
      (await hero.locator("video, button").count()) === 0,
      "hero failure: stale video or control",
    );
    return { blocked };
  } finally {
    await context.close();
  }
}

// Full-bleed geometry: the playing video must cover the whole hero, behind readable, clickable copy.
async function heroGeometry(page, name) {
  const g = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left,
        y: r.top + scrollY,
        w: r.width,
        h: r.height,
        right: r.right,
        bottom: r.bottom + scrollY,
      };
    };
    const hero = document.querySelector(".cinematic-hero");
    const media = document.querySelector(".cinematic-hero__media");
    const video = media.querySelector("video");
    const poster = media.querySelector("img");
    const header = document.querySelector("header");
    const h1 = hero.querySelector("h1");
    const ctas = [...hero.querySelectorAll(".hero-actions a")];
    const heroBox = box(hero);
    const videoBox = box(video);
    const overlapW = Math.max(
      0,
      Math.min(heroBox.right, videoBox.right) - Math.max(heroBox.x, videoBox.x),
    );
    const overlapH = Math.max(
      0,
      Math.min(heroBox.bottom, videoBox.bottom) - Math.max(heroBox.y, videoBox.y),
    );
    const rects = ctas.map((a) => a.getBoundingClientRect());
    const clickable = ctas.map((a) => {
      const r = a.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return top === a || a.contains(top);
    });
    let overlapping = false;
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i],
          b = rects[j];
        if (
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1
        )
          overlapping = true;
      }
    const h1Box = box(h1);
    return {
      viewport: { w: innerWidth, h: innerHeight },
      hero: heroBox,
      video: videoBox,
      coverage: (overlapW * overlapH) / (heroBox.w * heroBox.h),
      videoFit: getComputedStyle(video).objectFit,
      posterFit: poster ? getComputedStyle(poster).objectFit : null,
      heroToViewportHeight: heroBox.h / innerHeight,
      headerBottom: header ? header.getBoundingClientRect().bottom : 0,
      heroTop: heroBox.y,
      h1Inside:
        h1Box.x >= heroBox.x &&
        h1Box.right <= heroBox.right + 1 &&
        h1Box.y >= heroBox.y &&
        h1Box.bottom <= heroBox.bottom,
      ctaClickable: clickable,
      ctaOverlap: overlapping,
      ctaCount: ctas.length,
      zOrder: getComputedStyle(media).zIndex,
    };
  });
  expect(
    g.coverage > 0.995,
    name + ": video covers only " + (g.coverage * 100).toFixed(1) + "% of the hero",
  );
  expect(
    g.video.w >= g.hero.w - 1 && g.video.h >= g.hero.h - 1,
    name + ": video box smaller than hero",
  );
  expect(g.videoFit === "cover", name + ": hero video object-fit " + g.videoFit);
  expect(g.posterFit === "cover", name + ": hero poster object-fit " + g.posterFit);
  expect(g.heroTop >= g.headerBottom - 1, name + ": hero starts under the header");
  expect(g.h1Inside, name + ": headline leaves the hero");
  expect(
    g.ctaCount >= 2 && g.ctaClickable.every(Boolean),
    name + ": a CTA is covered or not clickable",
  );
  expect(!g.ctaOverlap, name + ": CTAs overlap");
  expect(
    g.heroToViewportHeight >= 0.85,
    name + ": hero shorter than the first screen (" + g.heroToViewportHeight.toFixed(2) + ")",
  );
  return g;
}

async function firstEntry(page, name, delayLoad = false) {
  // Keep the load event pending while hydration and the first no-gesture play run.
  const cdp = await page.context().newCDPSession(page);
  let releaseLoad;
  const loadGate = new Promise((resolve) => {
    releaseLoad = resolve;
  });
  if (delayLoad) {
    await page.route("**/__film-verifier-load-gate", async (route) => {
      await loadGate;
      await route.fulfill({ status: 204 });
    });
  }
  await page.addInitScript((holdLoad) => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.matches(".cinematic-hero__media video") && !window.firstHeroPlay) {
        window.firstHeroPlay = {
          defaultMuted: this.defaultMuted,
          muted: this.muted,
          activated: navigator.userActivation.hasBeenActive,
          readyState: document.readyState,
          atMs: performance.now(),
        };
      }
      return play.call(this);
    };
    if (holdLoad) {
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          const blocker = document.createElement("img");
          blocker.hidden = true;
          blocker.src = "/__film-verifier-load-gate";
          document.body.appendChild(blocker);
        },
        { once: true },
      );
    }
  }, delayLoad);
  try {
    const response = await page.goto(base, { waitUntil: "domcontentloaded" });

    // Hero loop: wait for real playback, then watch it advance.
    // Playwright's page evaluation can synthesize user activation in Chromium.
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: `new Promise((resolve) => {
        const deadline = performance.now() + 25000;
        const timer = setInterval(() => {
          const video = document.querySelector(".cinematic-hero__media video");
          const playing = video && video.readyState >= 2 && !video.paused && video.currentTime > 0.3;
          if (playing || performance.now() >= deadline) {
            clearInterval(timer);
            resolve(Boolean(playing));
          }
        }, 100);
      })`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: false,
    });
    if (!result.value) throw new Error(`${name}: hero did not start within 25 seconds`);
    const hero = await sample(page, ".cinematic-hero__media video");
    expect(hero.advanced, `${name}: hero video did not advance`);
    const firstHeroPlay = await page.evaluate(() => window.firstHeroPlay);
    expect(
      !delayLoad || firstHeroPlay?.readyState !== "complete",
      `${name}: first play waited for window load`,
    );
    expect(firstHeroPlay?.activated === false, `${name}: first play lacked no-gesture evidence`);
    expect(
      firstHeroPlay?.defaultMuted && firstHeroPlay.muted,
      `${name}: first play lacked muted defaults`,
    );
    expect(hero.last.playsInline && hero.last.loop, `${name}: hero is not inline and looping`);
    return { response, hero, firstHeroPlay };
  } finally {
    releaseLoad();
    await cdp.detach();
  }
}

async function playbackRun({ name, viewport, isMobile, hasTouch }, browser) {
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const requests = track(page);
  const { response, hero, firstHeroPlay } = await firstEntry(page, name);
  expect(!OLD_FILM.test(await response.text()), `${name}: HTML mentions a historical film`);
  expect(hero.last.muted, `${name}: hero video is not muted`);
  expect(
    hero.last.videoWidth === 1920 && hero.last.videoHeight === 1080,
    `${name}: hero is not 1920x1080`,
  );
  expect(
    hero.last.currentSrc.endsWith("livento-demo-saas-homepage.mp4"),
    `${name}: hero src ${hero.last.currentSrc}`,
  );
  await page.waitForTimeout(600);
  const geometry = await heroGeometry(page, name);
  await page.screenshot({ path: path.join(out, `${name}-hero.png`) });

  // The served bytes are the committed manifest bytes.
  const served = await page.request.get(
    `${base}/assets/livento/film/livento-demo-saas-homepage.mp4`,
  );
  const servedBody = await served.body();
  expect(sha(servedBody) === manifest.video.sha256, `${name}: served MP4 hash differs`);
  const servedPoster = await page.request.get(
    `${base}/assets/livento/film/livento-demo-saas-poster.webp`,
  );
  expect(
    sha(await servedPoster.body()) === manifest.poster.sha256,
    `${name}: served poster hash differs`,
  );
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
  const heroPaused = await page.evaluate(
    () => document.querySelector(".cinematic-hero__media video")?.paused,
  );
  expect(heroPaused === true, `${name}: hero kept playing while the story played`);
  const storyGeometry = await page.evaluate(() => {
    const v = document.querySelector(".host-stage__cinematic video");
    const screen = document.querySelector(".host-stage__screen").getBoundingClientRect();
    return {
      fit: getComputedStyle(v).objectFit,
      ratio: screen.width / screen.height,
      w: screen.width,
      h: screen.height,
    };
  });
  expect(storyGeometry.fit === "contain", name + ": story is not letterboxed (contain)");
  expect(
    Math.abs(storyGeometry.ratio - 16 / 9) < 0.02,
    name + ": story frame is not 16:9 (" + storyGeometry.ratio.toFixed(3) + ")",
  );
  const controls = await page.evaluate(
    () => document.querySelector(".host-stage__cinematic video")?.controls,
  );
  expect(controls === true, `${name}: native controls missing after start`);
  await page.screenshot({ path: path.join(out, `${name}-story-playing.png`) });

  let keyboard;
  if (name === "desktop-1440x900") {
    // Use a fresh page so story focus and scroll position cannot affect the hero check.
    const keyboardPage = await context.newPage();
    await keyboardPage.goto(base, { waitUntil: "load" });
    await keyboardPage.waitForFunction((selector) => {
      const video = document.querySelector(selector);
      return video && !video.paused && video.currentTime > 0.3;
    }, HERO_VIDEO);
    keyboard = await keyboardHero(keyboardPage, name);
    await keyboardPage.close();
    const transitionsPage = await context.newPage();
    await transitionsPage.addInitScript(() => {
      const connection = Object.assign(new EventTarget(), { saveData: false });
      Object.defineProperty(navigator, "connection", { value: connection });
    });
    await transitionsPage.goto(base, { waitUntil: "load" });
    keyboard.transitions = await heroTransitions(transitionsPage);
    await transitionsPage.close();
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(!overflow, `${name}: horizontal overflow`);
  const mp4Requests = requests.filter((url) => /\.mp4/.test(url));
  expect(!requests.some((url) => OLD_FILM.test(url)), `${name}: requested a historical film`);
  await context.close();
  return {
    name,
    hero,
    firstHeroPlay,
    geometry,
    storyGeometry,
    story,
    keyboard,
    heroPausedWhileStoryPlays: heroPaused,
    overflow,
    mp4Requests: mp4Requests.length,
    served: {
      bytes: servedBody.length,
      status: served.status(),
      contentType: headers["content-type"],
      acceptRanges: headers["accept-ranges"],
      cacheControl: headers["cache-control"],
    },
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
  const heroControls = await page.locator(".hero-film-toggle").count();
  const posters = await page.locator(".cinematic-hero__media .cinematic-media__poster").count();
  const posterLoaded = await page.evaluate(
    () =>
      document.querySelector(".cinematic-hero__media img")?.complete &&
      document.querySelector(".cinematic-hero__media img")?.naturalWidth > 0,
  );
  await page.screenshot({ path: path.join(out, `${label}.png`) });
  await context.close();
  const videoRequests = requests.filter((url) => /\.(mp4|webm)/.test(url));
  expect(heroVideos === 0, `${label}: hero <video> mounted`);
  expect(heroControls === 0, `${label}: hero playback control rendered`);
  expect(videoRequests.length === 0, `${label}: video requested: ${videoRequests.join(", ")}`);
  expect(posters === 1 && posterLoaded, `${label}: poster not shown`);
  return {
    label,
    heroVideos,
    heroControls,
    posters,
    posterLoaded,
    videoRequests,
    requests: requests.length,
  };
}

async function storyRetry(browser) {
  // Keep the hero from requesting the shared MP4 so every intercepted request is for the story.
  const context = await browser.newContext({ reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    let blocked = 0;
    let recovered = 0;
    let offline = true;
    await page.route(`**${FILM_PATH}`, (route) => {
      if (offline) {
        blocked++;
        return route.abort("failed");
      }
      recovered++;
      return route.continue();
    });
    await page.goto(base, { waitUntil: "load" });
    const play = page.getByRole("button", { name: /Xem toàn bộ phim/ });
    await play.waitFor();
    await tabTo(page, play);
    await page.keyboard.press("Enter");
    const player = page.locator(".host-stage__cinematic");
    const alert = player.getByRole("alert").filter({ hasText: "Không tải được phim DEMO SAAS" });
    const retry = player.getByRole("button", { name: "Thử lại", exact: true });
    await alert.waitFor();
    await retry.waitFor();
    const poster = page.locator(".host-stage__cinematic img");
    await page.waitForFunction(
      () => document.querySelector(".host-stage__cinematic img")?.naturalWidth > 0,
    );
    expect(await poster.isVisible(), "story failure: fallback poster is hidden");
    expect(blocked > 0, "story failure: no actual request was blocked");
    await page.waitForFunction(() => document.activeElement?.matches(".demo-saas-error__retry"));
    await page.screenshot({ path: path.join(out, "story-failed.png") });

    offline = false;
    await page.keyboard.press("Enter");
    await alert.waitFor({ state: "detached" });
    await play.waitFor();
    await page.waitForFunction(() => document.activeElement?.matches(".demo-saas-play"));
    expect(recovered === 0, "story retry: video requested before the visitor chose to play");
    await page.keyboard.press("Space");
    await page.waitForFunction((selector) => {
      const video = document.querySelector(selector);
      return video && !video.paused && !video.muted && video.currentTime > 0.3;
    }, STORY_VIDEO);
    const story = await sample(page, STORY_VIDEO, 1500);
    expect(
      recovered > 0 && story.advanced && story.last.controls && story.last.volume > 0,
      "story retry: the new request did not restore playback",
    );
    return { blocked, recovered, story };
  } finally {
    await context.close();
  }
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
  expect(
    !OLD_FILM.test(html) && !requests.some((url) => OLD_FILM.test(url) || /\.(mp4|webm)/.test(url)),
    "missing: old/any film referenced",
  );
  return {
    videos,
    placeholder,
    text,
    filmRequests: requests.filter((url) => /\.(mp4|webm)|livento-film/.test(url)),
  };
}

const browser = await chromium.launch({ channel });
try {
  const report = {
    base,
    channel,
    browserVersion: browser.version(),
    checkedAt: new Date().toISOString(),
  };
  if (expectMissing) report.missing = await missingRun(browser);
  else {
    report.results = [];
    for (const entry of viewports) report.results.push(await playbackRun(entry, browser));
    const earlyContext = await browser.newContext({ viewport: viewports[0].viewport });
    try {
      const earlyPage = await earlyContext.newPage();
      const { hero, firstHeroPlay } = await firstEntry(earlyPage, "desktop-delayed-load", true);
      report.delayedLoad = { hero, firstHeroPlay };
    } finally {
      await earlyContext.close();
    }
    report.heroFailure = await heroFailure(browser);
    report.storyRetry = await storyRetry(browser);
    report.fallbacks = [
      await staticOnly(browser, "reduced-motion-desktop", { reducedMotion: "reduce" }),
      await staticOnly(browser, "save-data-desktop", {}, () =>
        Object.defineProperty(Navigator.prototype, "connection", {
          get: () => ({ saveData: true }),
          configurable: true,
        }),
      ),
      await staticOnly(browser, "reduced-motion-mobile-375", {
        reducedMotion: "reduce",
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      }),
    ];
  }
  report.failures = failures;
  writeFileSync(
    path.join(out, expectMissing ? "verify-missing.json" : "verify-homepage.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
