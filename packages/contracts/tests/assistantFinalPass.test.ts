import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assistantPresentation } from "../src/assistant.ts";
const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const apps = [
  "../../../apps/site/components/SupportDock.tsx",
  "../../../apps/studio/src/site/support/SupportChat.tsx",
];
const styles = [
  "../../../apps/site/app/globals/_assistant.scss",
  "../../../apps/studio/src/site/styles/site-base/_assistant.scss",
];

test("both assistants consume shared presentation copy and safe error recovery", () => {
  const keys = [
    "openLabel",
    "closeLabel",
    "connectionFallback",
    "introHeading",
    "introHelper",
    "promptsLabel",
    "loadingText",
    "handoffHeading",
    "composerLabel",
    "composerPlaceholder",
    "sendLabel",
    "retryLabel",
    "supportLabel",
    "emailLabel",
    "customerLabel",
    "agentLabel",
  ];
  for (const key of keys) {
    assert.equal(
      typeof assistantPresentation[key as keyof typeof assistantPresentation],
      "string",
      key,
    );
    for (const app of apps)
      assert.ok(read(app).includes(`assistantPresentation.${key}`), `${app}: ${key}`);
  }
  for (const app of apps) {
    const source = read(app);
    const recovery = source.match(/className="assistant-error"[\s\S]*?\) : null}/)?.[0] ?? "";
    assert.match(recovery, /sendMessage\(lastAttempt \|\| value\)/);
    assert.match(recovery, /href=\{?(?:migrationHref\()?"\/lien-he"/);
    assert.match(recovery, /assistantPresentation.supportLabel/);
    assert.doesNotMatch(source, /sendError\.message/);
    assert.doesNotMatch(source, /(?:aria-label|placeholder)="[^"\x00-\x7f]/);
  }
});

test("shared assistant owns reduced motion and eased hover transform", () => {
  const shared = read("../styles/_assistant-presentation.scss");
  assert.equal((shared.match(/prefers-reduced-motion/g) ?? []).length, 1);
  assert.match(shared, /transition:\s*[^;]*transform var\(--lv-motion-fast\)/);
  const reduced = shared.slice(shared.indexOf("@media (prefers-reduced-motion"));
  for (const selector of [
    ".assistant-launcher:hover",
    ".assistant-launcher img",
    ".assistant-launcher-ring",
    ".assistant-panel",
    ".assistant-typing i",
  ])
    assert.ok(reduced.includes(selector));
  assert.match(reduced, /animation: none/);
  assert.match(reduced, /transition: none/);
  assert.match(reduced, /transform: none/);
  for (const file of styles) {
    const source = read(file);
    assert.doesNotMatch(source, /prefers-reduced-motion/);
    assert.doesNotMatch(
      source.match(/\.assistant-launcher\s*\{([^}]*)\}/)?.[1] ?? "",
      /transition:/,
    );
  }
});

test("Studio assistant SCSS contains no raw pixel literals", () => {
  assert.doesNotMatch(read(styles[1]), /(?:\d*\.)?\d+px\b/);
});
