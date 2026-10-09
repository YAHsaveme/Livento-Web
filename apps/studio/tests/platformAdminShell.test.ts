import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dashboard = readFileSync(
  new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
  "utf8",
);
const themeControl = readFileSync(
  new URL("../src/features/platform-admin/AdminThemeControl.tsx", import.meta.url),
  "utf8",
);
const theme = readFileSync(
  new URL("../src/features/platform-admin/theme.ts", import.meta.url),
  "utf8",
);

test("admin shell provides a skip link and a stable content target in login and authorized states", () => {
  assert.ok((dashboard.match(/className="platform-admin__skip-link"/g) || []).length >= 2);
  assert.ok((dashboard.match(/href="#admin-content"/g) || []).length >= 2);
  assert.ok((dashboard.match(/id="admin-content"/g) || []).length >= 2);
  assert.ok((dashboard.match(/tabIndex=\{-1\}/g) || []).length >= 2);
});

test("theme control exposes System Light Dark as real pressed-state controls", () => {
  for (const label of ["Hệ thống", "Sáng", "Tối"])
    assert.ok(themeControl.includes(label), `missing visible theme choice ${label}`);
  assert.match(themeControl, /aria-pressed=\{preference === value\}/);
  assert.match(themeControl, /aria-label="Giao diện"/);
  assert.ok((dashboard.match(/data-theme=\{resolvedTheme\}/g) || []).length >= 2);
  assert.ok((dashboard.match(/<AdminThemeControl/g) || []).length >= 2);
});

test("system theme follows OS changes live and unregisters its listener", () => {
  assert.match(dashboard, /matchMedia\("\(prefers-color-scheme: dark\)"\)/);
  assert.match(dashboard, /addEventListener\("change"/);
  assert.match(dashboard, /removeEventListener\("change"/);
  assert.match(dashboard, /resolveAdminTheme\(themePreference, systemDark\)/);
});

test("theme preference is independent from dashboard query identity and platform token", () => {
  const keyLine = dashboard.match(/const key = ([^;]+);/)?.[1] || "";
  assert.ok(keyLine.includes("token"));
  assert.ok(keyLine.includes("queryString(query)"));
  assert.ok(!/theme/i.test(keyLine), `theme must not trigger data query identity: ${keyLine}`);
  assert.match(theme, /livento\.platform_admin\.theme/);
  assert.doesNotMatch(theme, /access_token/);
});
