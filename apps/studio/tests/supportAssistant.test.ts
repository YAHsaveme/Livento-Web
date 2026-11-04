import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");
const shared = () => read("../../../packages/contracts/styles/_assistant-presentation.scss");

test("Closed Studio assistant never owns a sticky full-width content row", () => {
  const styles = read("../src/styles/_ui-polish.scss");
  const wrapper =
    styles.match(/\.studio-workspace-layout > \.livento-assistant[^{]*{([^}]*)}/s)?.[1] ?? "";
  assert.doesNotMatch(wrapper, /position:\s*sticky|background:|border-top:|padding:/);
  assert.doesNotMatch(styles, /@media \(max-width: 1023px\)[\s\S]*\.assistant-panel/);
  for (const file of [
    "../src/styles/_ui-polish.scss",
    "../src/site/styles/site-base/_assistant.scss",
  ]) {
    assert.doesNotMatch(read(file), /\b(?:92|116|132|104)px\b/);
  }
});

test("Studio always exposes one Trợ lý AI LIVENTO and removes the legacy help fallback", () => {
  const dock = read("../src/site/support/SupportDock.tsx");
  const chat =
    read("../src/site/support/SupportChat.tsx") +
    readFileSync(new URL("../../../packages/contracts/src/assistant.ts", import.meta.url), "utf8");
  assert.match(dock, /<SupportChat/);
  assert.doesNotMatch(
    dock,
    /VITE_LIVENTO_SUPPORT_CHAT_ENABLED|CircleHelp|support-options|Trợ giúp LIVENTO/,
  );
  assert.match(chat, /assistantPresentation.identity/);
  assert.match(chat, /Sẵn sàng hỗ trợ/);
  assert.match(chat, /Xin chào, tôi là Trợ lý AI LIVENTO/);
  assert.match(chat, /assistant-orb-hero\.webp/);
  // LIVO is code-native: the identity is the shared spatial layers, not a still image.
  assert.match(chat, /assistant-core-halo/);
});

