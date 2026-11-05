import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Compile the delivered shared CSS. This deterministic sizing contract is not a
// browser measurement; system Chrome acceptance remains the rendered gate.
const require = createRequire(new URL("../../../apps/site/package.json", import.meta.url));
const sass = require("sass");
const postcss = require("postcss");
const compile = (file: string) =>
  postcss.parse(sass.compile(fileURLToPath(new URL(file, import.meta.url))).css);
const css = compile("../styles/_assistant-presentation.scss");
const tokens = compile("../styles/tokens.scss");
const variables: Record<string, string> = {};
for (const sheet of [tokens, css]) {
  sheet.walkDecls(/^--/, (decl: any) => {
    variables[decl.prop] = decl.value;
  });
}

function pixels(value: string, rootSize: number): number {
  let expression = value.replace(/var\((--[\w-]+)\)/g, (_, name) => {
    assert.ok(variables[name], `undefined sizing token: ${name}`);
    return String(pixels(variables[name], rootSize));
  });
  expression = expression
    .replace(/([\d.]+)rem\b/g, (_, amount) => String(Number(amount) * rootSize))
    .replace(/px\b/g, "")
    .replace(/calc\(/g, "(");
  assert.match(expression.replace(/\b(?:max|min)\b/g, ""), /^[\d\s.,()+*/-]+$/);
  return new Function("max", "min", `return (${expression});`)(Math.max, Math.min);
}

function declarations(selectors: string[], short: boolean, reduced: boolean) {
  const result: Record<string, string> = {};
  css.walkRules((rule: any) => {
    if (!rule.selectors.some((selector: string) => selectors.includes(selector))) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== "atrule") continue;
      if (parent.name === "keyframes") return;
      if (parent.name === "media") {
        if (parent.params === "(max-height: 31.25rem)" && short) continue;
        if (parent.params === "(prefers-reduced-motion: reduce)" && reduced) continue;
        return;
      }
    }
    rule.walkDecls((decl: any) => (result[decl.prop] = decl.value));
  });
  return result;
}

test("panel entry never scales its 44px controls below their CSS layout size", () => {
  assert.match(
    declarations([".livento-assistant .assistant-panel"], false, false).animation,
    /^assistant-enter\s/,
  );
  const frames: string[] = [];
  css.walkAtRules("keyframes", (animation: any) => {
    if (animation.params !== "assistant-enter") return;
    animation.walkDecls("transform", (decl: any) => frames.push(decl.value));
  });
  assert.ok(frames.length, "exercise the real entry animation");
  for (const transform of frames) {
    const expanded = transform.replace(/var\((--[\w-]+)\)/g, (_, name) => variables[name]);
    // The failed 390px run measured 43.748748779296875 / 44 = 0.9942897449840199.
    // Checking each endpoint also prevents that intermediate shrinking scale.
    for (const [, scale] of expanded.matchAll(/scale(?:X|Y)?\(([\d.]+)\)/g)) {
      assert.ok(Number(scale) >= 1, `44px target becomes ${44 * Number(scale)}px: ${expanded}`);
    }
    assert.doesNotMatch(expanded, /matrix|perspective|rotate|scale3d|scaleZ/);
  }
});

test("every assistant interactive element has a font-independent 44px minimum on both axes", () => {
  for (const element of ["button", "a", "textarea"]) {
    const rule = declarations([`.livento-assistant ${element}`], false, false);
    for (const property of ["min-width", "min-height"]) {
      assert.ok(rule[property], `${element} needs ${property} for every current and future target`);
      for (const rootSize of [10, 13, 14, 16, 20, 24, 32]) {
        assert.ok(
          pixels(rule[property], rootSize) >= 44,
          `${element} ${property}, root ${rootSize}`,
        );
      }
    }
  }
});

test("close, launcher, send, prompts, recovery, handoff and input retain their minimum in responsive states", () => {
  const targets = [
    ["button", ".assistant-launcher"],
    ["button", ".assistant-header button"],
    ["button", ".assistant-composer button"],
    ["button", ".assistant-prompts button"],
    ["button", ".assistant-error button"],
    ["a", ".assistant-error a"],
    ["a", ".assistant-handoff a"],
    ["textarea", ".assistant-composer textarea"],
  ];
  for (const short of [false, true]) {
    for (const reduced of [false, true]) {
      for (const rootSize of [10, 13, 14, 16, 20, 24, 32]) {
        for (const [element, selector] of targets) {
          const rule = declarations(
            [`.livento-assistant ${element}`, `.livento-assistant ${selector}`],
            short,
            reduced,
          );
          for (const dimension of ["width", "height"]) {
            const minimum = pixels(rule[`min-${dimension}`] ?? "0px", rootSize);
            assert.ok(
              minimum >= 44,
              `${selector} min-${dimension}, root ${rootSize}, short ${short}`,
            );
            if (selector === ".assistant-launcher") {
              for (const state of [":active", ":hover"]) {
                const transform = declarations(
                  [`.livento-assistant ${selector}${state}`],
                  short,
                  reduced,
                ).transform;
                const expanded = transform?.replace(
                  /var\((--[\w-]+)\)/g,
                  (_, name) => variables[name],
                );
                const scale = Number(expanded?.match(/scale\(([\d.]+)\)/)?.[1] ?? 1);
                const size = Math.max(minimum, pixels(rule[dimension], rootSize));
                assert.ok(size * scale >= 44, `${selector}${state} ${dimension}`);
              }
            }
          }
        }
        // Fixed close/send tracks must grow with the same action-size rhythm.
        for (const selector of [".assistant-header", ".assistant-composer > div"]) {
          const rule = declarations([`.livento-assistant ${selector}`], short, reduced);
          assert.match(rule["grid-template-columns"], /var\(--assistant-action-size\)$/);
        }
      }
    }
  }
});
