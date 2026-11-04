import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");

test("Studio routes approved operational imagery into high-traffic module headers", () => {
  const layout = read("../src/components/layout.tsx");
  for (const asset of [
    "studio-ai-host-voice.webp",
    "studio-script-products.webp",
    "studio-analytics.webp",
    "studio-operator-commerce.webp",
  ]) {
    assert.match(layout, new RegExp(asset.replace(".", "\\.")));
  }
  assert.match(layout, /className="module-header-art"/);
  assert.doesNotMatch(layout, /className="eyebrow"/);
});

test("Studio applies the release visual layer after prior console styles", () => {
  const main = read("../src/main.tsx");
  const app = read("../src/App.tsx");
  assert.ok(
    main.indexOf('"./styles/_customer-ready.scss"') > main.indexOf('"./styles/_p1-console.scss"'),
  );
  assert.match(app, /data-module=\{activeModule\}/);
});

test("Studio release layer preserves scanability, state clarity and responsive contracts", () => {
  const styles = read("../src/styles/_customer-ready.scss");
  assert.match(styles, /\.app-shell\s*{[\s\S]*--lv-release-panel:/);
  assert.match(styles, /\.nav-item\.active/);
  assert.match(styles, /\.module-header-art/);
  assert.match(styles, /livento-logoAsset-3\.svg/);
  assert.match(styles, /\.studio-fault-card/);
  assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(styles, /@media \(pointer: coarse\)/);
  assert.match(styles, /@media \(max-width: 700px\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(styles, /transition:\s*all|#[a-f\d]{6}[^\n]*(purple|violet)/i);
});

test("Studio sidebar partitions fixed brand, independently scrolling navigation and pinned footer", () => {
  const layout = read("../src/components/layout.tsx");
  const root = read("../src/styles/_root.scss");
  const release = read("../src/styles/_customer-ready.scss");
  assert.match(layout, /className="sidebar-navigation-region"/);
  assert.match(layout, /className="sidebar-footer"/);
  assert.match(layout, /className="advanced-nav-group"/);
  assert.match(layout, /accountControls\?: ReactNode/);
  assert.match(
    layout,
    /<div className="sidebar-footer">[\s\S]*connection-tile[\s\S]*\{accountControls\}/,
  );
  assert.match(root, /\.sidebar\s*{[\s\S]*position:\s*sticky;[\s\S]*top:\s*0;/);
  assert.match(release, /\.app-shell \.sidebar\s*{[\s\S]*height:\s*100dvh;/);
  assert.match(release, /\.app-shell \.sidebar\s*{[\s\S]*min-height:\s*100dvh;/);
  assert.match(release, /\.app-shell \.sidebar\s*{[\s\S]*overflow:\s*hidden;/);
  assert.match(release, /\.app-shell\s*{[\s\S]*padding-bottom:\s*0;/);
  assert.match(release, /\.app-shell \.app-main\s*{[\s\S]*padding-bottom:\s*64px;/);
  assert.match(
    release,
    /\.app-shell \.sidebar-navigation-region\s*{[\s\S]*flex:\s*1 1 auto;[\s\S]*min-height:\s*0;[\s\S]*overflow-y:\s*auto;[\s\S]*overscroll-behavior-y:\s*contain;[\s\S]*scrollbar-width:\s*thin;/,
  );
  assert.match(release, /\.app-shell \.sidebar-footer\s*{[\s\S]*flex:\s*0 0 auto;/);
  assert.doesNotMatch(release, /\.app-shell \.sidebar-footer\s*{[\s\S]*margin-top:\s*auto/);
});

test("Studio keeps a persistent compact rail and sticky mobile navigation", () => {
  const responsive = read("../src/styles/_empty-state.scss");
  const release = read("../src/styles/_customer-ready.scss");
  const mobile = responsive.slice(
    responsive.indexOf("@media (max-width: 920px)"),
    responsive.indexOf("@media (max-width: 640px)"),
  );
  assert.match(mobile, /\.sidebar\s*{[\s\S]*position:\s*sticky;[\s\S]*top:\s*0;/);
  assert.doesNotMatch(mobile, /\.sidebar\s*{[\s\S]*position:\s*static;/);
  assert.match(release, /@media \(min-width: 921px\) and \(max-width: 1180px\)/);
  assert.match(
    release,
    /\.app-shell-studio\s*{[\s\S]*grid-template-columns:\s*288px minmax\(0, 1fr\)/,
  );
  assert.match(release, /grid-template-columns:\s*88px minmax\(0, 1fr\)/);
  assert.match(release, /\.sidebar-account-avatar/);
  assert.match(read("../src/styles/_ui-polish.scss"), /\.sidebar-account-logout/);
  assert.doesNotMatch(release, /\.sidebar-account-logout/);
  assert.match(release, /\.module-nav \.nav-item\s*{[\s\S]*min-width:\s*44px;/);
  assert.match(release, /\.advanced-nav > summary\s*{[\s\S]*width:\s*44px;/);
});

test("Studio resolves real account identity once and separates topbar from sidebar controls", () => {
  const app = read("../src/App.tsx");
  const account = read("../src/components/AccountControls.tsx");
  assert.match(
    app,
    /const activeMember\s*=\s*members\.find\([\s\S]*member\.tenant_id === activeTenantID && member\.user_id === api\.userID,[\s\S]*\) \?\? null;/,
  );
  assert.match(
    app,
    /const activeWorkspace = workspaces\.find\(\(workspace\) => workspace\.id === activeTenantID\) \?\? null;/,
  );
  assert.match(app, /variant="topbar"/);
  assert.match(app, /variant="sidebar"/);
  const setup = app.slice(
    app.indexOf('if (studioPhase === "setup")'),
    app.indexOf('if (studioPhase !== "ready")'),
  );
  assert.match(setup, /\{topbarAccountControls\}[\s\S]*\{sidebarAccountControls\}/);
  assert.match(app, /accountControls=\{sidebarAccountControls\}/);
  assert.match(account, /variant:\s*"topbar" \| "sidebar"/);
  assert.match(account, /member\?: WorkspaceMember \| null/);
  assert.match(account, /workspaceName\?: string/);
  assert.match(account, /member\?\.full_name\?\.trim\(\)/);
  assert.match(account, /member\?\.email\?\.trim\(\)/);
  assert.match(account, /Tài khoản LIVENTO/);
  assert.match(account, /className="sidebar-account-avatar"/);
  assert.match(account, /className="sidebar-account-logout"/);
});

test("authenticated Studio action clusters share a 44px alignment contract", () => {
  const styles = read("../src/styles/_customer-ready.scss");
  for (const selector of ["button-row", "command-actions", "top-actions", "member-actions"])
    assert.match(styles, new RegExp(`\\.${selector}[\\s\\S]*align-items:\\s*center;`));
  assert.match(styles, /\.app-shell \.icon-action[\s\S]*width:\s*44px;[\s\S]*height:\s*44px;/);
  assert.match(styles, /min-width:\s*44px;[\s\S]*min-height:\s*44px;/);
  assert.match(styles, /\.member-actions select[\s\S]*min-height:\s*44px;/);
  assert.match(styles, /@media \(max-width: 639px\)[\s\S]*flex-wrap:\s*wrap;/);
});

test("closed Studio assistant is structurally isolated in a dedicated responsive rail", () => {
  const styles = read("../src/styles/_ui-polish.scss");
  assert.match(
    styles,
    /--studio-assistant-launcher-size:\s*max\(var\(--lv-space-64\), 2\.75rem\);/,
  );
  assert.match(
    styles,
    /--studio-assistant-visual-gutter:\s*calc\(var\(--lv-space-32\) \+ var\(--lv-space-8\)\);/,
  );
  assert.match(
    styles,
    /--studio-assistant-rail-width:\s*calc\(var\(--studio-assistant-launcher-size\) \+ var\(--studio-assistant-visual-gutter\)\);/,
  );
  // Mobile first: the rail exists only above 700px, so a phone keeps full-width content.
  const rail = styles.split("@media (min-width: 701px)")[1]?.split("@media (max-width: 700px)")[0];
  assert.ok(rail, "rail is scoped to widths above the 700px mobile breakpoint");
  assert.match(
    rail,
    /\.studio-workspace-layout\s*\{[\s\S]*display:\s*grid;[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+var\(--studio-assistant-rail-width\)/,
  );
  assert.match(
    rail,
    /> \.support-chat[\s\S]*position:\s*fixed;[\s\S]*inset:\s*0 0 0 auto;[\s\S]*width:\s*var\(--studio-assistant-rail-width\);[\s\S]*height:\s*100dvh;/,
  );
  assert.match(styles, /\.studio-workspace-layout:has\(\.support-chat\.is-open\)/);
});

test("mobile Studio keeps full-width content and opens the assistant from the TopBar menu", () => {
  const styles = read("../src/styles/_ui-polish.scss");
  const mobile = styles
    .split("@media (max-width: 700px)")[1]
    ?.split("@media (min-width: 80rem)")[0];
  assert.ok(mobile);
  assert.doesNotMatch(
    mobile,
    /grid-template-columns|--studio-assistant-rail-width|height:\s*100dvh/,
  );
  assert.match(
    mobile,
    /\.studio-workspace-layout > \.livento-assistant \.assistant-launcher\s*\{[^}]*display:\s*none/s,
  );
  const layout = read("../src/components/layout.tsx");
  assert.match(layout, /onClick=\{onSupport\}/);
  assert.match(layout, /Trợ lý AI LIVENTO/);
  assert.doesNotMatch(layout, /studio-assistant-launcher-slot/);
});

test("sidebar decoration cannot overflow the shell once the assistant rail narrows it (<=920px)", () => {
  const release = read("../src/styles/_customer-ready.scss");
  const tablet = release
    .split("@media (max-width: 920px)")[1]
    ?.split("@media (max-width: 700px)")[0];
  assert.ok(tablet, "920px block exists before the phone block");
  assert.match(tablet, /\.app-shell \.sidebar::before\s*\{[^}]*display:\s*none;/s);
});

test("phone sidebar footer track grows with enlarged root type instead of overflowing the shell", () => {
  const release = read("../src/styles/_customer-ready.scss");
  const phone = release.split("Give primary navigation its own phone row")[1];
  assert.ok(phone, "phone block exists");
  // The logout target is rem-based (2.75rem), so its track cannot be a fixed 44px.
  assert.match(
    phone,
    /\.app-shell \.sidebar\s*\{[^}]*grid-template-columns:\s*44px minmax\(0, 1fr\) minmax\(var\(--sidebar-action-size, 44px\), auto\);/s,
  );
});
