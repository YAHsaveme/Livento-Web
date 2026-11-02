import { assistantPresentation } from "../packages/contracts/src/assistant.ts";
import assert from "node:assert/strict";

export function assertAssistantCore(core) {
  assert.equal(core.launcherCount, 1, "exactly one launcher");
  assert.ok(core.accessibleName, "launcher has an accessible name");
  assert.equal(core.mediaCount, 0, "identity uses no image or video");
  assert.equal(core.decorative, true, "spatial identity is decorative");
  assert.deepEqual(core.layers, [...assistantPresentation.spatialLayers]);
  assert.ok(core.width >= 44 && core.height >= 44, "stable touch target");
  assert.equal(core.pointerEvents, "auto", "pointer always usable");
  assert.ok(core.opacity > 0, "launcher always visible");
}

export async function inspectAssistantCore(page) {
  const core = await page.locator(".assistant-launcher").evaluate((launcher) => ({
    launcherCount: document.querySelectorAll(".assistant-launcher").length,
    accessibleName: launcher.getAttribute("aria-label"),
    mediaCount: launcher.querySelectorAll("img, video, picture").length,
    decorative: launcher.querySelector(".assistant-core")?.getAttribute("aria-hidden") === "true",
    layers: [...launcher.querySelectorAll(".assistant-core > span")].map(
      (layer) => layer.className,
    ),
    width: launcher.getBoundingClientRect().width,
    height: launcher.getBoundingClientRect().height,
    pointerEvents: getComputedStyle(launcher).pointerEvents,
    opacity: Number(getComputedStyle(launcher).opacity),
  }));
  assertAssistantCore(core);
  return core;
}

export function assertAssistantReducedMotion(motion) {
  // Site's pre-existing universal reduced-motion reset uses 0.01ms !important.
  // It overrides transition:none's duration (Chrome serializes it as 1e-05s),
  // but not its transition-property:none. Keep that exact ceiling, no animation
  // names, no transition properties and zero delay; do not accept visible motion.
  const durations = (value, ceiling) =>
    value.split(",").every((part) => {
      const match = part.trim().match(/^(\d*\.?\d+(?:e[+-]?\d+)?)(ms|s)$/i);
      if (!match) return false;
      const ms = Number(match[1]) * (match[2].toLowerCase() === "s" ? 1000 : 1);
      return Number.isFinite(ms) && ms >= 0 && ms <= ceiling;
    });
  assert.ok(motion.length > 0, "reduced-motion inspection must find the assistant");
  for (const item of motion) {
    assert.equal(item.animation, "none", JSON.stringify(item));
    assert.equal(item.transitionProperty, "none", JSON.stringify(item));
    assert.ok(durations(item.transition, 0.01), JSON.stringify(item));
    assert.ok(durations(item.transitionDelay, 0), JSON.stringify(item));
  }
}

export function assertAssistantLauncherStationary(snapshots) {
  assert.deepEqual(
    snapshots.map((sample) => sample.state),
    ["idle", "hover", "keyboard-focus", "pointer-down", "pointer-up"],
    "measure every reduced-motion interaction state",
  );
  const baseline = snapshots[0];
  for (const sample of snapshots) {
    for (const property of ["left", "top", "width", "height"]) {
      assert.ok(
        Number.isFinite(sample[property]) && Math.abs(sample[property] - baseline[property]) <= 0.1,
        `launcher ${property} changed: ${JSON.stringify(snapshots)}`,
      );
    }
    for (const property of ["transform", "translate", "rotate", "scale"]) {
      assert.equal(sample[property], baseline[property], JSON.stringify(snapshots));
    }
  }
}

