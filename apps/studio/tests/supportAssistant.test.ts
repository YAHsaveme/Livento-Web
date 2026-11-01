import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");

test("Closed Studio assistant never owns a sticky full-width content row", () => {
  const styles = read("../src/styles/_ui-polish.scss");
  const wrapper = styles.match(/> \.livento-assistant\s*{([^}]*)}/s)?.[1] ?? "";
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
  assert.match(chat, /assistant-orb-soft\.webp/);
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
  assert.match(chat, /event\.key === "Escape"/);
  assert.match(chat, /launcherRef\.current\?\.focus\(\)/);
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
  const styles = read("../src/site/styles/site-base/_assistant.scss");
  assert.match(consent, /ResizeObserver/);
  assert.match(consent, /--consent-h/);
  assert.match(consent, /banner\.current/);
  assert.match(styles, /var\(--consent-h,\s*0rem\)/);
});

test("Studio assistant keeps a stable launcher and viewport-safe mobile geometry", () => {
  const styles = read("../src/site/styles/site-base/_assistant.scss");
  const launcher = styles.match(/\.assistant-launcher\s*{([^}]*)}/s)?.[1] ?? "";
  assert.match(launcher, /width:\s*var\(--lv-space-64\);/);
  assert.match(launcher, /height:\s*var\(--lv-space-64\);/);
  assert.doesNotMatch(launcher, /animation:/);
  assert.match(styles, /\.assistant-launcher img\s*{[^}]*animation:\s*assistant-float/s);
  assert.match(
    styles,
    /\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*right:\s*max\(var\(--assistant-edge\)/s,
  );
  assert.match(
    styles,
    /@media \(max-height: 31\.25rem\) and \(orientation: landscape\)[\s\S]*\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*inset:/s,
  );
  assert.match(
    styles,
    /\.assistant-panel\s*{[^}]*border-radius:\s*var\(--lv-r-lg\);[^}]*background:\s*linear-gradient/s,
  );
  assert.match(styles, /\.assistant-composer button\s*{[^}]*border-radius:\s*50%;/s);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
  assert.match(styles, /--studio-assistant-launcher-height/);
  assert.match(styles, /max-height:\s*calc\(\s*100dvh - var\(--assistant-panel-bottom\)/);
  assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(
    readFileSync(
      new URL("../../../packages/contracts/styles/_assistant-presentation.scss", import.meta.url),
      "utf8",
    ),
    /@media \(prefers-reduced-motion: reduce\)/,
  );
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

test("Studio reserves the measured panel column only while open", () => {
  const styles = read("../src/styles/_ui-polish.scss");
  const chat =
    read("../src/site/support/SupportChat.tsx") +
    readFileSync(new URL("../../../packages/contracts/src/assistant.ts", import.meta.url), "utf8");
  assert.match(styles, /@media \(min-width: 1024px\)/);
  assert.match(styles, /\.studio-workspace-layout:has\(\.support-chat\.is-open\)/);
  assert.match(styles, /grid-template-columns:[^;]*var\(--studio-assistant-width/);
  assert.doesNotMatch(styles, /safe-zone|margin-right|420px|344px/);
  assert.match(chat, /panelRef\.current\?\.getBoundingClientRect\(\)/);
  assert.match(chat, /observer\.observe\(panelRef\.current\)/);
  assert.match(chat, /observer\.observe\(launcherRef\.current\)/);
  assert.match(chat, /open \? \(rect\?\.width \?\? 0\) : 0/);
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
  const css =
    read("../src/site/styles/site-base/_assistant.scss") +
    readFileSync(
      new URL("../../../packages/contracts/styles/_assistant-presentation.scss", import.meta.url),
      "utf8",
    );
  assert.match(css, /data-assistant-state="scrolling"/);
  assert.match(css, /data-assistant-state="suppressed-region"/);
  assert.match(css, /:not\(:focus-visible\)/);
  assert.doesNotMatch(css, /:focus-within/);
  assert.match(css, /var\(--lv-night-1\)/);
  assert.match(css, /var\(--lv-live-night\)/);
});

test("launcher progressively consumes shared media without adding a control", () => {
  const source = read("../src/site/support/SupportChat.tsx");
  assert.equal((source.match(/className="assistant-launcher"/g) ?? []).length, 1);
  assert.match(source, /observeAssistantMotion/);
  assert.match(source, /assistantMotionSource/);
  assert.match(source, /assistantPresentation.media.poster/);
  assert.match(source, /\.\.\.assistantPresentation.media.video/);
  assert.match(source, /\.\.\.assistantPresentation.media.image/);
  assert.match(source, /onError=\{\(\) => setMediaFailed\(true\)\}/);
  assert.match(source, /onPlaying=\{\(\) => setMediaReady\(true\)\}/);
  assert.match(source, /data-assistant-media/);
  assert.doesNotMatch(source, /useEffect\(\(\) => setMediaReady/);
  assert.doesNotMatch(source, /src="[^"\n]+\.(?:mp4|webm)"/);
});
