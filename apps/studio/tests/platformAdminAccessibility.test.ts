import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dashboard = readFileSync(new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url), "utf8");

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
  assert.doesNotMatch(styles, /\.platform-admin[^\n]*:hover[^\{]*\{[^\}]*display:\s*(?:block|grid|flex)/s);
});
