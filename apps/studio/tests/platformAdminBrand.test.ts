import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const tokens = readFileSync(
  new URL("../src/features/platform-admin/styles/_tokens.scss", import.meta.url),
  "utf8",
);
const styles = readFileSync(
  new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
  "utf8",
);

function themeTokens(theme: "light" | "dark") {
  const start = tokens.indexOf(`[data-theme="${theme}"]`);
  const block = tokens.slice(start, tokens.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--(pa-[\w-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: brand group headers and buttons meet WCAG AA text and boundary contrast`, () => {
    const t = themeTokens(theme);
    for (const key of [
      "pa-group-bg",
      "pa-group-fg",
      "pa-group-border",
      "pa-control-bg",
      "pa-control-fg",
      "pa-control-border",
      "pa-control-hover-bg",
      "pa-control-hover-fg",
      "pa-control-active-bg",
      "pa-control-subtle-bg",
      "pa-control-subtle-fg",
      "pa-control-subtle-border",
    ]) {
      assert.ok(t[key], `${theme} defines --${key}`);
    }
    const textPairs: [string, string, string][] = [
      ["group header", t["pa-group-fg"], t["pa-group-bg"]],
      ["tonal button", t["pa-control-fg"], t["pa-control-bg"]],
      ["tonal hover", t["pa-control-hover-fg"], t["pa-control-hover-bg"]],
      ["tonal active", t["pa-control-hover-fg"], t["pa-control-active-bg"]],
      ["nav item", t["pa-control-subtle-fg"], t["pa-control-subtle-bg"]],
      ["primary / selected", t["pa-action-fg"], t["pa-action-bg"]],
      ["primary / selected hover", t["pa-action-fg"], t["pa-action-hover-bg"]],
    ];
    for (const [name, fg, bg] of textPairs)
      assert.ok(
        contrast(fg, bg) >= 4.5,
        `${theme} ${name} text contrast ${contrast(fg, bg).toFixed(2)}`,
      );
    assert.ok(
      contrast(t["pa-control-border"], t["pa-surface"]) >= 3,
      `${theme} tonal button boundary against the surface`,
    );
    assert.ok(
      contrast(t["pa-focus"], t["pa-surface"]) >= 3,
      `${theme} focus ring against the surface`,
    );
    assert.notEqual(
      t["pa-group-bg"].toLowerCase(),
      t["pa-surface"].toLowerCase(),
      "group header has a real tinted background",
    );
  });
}

test("every Admin button takes a brand fill through one variable-driven rule with all states", () => {
  assert.match(
    styles,
    /\.platform-admin\[data-theme\] button \{[^}]*--pa-btn-bg: var\(--pa-control-bg\)[^}]*background: var\(--pa-btn-bg\)/s,
  );
  assert.match(
    styles,
    /\.platform-admin\[data-theme\] button:hover:not\(:disabled\) \{[^}]*background: var\(--pa-btn-hover-bg\)/s,
  );
  assert.match(
    styles,
    /\.platform-admin\[data-theme\] button:active:not\(:disabled\) \{[^}]*background: var\(--pa-btn-active-bg\)/s,
  );
  assert.match(styles, /\.platform-admin\[data-theme\] button:disabled \{[^}]*opacity:/s);
  assert.match(
    styles,
    /\.platform-admin\[data-theme\] button:focus-visible \{[^}]*outline: 3px solid var\(--pa-focus\)/s,
  );
  assert.match(
    styles,
    /\.platform-admin__primary,\s*\.platform-admin\[data-theme\] button\[aria-pressed="true"\],[\s\S]*?--pa-btn-bg: var\(--pa-action-bg\)/,
  );
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: sidebar text, active item and accent meet WCAG AA on the approved theme surfaces`, () => {
    const nav = readFileSync(
      new URL("../src/features/platform-admin/styles/_navigation.scss", import.meta.url),
      "utf8",
    );
    const t = themeTokens(theme);
    // Sidebar tokens only alias approved theme tokens (the brand contract bans the legacy navy/cyan).
    const alias = Object.fromEntries(
      [...tokens.matchAll(/--(pa-nav-[\w-]+):\s*var\(--(pa-[\w-]+)\)\s*;/g)].map((m) => [
        m[1],
        t[m[2]],
      ]),
    );
    for (const key of ["pa-nav-text", "pa-nav-muted", "pa-nav-active-fg"])
      for (const surface of ["pa-nav-bg", "pa-nav-bg-deep"])
        assert.ok(
          contrast(alias[key], alias[surface]) >= 4.5,
          `${theme}: ${key} on ${surface} must reach 4.5:1`,
        );
    assert.ok(contrast(alias["pa-nav-active-fg"], alias["pa-nav-active-bg"]) >= 4.5);
    assert.ok(contrast(alias["pa-nav-accent"], alias["pa-nav-bg"]) >= 3);
    assert.match(nav, /navigation-group-label|navigation-groups h2/);
    assert.doesNotMatch(nav, /text-transform:\s*uppercase/, "sidebar headings stay sentence case");
  });
}

test("no later rule leaves a generic transparent or neutral fill on Admin buttons", () => {
  assert.doesNotMatch(styles, /\.platform-admin__ghost\s*\{[^}]*background:\s*transparent/);
  assert.doesNotMatch(styles, /navigation-tabs button\s*\{[^}]*background:\s*transparent/);
  assert.doesNotMatch(
    styles,
    /mobile-nav-(trigger|close)\s*\{[^}]*background:\s*var\(--pa-surface-raised\)/,
  );
});

test("brand layer honours reduced motion and forced colors", () => {
  assert.match(
    styles,
    /prefers-reduced-motion: reduce\)\s*\{\s*\.platform-admin\[data-theme\] button:hover:not\(:disabled\) \{\s*transform: none/,
  );
  assert.match(
    styles,
    /forced-colors: active\)\s*\{\s*\.platform-admin\[data-theme\] button \{[^}]*ButtonText[^}]*ButtonFace/s,
  );
});

test("KPI grid is count-aware so five or eleven cards never leave an orphaned row", () => {
  const flat = styles.replace(/\s+/g, " ");
  assert.ok(
    flat.includes(
      ".platform-admin__metric-grid:has(> :nth-child(5):last-child) > :nth-child(n + 4) { grid-column: span 6; }",
    ),
  );
  assert.ok(
    flat.includes(
      ".platform-admin__metric-grid:has(> :nth-child(11):last-child) > :nth-last-child(-n + 3)",
    ),
  );
  assert.ok(
    flat.includes(
      ".platform-admin__metric-grid > :last-child:nth-child(odd) { grid-column: 1 / -1; }",
    ),
  );
  assert.doesNotMatch(styles, /repeat\(auto-fit, minmax\(220px, 1fr\)\)/);
});

test("five-card KPI grid at >=1600px resets both earlier span groups with equal specificity", () => {
  const flat = styles.replace(/\s+/g, " ");
  const block =
    styles.match(/@media \(min-width: 1600px\) \{([\s\S]*?)\n\}/)?.[1]?.replace(/\s+/g, " ") ?? "";
  const five = ".platform-admin__metric-grid:has(> :nth-child(5):last-child)";
  assert.ok(block.includes(`${five} { grid-template-columns: repeat(5,`));
  for (const child of ["> :nth-child(-n + 3)", "> :nth-child(n + 4)"]) {
    assert.ok(
      flat.includes(`${five} ${child} { grid-column: span`),
      `earlier ${child} span rule exists`,
    );
    assert.ok(
      block.includes(`${five} ${child} { grid-column: auto; }`),
      `1600px block resets ${child} with the identical selector`,
    );
  }
  assert.doesNotMatch(block, /!important/);
});
