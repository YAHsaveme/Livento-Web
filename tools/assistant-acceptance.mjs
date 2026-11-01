import { assistantPresentation } from "../packages/contracts/src/assistant.ts";
import assert from "node:assert/strict";

export function assertAssistantMedia(media, requireFallback = false) {
  assert.equal(media.launcherCount, 1, "exactly one launcher");
  assert.ok(media.accessibleName, "launcher has an accessible name");
  for (const key of ["decoded", "decorative", "lazy", "lowPriority"])
    assert.equal(media.image?.[key], true, `poster: ${key}`);
  assert.ok(media.lcpEntries > 0, "non-LCP check requires captured LCP evidence");
  assert.equal(media.launcherWasLcp, false, "assistant must not become LCP");
  if (requireFallback) {
    assert.equal(media.mediaState, "poster");
    assert.equal(media.image.visible, true);
    assert.equal(media.video, null, "fallback must not request motion");
  }
  if (media.video) {
    for (const key of ["muted", "loop", "playsInline", "decorative", "poster"])
      assert.equal(media.video[key], true, `video: ${key}`);
    assert.equal(media.video.controls, false);
    assert.equal(media.video.tabIndex, -1);
    assert.equal(media.video.preload, "none");
  }
}

async function inspectAssistantMedia(page, requireFallback) {
  await page.waitForFunction(() => {
    const image = document.querySelector(".assistant-launcher img");
    return image?.complete && image.naturalWidth > 0;
  });
  const media = await page.evaluate(async () => {
    const launcher = document.querySelector(".assistant-launcher");
    const image = launcher.querySelector("img");
    const video = launcher.querySelector("video");
    const entries = [];
    const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()));
    observer.observe({ type: "largest-contentful-paint", buffered: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    entries.push(...observer.takeRecords());
    observer.disconnect();
    return {
      launcherCount: document.querySelectorAll(".assistant-launcher").length,
      accessibleName: launcher.getAttribute("aria-label"),
      mediaState: launcher.dataset.assistantMedia,
      image: {
        decoded: image.complete && image.naturalWidth > 0,
        decorative: image.alt === "" && image.getAttribute("aria-hidden") === "true",
        lazy: image.loading === "lazy", lowPriority: image.fetchPriority === "low",
        visible: getComputedStyle(image).visibility === "visible",
      },
      video: video ? {
        muted: video.muted, loop: video.loop, playsInline: video.playsInline,
        decorative: video.getAttribute("aria-hidden") === "true",
        controls: video.controls, tabIndex: video.tabIndex, preload: video.preload,
        poster: video.getAttribute("poster")?.endsWith("assistant-orb-hero.webp"),
      } : null,
      lcpEntries: entries.length,
      launcherWasLcp: entries.some((entry) => entry.element && launcher.contains(entry.element)),
    };
  });
  assertAssistantMedia(media, requireFallback);
  return media;
}

