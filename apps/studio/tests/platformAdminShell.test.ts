import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createAdminRequestCoordinator, visibleAdminQueryState } from "../src/features/platform-admin/useAdminQuery.ts";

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
const adminStyles = readFileSync(
  new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
  "utf8",
);
const navigation = readFileSync(
  new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
  "utf8",
);

test("admin shell provides a skip link and a stable content target in login and authorized states", () => {
  assert.ok((dashboard.match(/className="platform-admin__skip-link"/g) || []).length >= 2);
  assert.ok((dashboard.match(/href="#admin-content"/g) || []).length >= 2);
  assert.ok((dashboard.match(/id="admin-content"/g) || []).length >= 2);
  assert.ok((dashboard.match(/tabIndex=\{-1\}/g) || []).length >= 2);
});

test("theme control uses accessible sun and moon icon buttons instead of visible mode text", () => {
  assert.match(themeControl, /import \{ Moon, Sun/);
  assert.match(themeControl, /icon: Sun/);
  assert.match(themeControl, /icon: Moon/);
  assert.match(themeControl, /aria-pressed=\{preference === value\}/);
  assert.match(themeControl, /aria-label=\{`\$\{label\}: \$\{description\}`\}/);
  assert.match(themeControl, /<Icon[^>]*aria-hidden="true"/);
  assert.doesNotMatch(themeControl, />\s*\{label\}\s*</);
  assert.equal(themeControl.includes("Hệ thống"), false);
  assert.match(themeControl, /<legend>Giao diện<\/legend>/);
  assert.ok((dashboard.match(/data-theme=\{resolvedTheme\}/g) || []).length >= 2);
  assert.ok((dashboard.match(/<AdminThemeControl/g) || []).length >= 2);
});

test("admin shell keeps theme choice explicit and does not follow OS color scheme", () => {
  assert.doesNotMatch(dashboard, /prefers-color-scheme/);
  assert.doesNotMatch(dashboard, /systemDark/);
  assert.doesNotMatch(dashboard, /themePreference !== "system"/);
  assert.match(dashboard, /resolveAdminTheme\(themePreference\)/);
});

test("theme preference is independent from dashboard query identity and platform token", () => {
  const keyLine = dashboard.match(/const key = ([^;]+);/)?.[1] || "";
  assert.ok(keyLine.includes("token"));
  assert.ok(keyLine.includes("queryString(query)"));
  assert.ok(!/theme/i.test(keyLine), `theme must not trigger data query identity: ${keyLine}`);
  assert.match(theme, /livento\.platform_admin\.theme/);
  assert.doesNotMatch(theme, /access_token/);
});

test("admin shell consumes semantic theme tokens instead of forcing the legacy dark palette", () => {
  assert.match(adminStyles, /@use "\.\/styles\/tokens";/);
  assert.match(adminStyles, /--pa-panel:\s*var\(--pa-surface\)/);
  assert.match(adminStyles, /--pa-cyan:\s*var\(--pa-brand-primary\)/);
  assert.doesNotMatch(adminStyles, /color-scheme:\s*dark;/);
  assert.doesNotMatch(adminStyles, /--pa-canvas:\s*#050b17/);
});

test("navigation uses stable business-readable ids, aria-current and a native compact selector", () => {
  for (const id of [
    "overview", "revenue", "users", "merchants", "feedback", "web-analytics", "studio-usage",
    "realtime", "geography", "livestream", "ai-quality", "credit-costs", "data-quality", "audit-security",
  ]) assert.ok(navigation.includes(`\"${id}\"`), `missing nav id ${id}`);
  assert.match(navigation, /aria-current=\{active === id \? "page" : undefined\}/);
  assert.match(navigation, /<select value=\{active\}/);
  assert.match(navigation, /aria-label="Khu vực quản trị"/);
});

test("desktop admin shell uses a grouped production sidebar with a compact mobile fallback", () => {
  assert.match(dashboard, /platform-admin__workspace/);
  assert.match(dashboard, /platform-admin__sidebar/);
  assert.match(dashboard, /platform-admin__main-column/);
  for (const group of ["Kinh doanh", "Phân tích", "Vận hành", "Hệ thống"])
    assert.ok(navigation.includes(group), `missing navigation group ${group}`);
  assert.match(navigation, /platform-admin__navigation-groups/);
  assert.match(navigation, /platform-admin__navigation-compact/);
  assert.match(adminStyles, /grid-template-columns:\s*clamp\(232px,\s*16vw,\s*288px\)\s+minmax\(0,\s*1fr\)/);
  assert.match(adminStyles, /@media\s*\(max-width:\s*1023px\)/);
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
async function settle() {
  await Promise.resolve();
  await new Promise<void>((resolve) => setImmediate(resolve));
}

test("request coordinator aborts stale identity/filter/view loads and only newest response can render", async () => {
  const states: { key: string; kind: string; data?: string }[] = [];
  const coordinator = createAdminRequestCoordinator<string>((state) => states.push(state));
  const oldIdentity = deferred<string>();
  const oldFilter = deferred<string>();
  const newestView = deferred<string>();
  let firstSignal: AbortSignal | undefined;
  let secondSignal: AbortSignal | undefined;
  coordinator.run("token-a|overview|7d", (signal) => {
    firstSignal = signal;
    return oldIdentity.promise;
  });
  coordinator.run("token-b|overview|31d", (signal) => {
    secondSignal = signal;
    return oldFilter.promise;
  });
  coordinator.run("token-b|revenue|31d", () => newestView.promise);
  assert.equal(firstSignal?.aborted, true);
  assert.equal(secondSignal?.aborted, true);
  oldIdentity.resolve("old identity");
  oldFilter.resolve("old filter");
  newestView.resolve("newest view");
  await settle();
  const ready = states.filter((state) => state.kind === "ready");
  assert.deepEqual(ready, [{ key: "token-b|revenue|31d", kind: "ready", data: "newest view" }]);
});

test("request coordinator maps auth/disabled/outage failures without exposing backend detail", async () => {
  const states: { key: string; kind: string }[] = [];
  const coordinator = createAdminRequestCoordinator<never>((state) => states.push(state));
  for (const [status, expected] of [[403, "forbidden"], [404, "disabled"], [503, "unavailable"]] as const) {
    coordinator.run(String(status), async () => {
      throw { status, private_detail: "must never render" };
    });
    await settle();
    assert.equal(states.at(-1)?.kind, expected);
    assert.equal(JSON.stringify(states).includes("private_detail"), false);
  }
});
test("admin query masks a ready result from a previous identity before effects run", () => {
  const old = { key: "token-a|overview|7d", kind: "ready" as const, data: "old" };
  assert.deepEqual(
    visibleAdminQueryState(old, "token-b|overview|31d", true, "token-b"),
    { key: "token-b|overview|31d", kind: "loading" },
  );
  assert.equal(visibleAdminQueryState(old, old.key, true, "token-a"), old);
  assert.deepEqual(
    visibleAdminQueryState(old, "|overview|31d", true, ""),
    { key: "|overview|31d", kind: "idle" },
  );
  assert.deepEqual(
    visibleAdminQueryState(old, "token-b|overview|31d", false, "token-b"),
    { key: "token-b|overview|31d", kind: "idle" },
  );
});
test("admin view switch moves focus to main content and announces the selected area", () => {
  assert.match(dashboard, /const adminContentRef = useRef<HTMLDivElement \| null>\(null\)/);
  assert.match(dashboard, /adminContentRef\.current\?\.focus\(\)/);
  assert.match(dashboard, /ref=\{adminContentRef\}/);
  assert.match(dashboard, /role="status"[\s\S]{0,200}aria-live="polite"/);
  assert.match(dashboard, /Khu vực quản trị:/);
});
test("admin skip link has one base styling authority", () => {
  const baseStyles = adminStyles.split("@media (forced-colors: active)")[0];
  const definitions = baseStyles.match(/(?:&__skip-link|\.platform-admin__skip-link)\s*\{/g) ?? [];
  assert.equal(definitions.length, 1);
});
test("admin query hook returns the identity-masked state, not raw stale state", () => {
  const source = readFileSync(new URL("../src/features/platform-admin/useAdminQuery.ts", import.meta.url), "utf8");
  assert.match(source, /return visibleAdminQueryState\(state, identityKey, enabled, token\);/);
  assert.doesNotMatch(source, /\n\s*return state;\s*\n\}/);
});

test("admin shell is a full-viewport grid with an edge-to-edge sticky dvh rail and no 1600px cap", () => {
  const workspace = adminStyles.match(/\.platform-admin__workspace \{[^}]*\}/)?.[0] || "";
  assert.match(workspace, /width:\s*100%/);
  assert.match(workspace, /min-height:\s*100vh;\s*min-height:\s*100dvh/);
  assert.doesNotMatch(workspace, /1600px/);
  const sidebar = adminStyles.match(/\.platform-admin__sidebar \{[^}]*\}/)?.[0] || "";
  assert.match(sidebar, /position:\s*sticky/);
  assert.match(sidebar, /height:\s*100vh;\s*height:\s*100dvh/);
  assert.match(sidebar, /border-radius:\s*0/);
  assert.match(adminStyles, /@media \(min-width: 1600px\)[\s\S]*platform-admin__metric-grid[\s\S]*auto-fit/);
  assert.ok(!adminStyles.includes("min(1440px"));
  assert.match(adminStyles, /@media \(max-width: 1023px\)[\s\S]*platform-admin__navigation-compact/);
});
