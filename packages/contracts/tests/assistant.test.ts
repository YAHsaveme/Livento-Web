import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  assistantPresentation,
  assistantVisibilityState,
  observeAssistantVisibility,
} from "../src/assistant.ts";

test("passive attenuation preserves pointer, hover and keyboard interaction", () => {
  const styles = readFileSync(
    new URL("../styles/_assistant-presentation.scss", import.meta.url),
    "utf8",
  );
  for (const state of ["scrolling", "suppressed-region"]) {
    assert.ok(styles.includes('[data-assistant-state="' + state + '"] .assistant-launcher'));
  }
  assert.match(styles, /:focus-within/);
  assert.doesNotMatch(styles, /opacity:\s*0;\s*pointer-events:\s*none/);
});

test("keyboard focus reveals the launcher fully without a passive fade", () => {
  const styles = readFileSync(
    new URL("../styles/_assistant-presentation.scss", import.meta.url),
    "utf8",
  );
  const focus = styles.match(/\.assistant-launcher:focus-visible\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(focus, /opacity:\s*1\s*;/);
  assert.match(focus, /pointer-events:\s*auto\s*;/);
  assert.match(focus, /transition:\s*none\s*;/);
});

test("Site visual harness defaults to localhost and preserves the environment override", () => {
  const harness = readFileSync(
    new URL("../../../apps/site/tools/visual-check-shadow.mjs", import.meta.url),
    "utf8",
  );
  const expression = harness.match(/const baseURL = ([^;]+);/)?.[1];
  assert.ok(expression, "visual harness declares its base origin");
  const resolve = new Function("process", `return (${expression});`);
  assert.equal(resolve({ env: {} }), "http://localhost:4180");
  assert.equal(
    resolve({ env: { LIVENTO_VISUAL_BASE_URL: "http://localhost:5199" } }),
    "http://localhost:5199",
  );
});

test("open intent wins over every passive state", () => {
  for (const state of ["idle", "scrolling", "suppressed-region"] as const) {
    assert.equal(assistantVisibilityState(true, state), "open");
    assert.equal(assistantVisibilityState(false, state), state);
  }
  assert.equal(assistantPresentation.quickPrompts.length > 0, true);
});

test("scroll bursts restore idle; cinematic regions and all resources clean up", () => {
  const states: string[] = [];
  const timers = new Map<number, () => void>();
  let scroll: () => void = () => {};
  let intersection: (entries: { target: object; isIntersecting: boolean }[]) => void = () => {};
  let disconnected = false;
  let removed = false;
  const region = {};
  const original = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = class {
    constructor(callback: typeof intersection) {
      intersection = callback;
    }
    observe(target: object) {
      assert.equal(target, region);
    }
    disconnect() {
      disconnected = true;
    }
  } as unknown as typeof IntersectionObserver;
  const host = {
    document: {
      querySelectorAll(selector: string) {
        assert.equal(selector, assistantPresentation.interaction.suppressionSelector);
        return [region];
      },
    },
    setTimeout(callback: () => void, delay: number) {
      assert.equal(delay, assistantPresentation.interaction.scrollIdleDelayMs);
      timers.set(1, callback);
      return 1;
    },
    clearTimeout(id: number) {
      timers.delete(id);
    },
    addEventListener(
      name: string,
      callback: () => void,
      options: { passive: boolean; capture: boolean },
    ) {
      assert.equal(name, "scroll");
      assert.equal(options.passive, true);
      assert.equal(options.capture, true);
      scroll = callback;
    },
    removeEventListener(name: string, callback: () => void, capture: boolean) {
      assert.equal(name, "scroll");
      assert.equal(callback, scroll);
      assert.equal(capture, true);
      removed = true;
    },
  } as unknown as Window;
  try {
    const cleanup = observeAssistantVisibility((state) => states.push(state), host);
    scroll();
    scroll();
    assert.equal(timers.size, 1);
    timers.get(1)!();
    assert.equal(states.at(-1), "idle");
    intersection([{ target: region, isIntersecting: true }]);
    scroll();
    assert.equal(states.at(-1), "suppressed-region");
    timers.get(1)!();
    intersection([{ target: region, isIntersecting: false }]);
    assert.equal(states.at(-1), "idle");
    scroll();
    cleanup();
    assert.equal(timers.size, 0);
    assert.equal(disconnected && removed, true);
  } finally {
    globalThis.IntersectionObserver = original;
  }
});

test("shared Vietnamese copy is intact and owned by the presentation contract", () => {
  for (const value of [
    assistantPresentation.identity,
    assistantPresentation.status,
    assistantPresentation.welcome,
    assistantPresentation.privacy,
    assistantPresentation.handoff,
  ]) {
    assert.doesNotMatch(value, /[?\uFFFD]/);
    assert.match(value, /[^\x00-\x7F]/);
  }
});

test("suppression follows regions added and removed by client navigation", () => {
  let mutation: () => void = () => {};
  let intersection: (entries: { target: object; isIntersecting: boolean }[]) => void = () => {};
  let regions: object[] = [];
  const observed: object[] = [];
  const unobserved: object[] = [];
  const states: string[] = [];
  let disconnected = false;
  const previousIntersection = globalThis.IntersectionObserver;
  const previousMutation = globalThis.MutationObserver;
  globalThis.IntersectionObserver = class {
    constructor(callback: typeof intersection) {
      intersection = callback;
    }
    observe(region: object) {
      observed.push(region);
    }
    unobserve(region: object) {
      unobserved.push(region);
    }
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
  globalThis.MutationObserver = class {
    constructor(callback: () => void) {
      mutation = callback;
    }
    observe() {}
    disconnect() {
      disconnected = true;
    }
  } as unknown as typeof MutationObserver;
  const host = {
    document: {
      documentElement: {},
      querySelectorAll() {
        return regions;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    clearTimeout() {},
  } as unknown as Window;
  try {
    const cleanup = observeAssistantVisibility((state) => states.push(state), host);
    const region = {};
    regions = [region];
    mutation();
    assert.deepEqual(observed, [region]);
    intersection([{ target: region, isIntersecting: true }]);
    assert.equal(states.at(-1), "suppressed-region");
    regions = [];
    mutation();
    assert.deepEqual(unobserved, [region]);
    assert.equal(states.at(-1), "idle");
    cleanup();
    assert.equal(disconnected, true);
  } finally {
    globalThis.IntersectionObserver = previousIntersection;
    globalThis.MutationObserver = previousMutation;
  }
});

test("Site diagnostic assistant loop waits for the launcher without network idle", () => {
  const harness = readFileSync(
    new URL("../../../apps/site/tools/visual-check-shadow.mjs", import.meta.url),
    "utf8",
  );
  const diagnostic = harness.match(/catch \(error\) \{([\s\S]*?)throw error;/)?.[1];
  assert.ok(diagnostic, "visual harness retains its diagnostic catch loop");
  assert.doesNotMatch(diagnostic, /networkidle/);
  assert.match(
    diagnostic,
    /await page\.goto\(baseURL \+ "\/",\s*\{\s*waitUntil: "domcontentloaded",\s*timeout: [\d_]+,?\s*\}\);\s*await page\.locator\("\.assistant-launcher"\)\.waitFor\(\);\s*assistantEvidence\.push\(\s*await inspectAssistantStates\(/,
  );
});
