import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertAssistantReducedMotion } from "../../../tools/assistant-acceptance.mjs";
import * as acceptance from "../../../tools/assistant-acceptance.mjs";

const require = createRequire(new URL("../../../apps/site/package.json", import.meta.url));
const sass = require("sass");
const postcss = require("postcss");
const root = fileURLToPath(new URL("../../../", import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(root, "packages/contracts/package.json"), "utf8"));
const compile = (file: string) =>
  postcss.parse(
    sass.compile(path.join(root, file), {
      importers: [
        {
          findFileUrl(url: string) {
            const prefix = "@livento/web-contract/";
            if (!url.startsWith(prefix)) return null;
            const entry = pkg.exports[`./${url.slice(prefix.length)}`];
            return entry ? pathToFileURL(path.join(root, "packages/contracts", entry)) : null;
          },
        },
      ],
    }).css,
  );

const sheets = [
  ["shared", compile("packages/contracts/styles/_assistant-presentation.scss")],
  ["Site globals", compile("apps/site/app/globals.scss")],
  ["Studio site", compile("apps/studio/src/site/site.scss")],
] as const;

// A bounded source contract for the shared assistant selectors and Site's global
// reset: importance, class/pseudo-class specificity, source order and shorthand
// resets. This is compiled-CSS evidence, not a replacement for Chrome acceptance.
function cascade(sheet: any, selectors: string[], property: string) {
  let winner = { value: "", priority: -1, selector: "" };
  sheet.walkRules((rule: any) => {
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== "atrule") continue;
      if (parent.name === "keyframes") return;
      if (parent.name === "media" && parent.params !== "(prefers-reduced-motion: reduce)") {
        // Include the desktop hover rule to exercise its reduced-motion reset.
        if (parent.params !== "(hover: hover) and (pointer: fine)") return;
      }
    }
    for (const selector of rule.selectors) {
      if (!selectors.includes(selector)) continue;
      const specificity = (selector.match(/[.:[]/g) ?? []).length;
      rule.walkDecls((decl: any) => {
        const shorthand = property.startsWith("animation-")
          ? "animation"
          : property.startsWith("transition-")
            ? "transition"
            : "";
        if (decl.prop !== property && decl.prop !== shorthand) return;
        const priority = (decl.important ? 1000 : 0) + specificity;
        if (priority < winner.priority) return;
        let value = decl.value;
        if (decl.prop === shorthand && value === "none") {
          value = property.endsWith("duration") || property.endsWith("delay") ? "0s" : "none";
        }
        winner = { value, priority, selector };
      });
    }
  });
  return winner;
}

const frozen = {
  animation: "none",
  transition: "0s",
  transitionProperty: "none",
  transitionDelay: "0s",
};

test("browser motion assertion accepts the exact global near-zero duration and CSSOM serialization", () => {
  for (const transition of ["1e-05s", "0s", "0ms", "0.01ms", "0.00001s", "0s, 1e-05s"]) {
    assert.doesNotThrow(() => assertAssistantReducedMotion([{ ...frozen, transition }]));
  }
});

test("browser motion assertion rejects real durations, animations, transition properties and delays", () => {
  for (const invalid of [
    { transition: "0.0101ms" },
    { transition: "1ms" },
    { transition: "0.24s" },
    { transition: "0s, 180ms" },
    { transition: "-1ms" },
    { transition: "NaNs" },
    { transition: "0" },
    { transition: "" },
    { transition: "0s," },
    { animation: "assistant-float" },
    { animation: "none, assistant-enter" },
    { transitionProperty: "transform" },
    { transitionProperty: "none, opacity" },
    { transitionDelay: "1s" },
    { transitionDelay: "0s, 0.1s" },
  ]) {
    assert.throws(
      () => assertAssistantReducedMotion([{ ...frozen, ...invalid }]),
      JSON.stringify(invalid),
    );
  }
});

test("compiled Site cascade reproduces 0.01ms important overriding transition none's zero duration", () => {
  const sheet = sheets[1][1];
  const selectors = ["*", ".livento-assistant .assistant-panel"];
  const duration = cascade(sheet, selectors, "transition-duration");
  assert.deepEqual(duration, { value: "0.01ms", priority: 1000, selector: "*" });
  assert.equal(cascade(sheet, selectors, "transition-property").value, "none");
  assert.equal(cascade(sheet, selectors, "animation-name").value, "none");
});