test("Studio assistant preserves transport, storage, recovery and accessibility contracts", () => {
  const chat =
    read("../src/site/support/SupportChat.tsx") +
    readFileSync(new URL("../../../packages/contracts/src/assistant.ts", import.meta.url), "utf8");
  const api = read("../src/customer/api.ts");
  assert.match(chat, /customerApi\.startConversation/);
  assert.match(chat, /customerApi\.replyConversation/);
  assert.match(api, /\/customer\/support\/conversations/);
  assert.match(api, /X-Support-Token/);
  assert.match(api, /let supportAccessToken\s*=\s*""/);
  assert.match(api, /sessionStorage\.setItem\(conversationKey/);
  assert.doesNotMatch(api, /localStorage[\s\S]{0,120}support[_A-Za-z-]*token/i);
  for (const prompt of ["Cách bắt đầu", "Gói phút", "Facebook Live", "Tài khoản"])
    assert.match(chat, new RegExp(prompt));
  assert.match(chat, /aria-live="polite"/);
  assert.match(chat, /<label htmlFor="support-message"/);
  // Escape, outside click and composer focus belong to the shared panel lifecycle helper.
  assert.match(chat, /observeAssistantPanel/);
  // Escape restores focus to whatever opened the assistant (e.g. the mobile menu item), falling
  // back to the launcher itself.
  assert.match(chat, /\(openerRef\.current \?\? launcherRef\.current\)\?\.focus\(\)/);
  assert.match(chat, /openerRef\.current = launcherRef\.current/);
  assert.match(chat, /livento:open-support/);
  assert.match(chat, /Thử lại/);
  assert.match(chat, /Gửi yêu cầu hỗ trợ/);
});

test("Studio assistant is exempt from legacy dock positioning and consent hiding", () => {
  const legacy = read("../src/styles/_ux-feedback.scss");
  const responsive = read("../src/site/styles/site-responsive.scss");
  const privacy = read("../src/site/styles/site-privacy.scss");
  assert.match(legacy, /\.support-dock\.support-dock-compact:not\(\.livento-assistant\)\s*\{/);
  assert.match(responsive, /\.support-dock:not\(\.livento-assistant\)\s*\{/);
  assert.match(
    privacy,
    /body:has\(\.analytics-consent\) \.support-dock\.support-dock-compact:not\(\.livento-assistant\)/,
  );
});

test("Studio consent publishes its measured height so the assistant can avoid overlap", () => {
  const consent = read("../src/components/StudioAnalyticsConsent.tsx");
  const styles = read("../src/site/styles/site-base/_assistant.scss") + shared();
  assert.match(consent, /ResizeObserver/);
  assert.match(consent, /--consent-h/);
  assert.match(consent, /banner\.current/);
  assert.match(styles, /var\(--consent-h,\s*0rem\)/);
});

test("Studio assistant keeps a stable launcher and viewport-safe mobile geometry", () => {
  // Single visual owner: the Studio stylesheet only imports the shared presentation.
  assert.match(
    read("../src/site/styles/site-base/_assistant.scss"),
    /^@use "@livento\/web-contract\/assistant\.scss";\s*$/,
  );
  const styles = shared();
  const launcher = styles.match(/\.assistant-launcher\s*{([^}]*)}/s)?.[1] ?? "";
  assert.match(launcher, /width:\s*var\(--lv-space-64\);/);
  assert.match(launcher, /height:\s*var\(--lv-space-64\);/);
  assert.doesNotMatch(launcher, /animation:/);
  assert.match(styles, /\.assistant-core\s*{[^}]*animation:\s*assistant-float/s);
  assert.match(
    styles,
    /\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*right:\s*max\(var\(--assistant-edge\)/s,
  );
  assert.match(styles, /@media \(max-height: 31\.25rem\)/);
  assert.match(
    styles,
    /\.assistant-panel\s*{[^}]*border-radius:\s*var\(--lv-r-lg\);[^}]*background:\s*linear-gradient/s,
  );
  assert.match(styles, /\.assistant-composer button\s*{[^}]*border-radius:\s*50%;/s);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
  assert.match(styles, /max-height:\s*calc\(\s*var\(--assistant-visible-height, 100dvh\)/);
  assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
});

test("Studio keeps the real assistant reachable in guided mobile layouts", () => {
  const guidedMobile = read("../src/components/studio/guided-studio/_media-max-width-700px.scss");
  assert.doesNotMatch(
    guidedMobile,
    /body:has\(\.app-shell-studio\) \.support-dock\s*\{[^}]*display:\s*none;/s,
  );
  assert.match(
    guidedMobile,
    /body:has\(\.app-shell-studio\) \.support-dock:not\(\.livento-assistant\)\s*\{[^}]*display:\s*none;/s,
  );
});

test("Studio reserves a deterministic panel column only while open", () => {
  const styles = read("../src/styles/_ui-polish.scss");
  const chat =
    read("../src/site/support/SupportChat.tsx") +
    readFileSync(new URL("../../../packages/contracts/src/assistant.ts", import.meta.url), "utf8");
  // Wide layouts reserve the same panel-width token the fixed panel uses; a closed dock reserves none.
  assert.match(styles, /@media \(min-width: 80rem\)/);
  assert.match(styles, /\.studio-workspace-layout:has\(\.support-chat\.is-open\)/);
  assert.match(styles, /grid-template-columns:[^;]*var\(--assistant-panel-width\)/);
  assert.doesNotMatch(styles, /safe-zone|margin-right|420px|344px/);
  // The root is one named aside; no measurement feeds back into the layout.
  assert.match(chat, /is-open/);
  assert.doesNotMatch(chat, /--studio-assistant-width/);
});

test("assistant shares product policy and semantic visibility", () => {
  const component =
    read("../src/site/support/SupportChat.tsx") +
    readFileSync(new URL("../../../packages/contracts/src/assistant.ts", import.meta.url), "utf8");
  assert.doesNotMatch(component, /const quickPrompts =/);
  assert.match(component, /assistantPresentation/);
  assert.match(component, /data-assistant-state/);
  assert.match(component, /observeAssistantVisibility/);
});

test("assistant depth and semantic hiding remain accessible", () => {
  const css = read("../src/site/styles/site-base/_assistant.scss") + shared();
  assert.match(css, /data-assistant-state="scrolling"/);
  assert.match(css, /data-assistant-state="suppressed-region"/);
  // Passive context softens the orb but never removes it from pointer or keyboard interaction.
  assert.match(css, /opacity:\s*0\.72;\s*pointer-events:\s*auto/);
  assert.doesNotMatch(css, /opacity:\s*0;\s*pointer-events:\s*none/);
  assert.match(css, /var\(--lv-night-1\)/);
  assert.match(css, /var\(--lv-live-night\)/);
});

test("launcher renders the shared code-native core without adding a control", () => {
  const source = read("../src/site/support/SupportChat.tsx");
  assert.equal((source.match(/className="assistant-launcher"/g) ?? []).length, 1);
  assert.match(source, /assistantPresentation\.spatialLayers\.map/);
  assert.match(source, /observeAssistantGaze/);
  assert.match(source, /assistantMascotState/);
  assert.match(source, /data-assistant-mascot/);
  assert.doesNotMatch(source, /<(?:img|video)\b/);
  assert.doesNotMatch(source, /src="[^"\n]+\.(?:mp4|webm)"/);
});

test("Studio in-flow public dock keeps the open panel above page content", () => {
  const polish = read("../src/styles/_ui-polish.scss");
  const inFlow = polish.slice(polish.indexOf("Mobile first: on public pages"));
  assert.match(inFlow, /position:\s*static;/);
  assert.match(inFlow, /#root > \.livento-assistant \.assistant-panel\s*\{[^}]*z-index:\s*90;/s);
});

test("mobile Studio opens one semantic assistant root from the TopBar menu without a portal", () => {
  const layout = read("../src/components/layout.tsx");
  const chat = read("../src/site/support/SupportChat.tsx");
  const app = read("../src/App.tsx");
  // Mobile first: no launcher slot or portal; the menu entry dispatches the open event.
  assert.doesNotMatch(layout, /studio-assistant-launcher-slot/);
  assert.doesNotMatch(chat, /createPortal|matchMedia|MutationObserver/);
  assert.match(layout, /onClick=\{onSupport\}/);
  assert.match(
    app,
    /onSupport=\{\(\) => window\.dispatchEvent\(new Event\("livento:open-support"\)\)\}/,
  );
  assert.match(chat, /window\.addEventListener\("livento:open-support", openSupport\)/);
  assert.match(chat, /window\.removeEventListener\("livento:open-support", openSupport\)/);
  // One named aside owns the gaze/viewport lifecycles directly and is the only ref consumer.
  assert.match(chat, /<aside[\s\S]*ref=\{rootRef\}/);
  assert.equal((chat.match(/ref=\{rootRef\}/g) ?? []).length, 1);
  assert.match(chat, /aria-label=\{assistantPresentation\.identity\}/);
});

test("logout visual ownership is consolidated with compact action sizing", () => {
  const owner = read("../src/styles/_ui-polish.scss");
  assert.doesNotMatch(
    read("../src/styles/_customer-ready.scss") + read("../src/styles/_empty-state.scss"),
    /sidebar-account-logout/,
  );
  assert.match(owner, /--sidebar-action-size:\s*2.75rem/);
  assert.match(owner, /\.sidebar-account-actions \.sidebar-account-logout/);
  assert.match(owner, /\.sidebar-account-logout span\s*\{[^}]*display:\s*none/s);
});
