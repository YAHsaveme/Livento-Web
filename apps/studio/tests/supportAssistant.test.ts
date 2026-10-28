import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");

test("Studio always exposes one Trợ lý AI LIVENTO and removes the legacy help fallback", () => {
  const dock = read("../src/site/support/SupportDock.tsx");
  const chat = read("../src/site/support/SupportChat.tsx");
  assert.match(dock, /<SupportChat/);
  assert.doesNotMatch(
    dock,
    /VITE_LIVENTO_SUPPORT_CHAT_ENABLED|CircleHelp|support-options|Trợ giúp LIVENTO/,
  );
  assert.match(chat, />Trợ lý AI LIVENTO</);
  assert.match(chat, /Sẵn sàng hỗ trợ/);
  assert.match(chat, /Xin chào, tôi là Trợ lý AI LIVENTO/);
  assert.match(chat, /assistant-orb-hero\.webp/);
  assert.match(chat, /assistant-orb-soft\.webp/);
});

test("Studio assistant preserves transport, storage, recovery and accessibility contracts", () => {
  const chat = read("../src/site/support/SupportChat.tsx");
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
  assert.match(styles, /var\(--consent-h,\s*0px\)/);
});

test("Studio assistant keeps a stable launcher and viewport-safe mobile geometry", () => {
  const styles = read("../src/site/styles/site-base/_assistant.scss");
  const launcher = styles.match(/\.assistant-launcher\s*{([^}]*)}/s)?.[1] ?? "";
  assert.match(launcher, /width:\s*80px;/);
  assert.match(launcher, /height:\s*80px;/);
  assert.doesNotMatch(launcher, /animation:/);
  assert.match(styles, /\.assistant-launcher img\s*{[^}]*animation:\s*studio-assistant-float/s);
  assert.match(
    styles,
    /@media \(max-width: 640px\)[\s\S]*\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*left:\s*16px;[^}]*right:\s*16px;/s,
  );
  assert.match(
    styles,
    /@media \(max-height: 500px\) and \(orientation: landscape\)[\s\S]*\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*inset:/s,
  );
  assert.match(
    styles,
    /\.assistant-panel\s*{[^}]*border-radius:\s*22px;[^}]*background:\s*linear-gradient/s,
  );
  assert.match(styles, /\.assistant-composer button\s*{[^}]*border-radius:\s*50%;/s);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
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

test("Studio reserves a scoped desktop safety zone only while the assistant is open", () => {
  const styles = read("../src/site/styles/site-base/_assistant.scss");
  assert.match(
    styles,
    /@media \(min-width: 921px\)[\s\S]*body:has\(\.livento-assistant \.support-chat\.is-open\) \.app-shell-studio \.app-main\s*\{[^}]*margin-right:\s*var\(--studio-assistant-safe-zone\);/s,
  );
  assert.match(styles, /--studio-assistant-safe-zone:\s*420px;/);
  assert.match(
    styles,
    /@media \(min-width: 921px\) and \(max-width: 1180px\)[\s\S]*--studio-assistant-safe-zone:\s*344px;/s,
  );
});