test("compiled shared and delivered app CSS freeze core/panel and disable every spatial transition", () => {
  for (const [name, sheet] of sheets) {
    for (const target of [
      ".assistant-launcher",
      ".assistant-core",
      ".assistant-core > span",
      ".assistant-panel",
      ".assistant-typing i",
    ]) {
      const selectors = ["*", `.livento-assistant ${target}`];
      const value = (property: string) => cascade(sheet, selectors, property).value;
      assertAssistantReducedMotion([
        {
          animation: value("animation-name"),
          transition: value("transition-duration"),
          transitionProperty: value("transition-property"),
          transitionDelay: value("transition-delay"),
        },
      ]);
      if ([".assistant-launcher", ".assistant-core", ".assistant-panel"].includes(target)) {
        assert.equal(value("transform"), "none", `${name} ${target}`);
      }
    }
  }
});

test("reduced-motion launcher stays spatially frozen during hover, focus and touch press", () => {
  for (const [name, sheet] of sheets) {
    for (const state of [":hover", ":focus-visible", ":active"]) {
      const selectors = [
        "*",
        ".livento-assistant .assistant-launcher",
        `.livento-assistant .assistant-launcher${state}`,
      ];
      assert.equal(cascade(sheet, selectors, "transform").value, "none", `${name} ${state}`);
    }
  }
});

test("rendered motion assertion rejects displacement, scale, transforms and missing interaction states", () => {
  assert.equal(typeof acceptance.assertAssistantLauncherStationary, "function");
  const snapshots = ["idle", "hover", "keyboard-focus", "pointer-down", "pointer-up"].map(
    (state) => ({
      state,
      left: 304,
      top: 800,
      width: 64,
      height: 64,
      transform: "none",
      translate: "none",
      rotate: "none",
      scale: "none",
    }),
  );
  assert.doesNotThrow(() => acceptance.assertAssistantLauncherStationary(snapshots));
  for (const change of [
    { left: 306 },
    { top: 798 },
    { width: 62.72 },
    { height: 62.72 },
    { transform: "matrix(0.98, 0, 0, 0.98, 0, 0)" },
    { translate: "0px -2px" },
    { rotate: "2deg" },
    { scale: "0.98" },
    { width: NaN },
  ]) {
    for (let index = 1; index < snapshots.length; index++) {
      const invalid = snapshots.map((sample, i) =>
        i === index ? { ...sample, ...change } : sample,
      );
      assert.throws(
        () => acceptance.assertAssistantLauncherStationary(invalid),
        JSON.stringify(change),
      );
    }
  }
  assert.throws(() => acceptance.assertAssistantLauncherStationary([]));
  assert.throws(() => acceptance.assertAssistantLauncherStationary(snapshots.slice(0, -1)));
});

test("reduced motion freezes gaze and eye pseudo-elements in all three compiled sheets", () => {
  for (const [name, sheet] of sheets)
    for (const pseudo of ["", "::before", "::after"]) {
      const selectors = [
        "*",
        "*::before",
        "*::after",
        ".livento-assistant .assistant-core > span" + pseudo,
        ".livento-assistant .assistant-core-face" + pseudo,
        ".livento-assistant[data-assistant-mascot] .assistant-core > span" + pseudo,
      ];
      assert.equal(
        cascade(sheet, selectors, "translate").value,
        "none",
        name + pseudo + " translate",
      );
      assert.equal(cascade(sheet, selectors, "scale").value, "none", name + pseudo + " scale");
      assert.equal(
        cascade(sheet, selectors, "animation-name").value,
        "none",
        name + pseudo + " animation",
      );
      assert.equal(
        cascade(sheet, selectors, "transition-property").value,
        "none",
        name + pseudo + " transition",
      );
    }
});

test("listening eyes cannot override reduced-motion pseudo-element scale", () => {
  for (const [name, sheet] of sheets)
    for (const pseudo of ["::before", "::after"]) {
      assert.equal(
        cascade(
          sheet,
          [
            "*" + pseudo,
            ".livento-assistant .assistant-core > span" + pseudo,
            ".livento-assistant[data-assistant-mascot=listening] .assistant-core-face" + pseudo,
            ".livento-assistant[data-assistant-mascot] .assistant-core > span" + pseudo,
          ],
          "scale",
        ).value,
        "none",
        name + pseudo,
      );
    }
});

test("speaking halo cannot override reduced-motion span animation", () => {
  for (const [name, sheet] of sheets)
    assert.equal(
      cascade(
        sheet,
        [
          "*",
          ".livento-assistant .assistant-core > span",
          ".livento-assistant[data-assistant-mascot] .assistant-core > span",
          ".livento-assistant[data-assistant-mascot=speaking] .assistant-core-halo",
        ],
        "animation-name",
      ).value,
      "none",
      name,
    );
});