export async function inspectAssistantLauncherStationary(page) {
  const launcher = page.locator(".assistant-launcher");
  const snapshots = [];
  const sample = async (state) => {
    // Observe painted states after style/layout and the following render frame.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    snapshots.push(
      await launcher.evaluate((element, state) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          state,
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          transform: style.transform,
          translate: style.translate,
          rotate: style.rotate,
          scale: style.scale,
        };
      }, state),
    );
  };
  assert.equal(
    await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
    true,
  );
  await page.mouse.move(0, 0);
  await launcher.evaluate((element) => element.blur());
  await sample("idle");
  await launcher.hover();
  assert.equal(await launcher.evaluate((element) => element.matches(":hover")), true);
  await sample("hover");
  await page.mouse.move(0, 0);
  await launcher.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  assert.equal(
    await launcher.evaluate(
      (element) => element === document.activeElement && element.matches(":focus-visible"),
    ),
    true,
  );
  await sample("keyboard-focus");
  await launcher.hover();
  await page.mouse.down();
  try {
    assert.equal(await launcher.evaluate((element) => element.matches(":active")), true);
    await sample("pointer-down");
  } finally {
    // Release off the control to avoid activating its click/open handler.
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
  assert.equal(await launcher.evaluate((element) => element.matches(":active")), false);
  await sample("pointer-up");
  assertAssistantLauncherStationary(snapshots);
  return snapshots;
}

