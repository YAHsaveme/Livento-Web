import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dashboard = readFileSync(
  new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(
  new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
  "utf8",
);

test("business and analytics ranges support twelve months without widening operational dashboard reads", () => {
  assert.match(dashboard, /AdminRangePreset/);
  assert.match(dashboard, /rangeQuery\(rangePreset/);
  assert.match(dashboard, /value="12m"/);
  assert.match(dashboard, /12 tháng qua/);
  assert.match(dashboard, /operationalView/);
  assert.match(dashboard, /"31d"/);
  assert.doesNotMatch(dashboard, /timeWindow\(8760\)|setHours\(8760\)/);
});

test("admin stylesheet covers keyboard, forced colors, reduced motion and commercial typography", () => {
  assert.match(styles, /font-family:[\s\S]*"Open Sans"/);
  assert.match(styles, /:focus-visible[\s\S]*outline:\s*3px/);
  assert.match(styles, /platform-admin__skip-link/);
  assert.match(styles, /forced-colors:\s*active/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
  assert.match(styles, /min-height:\s*44px/);
});

test("responsive rules cover narrow phone, tablet and wide desktop without relying on hover", () => {
  assert.match(styles, /max-width:\s*390px/);
  assert.match(styles, /min-width:\s*768px/);
  assert.match(styles, /max-width:\s*1280px/);
  assert.match(styles, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(
    styles,
    /\.platform-admin[^\n]*:hover[^\{]*\{[^\}]*display:\s*(?:block|grid|flex)/s,
  );
});

test("mobile admin navigation does not let Tailwind force the desktop tab strip visible", () => {
  const navigation = readFileSync(
    new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(navigation, /platform-admin__navigation-tabs[^\"]*\btw:flex\b/);
  assert.match(
    styles,
    /@media \(max-width:\s*767px\)[\s\S]*platform-admin__navigation-tabs[\s\S]*display:\s*none/,
  );
});

test("ocean layering never overrides the fixed skip link stacking context", () => {
  assert.match(
    styles,
    /\.platform-admin\s*>\s*:not\(\.platform-admin__ocean-backdrop\):not\(\.platform-admin__skip-link\)/,
  );
  assert.match(
    styles,
    /&__skip-link\s*\{[\s\S]*position:\s*fixed[\s\S]*z-index:\s*100[\s\S]*opacity:\s*0/,
  );
  assert.match(styles, /&__skip-link:focus-visible\s*\{[\s\S]*opacity:\s*1/);
});

test("premium actions keep semantic contrast tokens instead of cyan-ended white-text gradients", () => {
  const primary =
    styles.match(/\.platform-admin \.platform-admin__primary\s*\{[\s\S]*?\}/)?.[0] ?? "";
  assert.ok(primary, "missing premium primary action block");
  assert.match(primary, /background:\s*var\(--pa-action-bg\)/);
  assert.match(primary, /color:\s*var\(--pa-action-fg\)/);
  assert.doesNotMatch(primary, /background:\s*linear-gradient/);
  const selectedNav =
    styles
      .match(/\.platform-admin__navigation-tabs button\[aria-current="page"\]\s*\{[\s\S]*?\}/g)
      ?.at(-1) ?? "";
  assert.doesNotMatch(selectedNav, /linear-gradient/);
  const selectedTheme =
    styles
      .match(/\.platform-admin__theme-options button\[aria-pressed="true"\]\s*\{[\s\S]*?\}/g)
      ?.at(-1) ?? "";
  assert.doesNotMatch(selectedTheme, /linear-gradient/);
});

test("ocean pointer light is frame-throttled, scoped and disabled for reduced motion", () => {
  const pointerBlock = dashboard.match(/function trackOceanPointer[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(pointerBlock, /prefers-reduced-motion:\s*reduce/);
  assert.match(pointerBlock, /requestAnimationFrame/);
  assert.match(pointerBlock, /querySelector<HTMLElement>\("\.platform-admin__ocean-light"\)/);
  assert.doesNotMatch(pointerBlock, /event\.currentTarget\.style\.setProperty/);
});

test("reduced motion disables active, focus and pseudo-element interaction transforms", () => {
  const reduced =
    styles.match(/@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\n\}/g)?.join("\n") ?? "";
  assert.match(reduced, /button:active/);
  assert.match(reduced, /platform-admin__brand:focus-visible/);
  assert.match(reduced, /platform-admin__metric-card:hover::after/);
  assert.match(reduced, /\*::before|\*::after/);
});

test("hero stale state keeps an explicit warning color above hero context overrides", () => {
  assert.match(
    styles,
    /platform-admin__overview-heading[\s\S]*platform-admin__overview-stale[\s\S]*color:/,
  );
});

test("exact Livento logo is presented upright without recoloring or glow filters", () => {
  const markBlocks = styles.match(/\.platform-admin__overview-brand-mark\s*\{[\s\S]*?\}/g) ?? [];
  const imageBlocks =
    styles.match(/\.platform-admin__overview-brand-mark img\s*\{[\s\S]*?\}/g) ?? [];
  assert.match(markBlocks.at(-1) ?? "", /transform:\s*none/);
  assert.match(imageBlocks.at(-1) ?? "", /filter:\s*none/);
});

test("executive hero spans the workspace and the mobile menu trigger is desktop-hidden", () => {
  assert.match(styles, /\.platform-admin__overview-heading\s*\{[^}]*max-width:\s*none/s);
  assert.match(
    styles,
    /\.platform-admin button\.platform-admin__mobile-nav-trigger,[^{]*\{\s*display:\s*none;/,
  );
  assert.match(
    styles,
    /@media \(max-width:\s*1023px\)\s*\{[\s\S]*?\.platform-admin button\.platform-admin__mobile-nav-trigger\s*\{\s*display:\s*inline-flex;/,
  );
  assert.doesNotMatch(styles, /navigation-compact/);
});

test("reduced motion explicitly disables ocean foam animation", () => {
  const reduced =
    styles.match(/@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\n\}/g)?.join("\n") ?? "";
  assert.match(reduced, /platform-admin__wave-foam/);
});
test("forced colors replaces decorative chart strokes with system colors", () => {
  const forced = styles.match(/@media \(forced-colors:\s*active\)[\s\S]*?\n\}/)?.[0] ?? "";
  assert.match(forced, /platform-admin__chart-line/);
  assert.match(forced, /stroke:\s*CanvasText/);
  assert.match(forced, /platform-admin__chart-point/);
});
