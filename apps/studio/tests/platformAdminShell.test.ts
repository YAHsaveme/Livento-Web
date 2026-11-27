import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  createAdminRequestCoordinator,
  visibleAdminQueryState,
} from "../src/features/platform-admin/useAdminQuery.ts";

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

test("theme control exposes one icon action for the opposite resolved theme on login and shell", () => {
  assert.equal((themeControl.match(/<button\b/g) || []).length, 1);
  assert.ok(!themeControl.includes("choices.map"), "theme toggle must not render three choices");
  assert.ok(themeControl.includes("Chuyển sang giao diện sáng"));
  assert.ok(themeControl.includes("Chuyển sang giao diện tối"));
  assert.ok(themeControl.includes("Sun") && themeControl.includes("Moon"));
  assert.ok(
    (dashboard.match(/<AdminThemeControl theme=\{resolvedTheme\}/g) || []).length === 2,
    "login and shell must toggle from the same resolved theme, including system preference",
  );
  assert.doesNotMatch(themeControl, /�/);
  assert.ok((dashboard.match(/data-theme=\{resolvedTheme\}/g) || []).length >= 2);
  assert.ok((dashboard.match(/<AdminThemeControl/g) || []).length >= 2);
});

test("theme icon executes both directions with accessible labels and decorative Lucide icons", async () => {
  const { createRequire } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const require = createRequire(import.meta.url);
  const transformed = require("rolldown/experimental").transformSync(
    "AdminThemeControl.tsx",
    themeControl,
    {
      jsx: { runtime: "classic" },
    },
  );
  assert.deepEqual(transformed.errors, [], "real TSX must compile before exercising the button");
  const compiled = transformed.code
    .replace(/^import[^;]+;\s*/gm, "")
    .replace("export function", "function");
  const AdminThemeControl = runInNewContext(`${compiled}; AdminThemeControl`, {
    React: require("react"),
    Sun: require("lucide-react").Sun,
    Moon: require("lucide-react").Moon,
  });
  for (const [theme, next, icon, label] of [
    ["dark", "light", "Sun", "Chuyển sang giao diện sáng"],
    ["light", "dark", "Moon", "Chuyển sang giao diện tối"],
  ]) {
    const changes: string[] = [];
    const element = AdminThemeControl({ theme, onChange: (value: string) => changes.push(value) });
    assert.equal(element.type, "button", "exactly one native theme button");
    assert.equal(element.props["aria-label"], label);
    assert.equal(element.props.children.type, require("lucide-react")[icon]);
    assert.equal(element.props.children.props["aria-hidden"], "true");
    element.props.onClick();
    assert.deepEqual(changes, [next]);
  }
});

test("header groups theme and logout under a shared action cluster", () => {
  const header = dashboard.slice(
    dashboard.indexOf('<header className="platform-admin__header">'),
    dashboard.indexOf("</header>"),
  );
  assert.ok(
    /className="platform-admin__header-actions"[\s\S]*<AdminThemeControl[\s\S]*<LogOut[\s\S]*<\/button>\s*<\/div>/.test(
      header,
    ),
    "theme and logout must share one header action cluster",
  );
});