/** Shared real pointer/keyboard assertions. Caller owns runtime and viewport. */
export async function inspectAssistantStates(page, screenshotPath) {
  const launcher = page.locator(".assistant-launcher");
  const state = (expected) =>
    page.waitForFunction(
      (expected) =>
        document.querySelector("[data-assistant-state]")?.dataset.assistantState === expected,
      expected,
    );
  const openByPointer = async () => {
    await inspectAssistantCore(page);
    await launcher.click();
    await state("open");
    await page.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
  };
  const close = async () => {
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () => document.activeElement === document.querySelector(".assistant-launcher"),
    );
    assert.equal(await page.locator(".assistant-panel").count(), 0);
  };
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await state("idle");
  const core = await inspectAssistantCore(page);
  await openByPointer();
  await close();
  await page.mouse.move(0, 0);
  await launcher.evaluate((e) => e.blur());
  await page.evaluate(() => {
    const scroller = [document.scrollingElement, ...document.querySelectorAll("*")].find(
      (e) =>
        e &&
        e.scrollHeight > e.clientHeight + 64 &&
        (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY)),
    );
    if (!scroller) throw Error("No real scroll container for acceptance");
    let direction = 1;
    window.__assistantScrollTest = setInterval(() => {
      scroller.scrollBy(0, 32 * direction);
      direction *= -1;
    }, 40);
  });
  try {
    await state("scrolling");
    await openByPointer();
  } finally {
    await page.evaluate(() => clearInterval(window.__assistantScrollTest));
  }
  await close();
  const region = page.locator(assistantPresentation.interaction.suppressionSelector);
  const hasRegion = (await region.count()) > 0;
  if (hasRegion) {
    await region.scrollIntoViewIfNeeded();
    await state("suppressed-region");
    await launcher.evaluate((e) => e.blur());
    await page.mouse.move(0, 0);
    await openByPointer();
    await close();
    await launcher.press("Enter");
    await state("open");
    await page.locator(".assistant-header button").click();
    await page.waitForFunction(
      () => document.activeElement === document.querySelector(".assistant-launcher"),
    );
    await inspectAssistantCore(page);
  }
  await launcher.press("Enter");
  await state("open");
  await page.locator(".assistant-composer textarea").fill("Keyboard geometry acceptance");
  await page.keyboard.press("Tab");
  assert.equal(
    await page.locator(".assistant-composer button").evaluate((e) => e === document.activeElement),
    true,
  );
  await page.keyboard.press("Tab");
  assert.equal(await launcher.evaluate((e) => e === document.activeElement), true);
  await page.locator(".assistant-composer textarea").fill("");
  const bounds = await page.locator(".assistant-panel").evaluate((panel) => {
    const r = panel.getBoundingClientRect();
    const a = document.querySelector(".assistant-launcher").getBoundingClientRect();
    const consent = document.querySelector(".analytics-consent")?.getBoundingClientRect();
    const overlap = (b) =>
      !!b &&
      Math.min(r.right, b.right) > Math.max(r.left, b.left) &&
      Math.min(r.bottom, b.bottom) > Math.max(r.top, b.top);
    const close = panel.querySelector(".assistant-header button").getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: innerWidth,
      height: innerHeight,
      overflow: document.documentElement.scrollWidth > innerWidth,
      launcherOverlap: overlap(a),
      consentOverlap: overlap(consent),
      closeWidth: close.width,
      closeHeight: close.height,
    };
  });
  assert.ok(
    !bounds.overflow && !bounds.consentOverlap && !bounds.launcherOverlap,
    JSON.stringify(bounds),
  );
  assert.ok(
    bounds.left >= 0 &&
      bounds.right <= bounds.width + 1 &&
      bounds.top >= 0 &&
      bounds.bottom <= bounds.height + 1,
    JSON.stringify(bounds),
  );
  assert.ok(bounds.closeWidth >= 44 && bounds.closeHeight >= 44, JSON.stringify(bounds));
  await page.screenshot({ path: screenshotPath });
  await close();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await launcher.press("Enter");
  await state("open");
  const motion = await page
    .locator(".assistant-launcher, .assistant-core, .assistant-core > span, .assistant-panel")
    .evaluateAll((elements) =>
      elements.map((e) => {
        const style = getComputedStyle(e);
        return {
          element: e.className,
          animation: style.animationName,
          transition: style.transitionDuration,
          transitionProperty: style.transitionProperty,
          transitionDelay: style.transitionDelay,
        };
      }),
    );
  assertAssistantReducedMotion(motion);
  await close();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  return {
    width: bounds.width,
    bounds,
    suppressionRegionTested: hasRegion,
    states: [
      "idle-pointer",
      "scroll-pointer",
      ...(hasRegion ? ["suppressed-pointer", "suppressed-keyboard"] : []),
      "Tab-to-launcher",
      "Escape-focus",
      "reduced-motion",
    ],
    core,
    motion,
  };
}
export function assertAssistantGazeTracking(samples) {
  const expected = {
    left: [-1, 0],
    right: [1, 0],
    up: [0, -1],
    down: [0, 1],
    diagonal: [0.707, 0.707],
    partial: [0.438, 0],
    center: [0, 0],
    leave: [0, 0],
    blur: [0, 0],
    hidden: [0, 0],
    reduced: [0, 0],
    touch: [0, 0],
  };
  for (const [direction, [x, y]] of Object.entries(expected)) {
    const sample = samples.find((item) => item.direction === direction);
    assert.ok(sample, `missing gaze direction: ${direction}`);
    assert.ok(Number.isFinite(sample.x) && Number.isFinite(sample.y), direction);
    assert.ok(
      Math.abs(sample.x - x) <= 0.08 && Math.abs(sample.y - y) <= 0.08,
      JSON.stringify(sample),
    );
    assert.ok(Math.hypot(sample.x, sample.y) <= 1.01, `gaze exceeds circular range: ${direction}`);
  }
}

