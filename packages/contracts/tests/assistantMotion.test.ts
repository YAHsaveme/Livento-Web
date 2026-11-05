import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as contract from "../src/assistant.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("assistant motion media is optional, decorative and never eager", () => {
  const media = contract.assistantPresentation.media;
  assert.equal(media.motionSource, null);
  assert.match(media.poster, /assistant-orb-hero\.webp$/);
  assert.deepEqual(media.video, {
    muted: true,
    loop: true,
    playsInline: true,
    autoPlay: true,
    preload: "none",
    "aria-hidden": true,
    tabIndex: -1,
    disablePictureInPicture: true,
  });
  for (const reducedMotion of [false, true]) {
    for (const saveData of [false, true]) {
      for (const failed of [false, true]) {
        assert.equal(
          contract.assistantMotionSource("/reviewed.webm", { reducedMotion, saveData, failed }),
          !reducedMotion && !saveData && !failed ? "/reviewed.webm" : null,
        );
      }
    }
  }
  assert.equal(
    contract.assistantMotionSource(null, { reducedMotion: false, saveData: false, failed: false }),
    null,
  );
});

test("motion preferences update live and release both subscriptions", () => {
  const listeners = new Map<string, () => void>();
  const removed: string[] = [];
  const preference = {
    matches: false,
    addEventListener: (_: string, fn: () => void) => listeners.set("motion", fn),
    removeEventListener: () => removed.push("motion"),
  };
  const connection = {
    saveData: false,
    addEventListener: (_: string, fn: () => void) => listeners.set("data", fn),
    removeEventListener: () => removed.push("data"),
  };
  const states: boolean[] = [];
  const cleanup = contract.observeAssistantMotion((allowed) => states.push(allowed), {
    matchMedia: () => preference,
    navigator: { connection },
  } as unknown as Window);
  preference.matches = true;
  listeners.get("motion")!();
  preference.matches = false;
  connection.saveData = true;
  listeners.get("data")!();
  connection.saveData = false;
  listeners.get("data")!();
  assert.deepEqual(states, [true, false, false, true]);
  cleanup();
  assert.deepEqual(removed.sort(), ["data", "motion"]);
});

test("apps use shared motion tokens instead of raw timing, easing, scale or depth", () => {
  const shared = read("../styles/_assistant-presentation.scss");
  for (const file of [
    "../../../apps/site/app/globals/_assistant.scss",
    "../../../apps/studio/src/site/styles/site-base/_assistant.scss",
  ]) {
    const css = read(file);
    assert.equal(css.trim(), '@use "@livento/web-contract/assistant.scss";');
    assert.doesNotMatch(css, /animation:|box-shadow:|transition:/);
  }
  assert.match(shared, /box-shadow: var\(--assistant-launcher-depth\)/);
  assert.match(shared, /box-shadow: var\(--assistant-panel-depth\)/);
  assert.match(shared, /var\(--assistant-hover-transform\)/);
});

test("shared assistant token aliases resolve to existing tokens", () => {
  const shared = read("../styles/_assistant-presentation.scss");
  const definitions = read("../styles/tokens.scss") + shared;
  for (const [, name] of shared.matchAll(/var\((--[\w-]+)/g)) {
    if (
      ["--consent-h", "--assistant-visible-height", "--assistant-viewport-bottom"].includes(name)
    ) {
      assert.ok(shared.includes(`var(${name},`), `external geometry requires fallback: ${name}`);
    } else assert.ok(definitions.includes(`${name}:`), `undefined token: ${name}`);
  }
});