/** Shared browser assertions; caller owns runtime, viewport and evidence paths. */
export async function inspectAssistantStates(page, screenshotPath) {
  const root = page.locator("[data-assistant-state]");
  const launcher = page.locator(".assistant-launcher");
  const state = (expected) =>
    page.waitForFunction(
      (expected) =>
        document.querySelector("[data-assistant-state]")?.dataset.assistantState === expected,
      expected,
    );
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await state("idle");
  const media = await inspectAssistantMedia(page, !assistantPresentation.media.motionSource);
  await launcher.focus();
  assert.equal(await launcher.evaluate((e) => getComputedStyle(e).opacity), "1");
  await launcher.evaluate((e) => e.blur());
  await page.evaluate(() => {
    const scrollable = [document.scrollingElement, ...document.querySelectorAll("*")].find(
      (element) =>
        element &&
        element.scrollHeight > element.clientHeight &&
        (element === document.scrollingElement ||
          /auto|scroll/.test(getComputedStyle(element).overflowY)),
    );
    if (!scrollable) throw new Error("No real scroll container in assistant acceptance fixture");
    scrollable.scrollBy(0, 32);
  });
  await state("scrolling");
  await state("idle");
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector(".assistant-launcher")).opacity === "1",
  );
  const region = page.locator(assistantPresentation.interaction.suppressionSelector);
  const hasRegion = (await region.count()) > 0;
  if (hasRegion) {
    await region.scrollIntoViewIfNeeded();
    await state("suppressed-region");
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector(".assistant-launcher")).opacity === "0",
    );
    await launcher.focus();
    await launcher.press("Enter");
    await state("open");
    await page.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
    await page.locator(".assistant-header button").click();
    await state("suppressed-region");
    await page.waitForFunction(() => {
      const launcher = document.querySelector(".assistant-launcher");
      return document.activeElement === launcher && !launcher.matches(":focus-visible") &&
        getComputedStyle(launcher).opacity === "0" &&
        getComputedStyle(launcher).pointerEvents === "none";
    });
  }
  await launcher.focus();
  await launcher.press("Enter");
  await state("open");
  await page.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
  // Enable Send without submitting a message, then follow the actual Tab order.
  await page.locator(".assistant-composer textarea").fill("Keyboard geometry acceptance");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(".assistant-composer button").evaluate((e) => e === document.activeElement), true);
  await page.keyboard.press("Tab");
  assert.equal(await launcher.evaluate((e) => e === document.activeElement && e.matches(":focus-visible")), true);
  assert.equal(await launcher.evaluate((e) => getComputedStyle(e).opacity), "1");
  await state("open");
  const overlaps = await launcher.evaluate((launcher) => {
    const a = launcher.getBoundingClientRect();
    return [".assistant-panel", ".assistant-composer button", ".assistant-composer > small"].map((selector) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing acceptance target: ${selector}`);
      const b = element.getBoundingClientRect();
      return { selector, overlap: Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
        Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) };
    });
  });
  assert.ok(overlaps.every((item) => !item.overlap), JSON.stringify(overlaps));
  await page.locator(".assistant-composer textarea").fill("");
  const bounds = await page.locator(".assistant-panel").evaluate((panel) => {
    const r = panel.getBoundingClientRect();
    const consent = document.querySelector(".analytics-consent")?.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: innerWidth,
      height: innerHeight,
      overflow: document.documentElement.scrollWidth > innerWidth,
      consentOverlap:
        !!consent &&
        Math.min(r.right, consent.right) > Math.max(r.left, consent.left) &&
        Math.min(r.bottom, consent.bottom) > Math.max(r.top, consent.top),
    };
  });
  assert.ok(!bounds.overflow && !bounds.consentOverlap, JSON.stringify(bounds));
  assert.ok(
    bounds.left >= 0 &&
      bounds.right <= bounds.width + 1 &&
      bounds.top >= 0 &&
      bounds.bottom <= bounds.height + 1,
    JSON.stringify(bounds),
  );
  await page.screenshot({ path: screenshotPath });
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.activeElement === document.querySelector(".assistant-launcher"),
  );
  assert.equal(await page.locator(".assistant-panel").count(), 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() =>
    document.querySelector(".assistant-launcher")?.dataset.assistantMedia === "poster" &&
    !document.querySelector(".assistant-launcher video"),
  );
  const reducedMedia = await inspectAssistantMedia(page, true);
  await launcher.press("Enter");
  await state("open");
  const motion = await page
    .locator(".assistant-launcher, .assistant-launcher img, .assistant-panel")
    .evaluateAll((elements) =>
      elements.map((e) => ({
        animation: getComputedStyle(e).animationName,
        transform: getComputedStyle(e).transform,
      })),
    );
  for (const item of motion) {
    assert.equal(item.animation, "none");
    assert.equal(item.transform, "none");
  }
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  return {
    width: bounds.width,
    bounds,
    suppressionRegionTested: hasRegion,
    states: ["idle", "scrolling", "post-idle", ...(hasRegion ? ["pointer-close-suppressed"] : []), "open", "Tab-to-launcher-no-overlap", "Escape", "reduced-motion"],
    motion,
    media,
    reducedMedia,
  };
}