/** Actual cursor movement; centered presentation fixture gives all directions room. */
export async function inspectAssistantGaze(page, touchSample) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const fixture = await page.addStyleTag({
    content: `
    .livento-assistant.support-dock.support-dock-compact { right: 45% !important; bottom: 45% !important; }
    .livento-assistant .assistant-panel { right: 35% !important; top: 40% !important; bottom: auto !important; }
    .livento-assistant .assistant-launcher { transition: none !important; transform: none !important; }
  `,
  });
  const launcher = page.locator(".assistant-launcher");
  const samples = [];
  const measure = (selector) =>
    page.locator(selector).evaluate((core) => {
      const face = core.querySelector(".assistant-core-face");
      const c = core.getBoundingClientRect(),
        f = face.getBoundingClientRect();
      return {
        x: (f.left - c.left) / (c.width * 0.047),
        y: (f.top - c.top) / (c.height * 0.039),
        cx: c.left + c.width / 2,
        cy: c.top + c.height / 2,
        width: c.width,
        height: c.height,
        pointerEvents: getComputedStyle(face).pointerEvents,
        translate: getComputedStyle(face).translate,
      };
    });
  const settled = async (selector) => {
    // Poll actual geometry until the CSS-prop writer has converged.
    let last,
      stable = 0;
    for (let i = 0; i < 100; i++) {
      const next = await measure(selector);
      if (last && Math.abs(next.x - last.x) < 0.001 && Math.abs(next.y - last.y) < 0.001) stable++;
      else stable = 0;
      if (stable >= 4) return next;
      last = next;
      await page.waitForTimeout(30);
    }
    throw Error("gaze did not settle: " + selector);
  };
  const directions = async (selector) => {
    const origin = await measure(selector),
      result = [];
    for (const [direction, dx, dy] of [
      ["left", -300, 0],
      ["right", 300, 0],
      ["up", 0, -300],
      ["down", 0, 300],
      ["diagonal", 300, 300],
      ["partial", 60, 0],
      ["center", 0, 0],
    ]) {
      await page.mouse.move(origin.cx + dx, origin.cy + dy);
      const sample = await settled(selector);
      assert.equal(sample.pointerEvents, "none");
      result.push({ direction, x: sample.x, y: sample.y });
    }
    return result;
  };
  try {
    await page.mouse.move(1, 1);
    const box = await launcher.boundingBox();
    samples.push(...(await directions(".assistant-launcher .assistant-core")));
    for (const [direction, target, event] of [
      ["leave", "document.documentElement", "pointerleave"],
      ["blur", "window", "blur"],
    ]) {
      await page.mouse.move(100, 100);
      await settled(".assistant-launcher .assistant-core");
      await page.evaluate(
        ({ target, event }) =>
          (target === "window" ? window : document.documentElement).dispatchEvent(new Event(event)),
        { target, event },
      );
      const sample = await settled(".assistant-launcher .assistant-core");
      samples.push({ direction, x: sample.x, y: sample.y });
    }
    const after = await launcher.boundingBox();
    for (const key of ["x", "y", "width", "height"])
      assert.ok(Math.abs(box[key] - after[key]) < 0.1, "gaze moved launcher target");
    await launcher.click();
    await page.locator(".assistant-panel").evaluate(async (e) => {
      await Promise.all(e.getAnimations().map((a) => a.finished));
    });
    const header = await settled(".assistant-header .assistant-core");
    assert.ok(
      Math.abs(header.x) + Math.abs(header.y) > 0.1,
      "new header adopts last mouse sample immediately",
    );
    const headerSamples = await directions(".assistant-header .assistant-core");
    const beforeBurst = await page.evaluate(() => ({ ...window.__assistantGazeStats }));
    assert.ok(beforeBurst.requested > 0, "instrumentation observes gaze frames");
    await page.evaluate(() => {
      window.__assistantGazeStats.perFrame = {};
    });
    for (let i = 0; i < 100; i++) await page.mouse.move(100 + i * 4, 300 + (i % 2) * 40);
    await settled(".assistant-header .assistant-core");
    const afterBurst = await page.evaluate(() => ({ ...window.__assistantGazeStats }));
    assert.ok(afterBurst.requested > beforeBurst.requested);
    assert.ok(
      afterBurst.requested - beforeBurst.requested <=
        afterBurst.executed - beforeBurst.executed + 1,
    );
    assert.ok(
      Object.values(afterBurst.perFrame).every((count) => count <= 4),
      "at most four inline writes per frame",
    );
    await page.waitForTimeout(300);
    assert.equal(
      await page.evaluate(() => window.__assistantGazeStats.requested),
      afterBurst.requested,
      "settled gaze requests no more frames for 300ms",
    );
    for (const [state, variant] of Object.entries(assistantPresentation.mascot.eyeVariantByState)) {
      await page.locator(".livento-assistant").evaluate((root, state) => {
        root.dataset.assistantMascot = state;
      }, state);
      const visible = await page
        .locator(".assistant-header .assistant-core-face")
        .evaluateAll((eyes) =>
          eyes.filter((e) => Number(getComputedStyle(e).opacity) === 1).map((e) => e.className),
        );
      assert.equal(visible.length, 1, state);
      assert.ok(
        variant === "face"
          ? visible[0] === "assistant-core-face"
          : visible[0].includes("face-" + variant),
        state,
      );
    }
    await page.locator(".livento-assistant").evaluate((root) => {
      root.dataset.assistantMascot = "listening";
    });
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.mouse.move(100, 100);
    const hidden = await measure(".assistant-launcher .assistant-core");
    samples.push({ direction: "hidden", x: hidden.x, y: hidden.y });
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.mouse.move(120, 120);
    const reduced = await measure(".assistant-launcher .assistant-core");
    samples.push({ direction: "reduced", x: reduced.x, y: reduced.y });
    assert.equal(reduced.translate, "none");
    assert.equal(
      await page.locator(".livento-assistant").getAttribute("data-assistant-gaze"),
      "off",
    );
    for (const [state, variant] of Object.entries(assistantPresentation.mascot.eyeVariantByState)) {
      await page.locator(".livento-assistant").evaluate((root, state) => {
        root.dataset.assistantMascot = state;
      }, state);
      const values = await page.locator(".assistant-header .assistant-core").evaluate((core) => ({
        eyes: [...core.querySelectorAll(".assistant-core-face")]
          .filter((e) => Number(getComputedStyle(e).opacity) === 1)
          .map((e) => ({
            className: e.className,
            transition: getComputedStyle(e).transitionProperty,
          })),
        animations: [...core.children].map((e) => getComputedStyle(e).animationName),
      }));
      assert.equal(values.eyes.length, 1, state);
      assert.ok(
        variant === "face"
          ? values.eyes[0].className === "assistant-core-face"
          : values.eyes[0].className.includes("face-" + variant),
        state,
      );
      assert.equal(values.eyes[0].transition, "none");
      assert.ok(
        values.animations.every((animation) => animation === "none"),
        "all reduced state layers frozen: " + state,
      );
    }
    for (const pseudo of ["::before", "::after"]) {
      const values = await page
        .locator(".assistant-launcher .assistant-core-face")
        .first()
        .evaluate((e, pseudo) => {
          const s = getComputedStyle(e, pseudo);
          return {
            animation: s.animationName,
            scale: s.scale,
            translate: s.translate,
            transition: s.transitionProperty,
          };
        }, pseudo);
      assert.deepEqual(values, {
        animation: "none",
        scale: "none",
        translate: "none",
        transition: "none",
      });
    }
    await page.keyboard.press("Escape");
    samples.push(touchSample);
    assertAssistantGazeTracking(samples);
    for (const sample of headerSamples) {
      const launcherSample = samples.find((s) => s.direction === sample.direction);
      assert.ok(
        Math.abs(sample.x - launcherSample.x) < 0.08 &&
          Math.abs(sample.y - launcherSample.y) < 0.08,
        "header " + sample.direction,
      );
    }
    return {
      samples,
      headerSamples,
      stationary: true,
      burst: {
        requested: afterBurst.requested - beforeBurst.requested,
        executed: afterBurst.executed - beforeBurst.executed,
        writes: afterBurst.writes - beforeBurst.writes,
        quiescentMs: 300,
      },
    };
  } finally {
    await fixture.evaluate((e) => e.remove());
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}
