import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  createAdminRequestCoordinator,
  visibleAdminQueryState,
} from "../src/features/platform-admin/useAdminQuery.ts";
import {
  ADMIN_DRAWER_QUERY,
  trapDrawerTab,
} from "../src/features/platform-admin/useAdminNavDrawer.ts";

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
const drawerHook = readFileSync(
  new URL("../src/features/platform-admin/useAdminNavDrawer.ts", import.meta.url),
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

test("navigation keeps every business-readable destination in grouped navigation instead of a compact select", () => {
  for (const id of [
    "overview",
    "revenue",
    "users",
    "merchants",
    "feedback",
    "web-analytics",
    "studio-usage",
    "realtime",
    "geography",
    "livestream",
    "ai-quality",
    "credit-costs",
    "data-quality",
    "audit-security",
  ])
    assert.ok(navigation.includes(`\"${id}\"`), `missing nav id ${id}`);
  assert.match(navigation, /aria-current=\{active === id \? "page" : undefined\}/);
  assert.doesNotMatch(navigation, /<select value=\{active\}/);
  assert.doesNotMatch(navigation, /platform-admin__navigation-compact/);
});

test("admin shell keeps grouped desktop navigation and exposes an accessible mobile drawer", () => {
  assert.match(dashboard, /platform-admin__workspace/);
  assert.match(dashboard, /platform-admin__sidebar/);
  assert.match(dashboard, /platform-admin__main-column/);
  for (const group of ["Kinh doanh", "Phân tích", "Vận hành", "Hệ thống"])
    assert.ok(navigation.includes(group), `missing navigation group ${group}`);
  assert.match(navigation, /platform-admin__navigation-groups/);
  assert.match(dashboard, /className="platform-admin__mobile-nav-trigger"/);
  assert.match(dashboard, /aria-controls="admin-sidebar"/);
  assert.match(dashboard, /aria-expanded=\{drawer\.open\}/);
  assert.match(dashboard, /data-mobile-open=\{drawer\.open\}/);
  assert.match(dashboard, /platform-admin__mobile-nav-scrim/);
  assert.match(dashboard, /platform-admin__mobile-nav-close/);
  assert.match(
    adminStyles,
    /grid-template-columns:\s*clamp\(232px,\s*16vw,\s*288px\)\s+minmax\(0,\s*1fr\)/,
  );
  assert.match(
    adminStyles,
    /@media\s*\(max-width:\s*1023px\)[\s\S]*position:\s*fixed[\s\S]*translateX\(-/,
  );
  assert.match(adminStyles, /data-mobile-open="true"[\s\S]*translateX\(0\)/);
});

test("mobile drawer is a modal dialog with Escape, scrim, close button, inert background and focus restoration", () => {
  assert.equal(ADMIN_DRAWER_QUERY, "(max-width: 1023px)");
  assert.match(dashboard, /role=\{drawer\.modal \? "dialog" : undefined\}/);
  assert.match(dashboard, /aria-modal=\{drawer\.modal \? true : undefined\}/);
  assert.match(dashboard, /inert=\{drawer\.modal\}/);
  assert.match(dashboard, /ref=\{drawer\.triggerRef\}/);
  assert.match(dashboard, /ref=\{drawer\.closeRef\}/);
  assert.match(dashboard, /ref=\{drawer\.panelRef\}/);
  assert.match(
    dashboard,
    /className="platform-admin__mobile-nav-scrim"[^>]*onClick=\{\(\) => drawer\.close\(\)\}/,
  );
  assert.match(
    dashboard,
    /drawer\.close\(false\)/,
    "selecting a destination closes the drawer without stealing focus from the content target",
  );
  assert.match(drawerHook, /event\.key === "Escape"/);
  assert.match(drawerHook, /matchMedia\(ADMIN_DRAWER_QUERY\)/);
  assert.match(drawerHook, /triggerRef\.current\?\.focus\(\)/);
  assert.match(drawerHook, /closeRef\.current\?\.focus\(\)/);
  assert.match(drawerHook, /document\.body\.style\.overflow/);
});

test("drawer lifecycle follows authorization so expiry never leaves the scroll lock or modal state behind", () => {
  assert.ok(dashboard.includes("useAdminNavDrawer(authorized)"));
  assert.ok(drawerHook.includes("export function useAdminNavDrawer(enabled = true)"));
  assert.ok(drawerHook.includes("const modal = enabled && open && drawerViewport"));
  assert.ok(drawerHook.includes("if (open && (!enabled || !drawerViewport)) setOpen(false)"));
  const login = dashboard.indexOf("if (!authorized) {");
  assert.ok(
    login > dashboard.indexOf("useAdminNavDrawer(authorized)"),
    "the hook runs before the login early return so it can release state on expiry",
  );
});

test("drawer tab trap keeps keyboard focus inside the panel", () => {
  const nodes = ["first", "middle", "last"];
  assert.equal(trapDrawerTab(nodes, "last", false), "first");
  assert.equal(trapDrawerTab(nodes, "first", true), "last");
  assert.equal(trapDrawerTab(nodes, "middle", false), null);
  assert.equal(trapDrawerTab(nodes, "middle", true), null);
  assert.equal(trapDrawerTab(nodes, "outside", false), "first");
  assert.equal(trapDrawerTab(nodes, "outside", true), "last");
  assert.equal(trapDrawerTab([], "x", false), null);
});

test("compact select navigation is fully retired from markup and styles", () => {
  assert.doesNotMatch(adminStyles, /navigation-compact/);
  assert.doesNotMatch(navigation, /<select/);
  assert.doesNotMatch(dashboard, /navigation-compact/);
});

test("desktop rail shows all grouped destinations and scrolls internally only when the viewport is short", () => {
  const sidebar = adminStyles.match(/\.platform-admin__sidebar \{[^}]*\}/)?.[0] || "";
  assert.match(sidebar, /height:\s*100vh;\s*height:\s*100dvh/);
  assert.match(sidebar, /overflow-y:\s*auto/);
  assert.match(sidebar, /overscroll-behavior:\s*contain/);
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
  for (const [status, expected] of [
    [403, "forbidden"],
    [404, "disabled"],
    [503, "unavailable"],
  ] as const) {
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
  assert.deepEqual(visibleAdminQueryState(old, "token-b|overview|31d", true, "token-b"), {
    key: "token-b|overview|31d",
    kind: "loading",
  });
  assert.equal(visibleAdminQueryState(old, old.key, true, "token-a"), old);
  assert.deepEqual(visibleAdminQueryState(old, "|overview|31d", true, ""), {
    key: "|overview|31d",
    kind: "idle",
  });
  assert.deepEqual(visibleAdminQueryState(old, "token-b|overview|31d", false, "token-b"), {
    key: "token-b|overview|31d",
    kind: "idle",
  });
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
  const source = readFileSync(
    new URL("../src/features/platform-admin/useAdminQuery.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /return visibleAdminQueryState\(state, identityKey, enabled, token\);/);
  assert.doesNotMatch(source, /\n\s*return state;\s*\n\}/);
});

test("admin shell is a full-viewport grid with a sticky dvh rail and no 1600px cap", () => {
  const workspace = adminStyles.match(/\.platform-admin__workspace \{[^}]*\}/)?.[0] || "";
  assert.match(workspace, /width:\s*100%/);
  assert.match(workspace, /min-height:\s*100vh;\s*min-height:\s*100dvh/);
  assert.doesNotMatch(workspace, /1600px/);
  const sidebar = adminStyles.match(/\.platform-admin__sidebar \{[^}]*\}/)?.[0] || "";
  assert.match(sidebar, /position:\s*sticky/);
  assert.match(sidebar, /height:\s*100vh;\s*height:\s*100dvh/);
  assert.match(sidebar, /border-radius:\s*0/);
  assert.match(
    adminStyles,
    /\.platform-admin__metric-grid:has\(> :nth-child\(5\):last-child\)\s*\{\s*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\);?\s*\}/,
  );
  assert.ok(!adminStyles.includes("min(1440px"));
});