test("system theme follows OS changes only while preference is system and unregisters its listener", () => {
  assert.match(dashboard, /matchMedia\("\(prefers-color-scheme: dark\)"\)/);
  assert.match(dashboard, /if \(themePreference !== "system"\) return/);
  assert.match(dashboard, /addEventListener\("change"/);
  assert.match(dashboard, /removeEventListener\("change"/);
  assert.match(dashboard, /\}, \[themePreference\]\);/);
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

test("admin shell consumes semantic theme tokens instead of forcing the legacy dark palette", () => {
  assert.match(adminStyles, /@use "\.\/styles\/tokens";/);
  assert.match(adminStyles, /--pa-panel:\s*var\(--pa-surface\)/);
  assert.match(adminStyles, /--pa-cyan:\s*var\(--pa-brand-primary\)/);
  assert.doesNotMatch(adminStyles, /color-scheme:\s*dark;/);
  assert.doesNotMatch(adminStyles, /--pa-canvas:\s*#050b17/);
});

test("navigation uses stable business-readable ids, aria-current and a native compact selector", () => {
  for (const id of [
    "overview",
    "revenue",
    "users",
    "merchants",
    "customer-care",
    "web-analytics",
    "studio-usage",
    "geography",
    "livestream",
    "ai-quality",
    "notifications",
    "credit-costs",
    "avatars",
    "authoring-settings",
    "data-quality",
    "audit-security",
  ])
    assert.ok(navigation.includes(`\"${id}\"`), `missing nav id ${id}`);
  assert.match(navigation, /aria-current=\{active === id \? "page" : undefined\}/);
  assert.match(navigation, /<select value=\{active\}/);
  assert.match(navigation, /aria-label="Khu vực quản trị"/);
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

// Execute the shell's real session closures without loading TSX, styles or a browser.
// The promise is controllable; session notifications are synchronous, as in session.ts.
async function sessionHarness(initialToken = "operator-a") {
  const { stripTypeScriptTypes } = await import("node:module");
  let currentToken = initialToken;
  const listeners = new Set<() => void>();
  const effects: (() => void | (() => void))[] = [];
  const pending = deferred<string>();
  const session = {
    read: () => currentToken,
    set: (value: string) => {
      currentToken = value;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const prefix = dashboard
    .split("export function PlatformAdminDashboard() {")[1]
    .split("\n  const query =")[0];
  const logout = dashboard.match(
    /className="platform-admin__ghost"\s+onClick=\{\(\) => \{([\s\S]*?)\}\}/,
  )?.[1];
  assert.ok(logout, "logout handler must exist");
  const code = stripTypeScriptTypes(
    `function shell() { ${prefix}\n return { signIn, creds, logout() { ${logout} } }; }`,
    { mode: "strip" },
  );
  const shell = new Function(
    "useSyncExternalStore",
    "useState",
    "useRef",
    "useEffect",
    "platformSession",
    "loginPlatformAdmin",
    "hasPlatformClaim",
    "readAdminThemePreference",
    "resolveAdminTheme",
    "setAdminThemePreference",
    "rangeQuery",
    "fullNavigationItems",
    "window",
    "PlatformReadError",
    "useAdminNavDrawer",
    `${code}; return shell();`,
  )(
    (_subscribe, read) => read(),
    (value) => [typeof value === "function" ? value() : value, () => {}],
    (value) => ({ current: value }),
    (effect) => effects.push(effect),
    session,
    () => pending.promise,
    () => true,
    () => "system",
    () => "light",
    () => {},
    () => ({ from: "2026-10-01T00:00:00Z", to: "2026-10-02T00:00:00Z", bucket: "day" }),
    [],
    { matchMedia: () => ({ matches: false }) },
    class extends Error {},
    () => ({ open: false, modal: false, dismiss: () => {} }),
  );
  const cleanups = effects
    .map((effect) => effect())
    .filter((cleanup) => typeof cleanup === "function");
  return { shell, session, pending, unmount: () => cleanups.forEach((cleanup) => cleanup()) };
}

test("H1 pending renewal cannot restore session or memory credentials after logout", async () => {
  const { shell, session, pending, unmount } = await sessionHarness();
  const work = shell.signIn("fixture@example.test", "fixture-only");
  shell.logout();
  pending.resolve("renewed-operator-a");
  await work;
  assert.equal(session.read(), "");
  assert.equal(shell.creds.current, null);
  unmount();
});

test("H1 pending initial login is invalidated by logout", async () => {
  const { shell, session, pending, unmount } = await sessionHarness("");
  const work = shell.signIn("fixture@example.test", "fixture-only");
  shell.logout();
  pending.resolve("operator-a");
  await work;
  assert.equal(session.read(), "");
  assert.equal(shell.creds.current, null);
  unmount();
});

test("H1 identity replacement invalidates a pending renewal, including replacement back to the original token", async () => {
  const { shell, session, pending, unmount } = await sessionHarness();
  const work = shell.signIn("fixture@example.test", "fixture-only");
  session.set("operator-b");
  session.set("operator-a");
  pending.resolve("renewed-operator-a");
  await work;
  assert.equal(session.read(), "operator-a");
  assert.equal(shell.creds.current, null);
  unmount();
});

test("H1 unmount invalidates pending login and cached credentials", async () => {
  const { shell, session, pending, unmount } = await sessionHarness();
  const work = shell.signIn("fixture@example.test", "fixture-only");
  unmount();
  pending.resolve("renewed-operator-a");
  await work;
  assert.equal(session.read(), "operator-a");
  assert.equal(shell.creds.current, null);
});

test("H1 a still-current renewal succeeds and retains memory-only renewal credentials", async () => {
  const { shell, session, pending, unmount } = await sessionHarness();
  const work = shell.signIn("fixture@example.test", "fixture-only");
  pending.resolve("renewed-operator-a");
  await work;
  assert.equal(session.read(), "renewed-operator-a");
  assert.deepEqual(shell.creds.current, {
    email: "fixture@example.test",
    password: "fixture-only",
  });
  assert.match(dashboard, /platformTokenExpiresAt\(token\) - Date\.now\(\) - 60000/);
  unmount();
  assert.equal(shell.creds.current, null);
});
