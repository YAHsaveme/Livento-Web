import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../../apps/site/package.json", import.meta.url));
const sass = require("sass");
const postcss = require("postcss");
const compile = (file: string) =>
  postcss.parse(sass.compile(fileURLToPath(new URL(file, import.meta.url))).css);
const polish = compile("../../../apps/studio/src/styles/_ui-polish.scss");
const assistant = compile("../styles/_assistant-presentation.scss");
const openShell = ".studio-workspace-layout:has(.support-chat.is-open) > .app-shell";

// Bounded compiled-CSS contract for the actual compact-rail selectors. Media rem
// uses the initial 16px; container rem uses the computed root. Rendering is external.
function declarations(sheet: any, selectors: string[], width: number, rootSize = 16) {
  const values: Record<string, string> = {};
  const priorities: Record<string, number> = {};
  sheet.walkRules((rule: any) => {
    if (!rule.selectors.some((selector: string) => selectors.includes(selector))) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type !== "atrule") continue;
      if (!["media", "container"].includes(parent.name)) return;
      if (["(prefers-reduced-motion: reduce)", "(max-height: 31.25rem)"].includes(parent.params))
        return;
      const match = parent.params.match(/^\((min|max)-width: ([\d.]+)rem\)$/);
      assert.ok(match, `unhandled condition: ${parent.params}`);
      const size = parent.name === "media" ? width : width - 26 * rootSize;
      const limit = Number(match[2]) * (parent.name === "media" ? 16 : rootSize);
      if (match[1] === "min" ? size < limit : size > limit) return;
    }
    for (const selector of rule.selectors) {
      if (!selectors.includes(selector)) continue;
      const priority = (selector.match(/\.[\w-]+|:(?!has)[\w-]+/g) ?? []).length;
      rule.walkDecls((decl: any) => {
        if ((priorities[decl.prop] ?? -1) > priority) return;
        values[decl.prop] = decl.value;
        priorities[decl.prop] = priority;
      });
    }
  });
  return values;
}

test("assistant-open compact rail owns a centered square logout and hides idle/busy labels at 1600/1920", () => {
  for (const width of [1600, 1920]) {
    assert.equal(
      declarations(polish, [openShell], width)["grid-template-columns"],
      "5.5rem minmax(0, 1fr)",
    );
    for (const state of ["", ":disabled"]) {
      const cascade = (suffix: string) =>
        declarations(polish, [`.app-shell ${suffix}`, `${openShell} ${suffix}`], width);
      const actions = cascade(".sidebar-account-actions");
      const button = declarations(
        polish,
        [
          ".app-shell .sidebar-account-actions .sidebar-account-logout",
          `.app-shell .sidebar-account-actions .sidebar-account-logout${state}`,
          `${openShell} .sidebar-account-actions .sidebar-account-logout`,
        ],
        width,
      );
      assert.equal(actions["justify-content"], "center", `${width} ${state} alignment`);
      assert.equal(button.width, "var(--sidebar-action-size)", `${width} ${state} square`);
      assert.equal(button.height, "var(--sidebar-action-size)");
      assert.equal(button.padding, "0");
      assert.equal(
        cascade(".sidebar-account-logout span").display,
        "none",
        `${width} ${state} label`,
      );
      assert.equal(declarations(polish, [".app-shell"], width)["--sidebar-action-size"], "2.75rem");
    }
  }
});

test("panel width retains its viewport cap across desktop breakpoints and enlarged roots", () => {
  for (const width of [390, 639, 640, 768, 1024, 1440, 1600, 1920]) {
    for (const rootSize of [32, 24, 16, 10]) {
      const panel = declarations(
        assistant,
        [".livento-assistant .assistant-panel"],
        width,
        rootSize,
      );
      assert.equal(
        panel.width,
        "min(var(--assistant-panel-width), 100vw - 2 * var(--assistant-edge) - env(safe-area-inset-left) - env(safe-area-inset-right))",
        `viewport ${width}, computed root ${rootSize}: width must stay bounded`,
      );
      assert.equal(
        declarations(assistant, [":root"], width, rootSize)["--assistant-panel-width"],
        "24rem",
      );
    }
  }
});
