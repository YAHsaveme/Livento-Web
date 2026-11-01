import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, test } from "node:test";

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("Homepage Trợ lý AI LIVENTO contract", () => {
  it("uses the real customer-support gateway with an in-memory support token", () => {
    const api = read("lib/api.ts");
    assert.match(api, /\/customer\/support\/conversations/);
    assert.match(api, /X-Support-Token/);
    assert.match(api, /let supportAccessToken\s*=\s*""/);
    assert.match(api, /sessionStorage\.setItem\(supportConversationKey/);
    assert.doesNotMatch(api, /localStorage[\s\S]{0,120}support[_A-Za-z-]*token/i);
    assert.doesNotMatch(api, /openai|anthropic|gemini|ai-livestream-commerce-vn/i);
  });

  it("renders the signature assistant identity and truthful conversation states", () => {
    const component =
      read("components/SupportDock.tsx") +
      readFileSync(
        new URL("../../../packages/contracts/src/assistant.ts", import.meta.url),
        "utf8",
      );
    assert.match(component, /assistantPresentation.identity/);
    assert.match(component, /Sẵn sàng hỗ trợ/);
    assert.match(component, /Xin chào, tôi là Trợ lý AI LIVENTO/);
    assert.match(component, /assistant-orb-hero\.webp/);
    assert.match(component, /assistant-orb-soft\.webp/);
    for (const prompt of ["Cách bắt đầu", "Gói phút", "Facebook Live", "Tài khoản"])
      assert.match(component, new RegExp(prompt));
    assert.match(component, /aria-live="polite"/);
    assert.match(component, /Thử lại/);
    assert.match(component, /Gửi yêu cầu hỗ trợ/);
    assert.match(component, /mật khẩu, mã OTP hoặc thông tin thẻ/i);
  });

  it("keeps the non-modal panel keyboard-accessible and restores launcher focus", () => {
    const component = read("components/SupportDock.tsx");
    assert.match(component, /event\.key === "Escape"/);
    assert.match(component, /launcherRef\.current\?\.focus\(\)/);
    assert.match(component, /aria-expanded=\{open\}/);
    assert.match(component, /aria-controls="livento-assistant-panel"/);
    assert.match(component, /<label htmlFor="livento-assistant-message"/);
    assert.doesNotMatch(component, /role="dialog"|aria-modal|focus-trap/i);
  });

  it("defines a stable launcher and viewport-safe mobile, landscape and reduced-motion presentation", () => {
    const styles = read("app/globals/_assistant.scss");
    const launcher = styles.match(/\.assistant-launcher\s*{([^}]*)}/s)?.[1] ?? "";
    assert.match(launcher, /width:\s*var\(--lv-space-64\);/);
    assert.match(launcher, /height:\s*var\(--lv-space-64\);/);
    assert.doesNotMatch(launcher, /animation:/);
    assert.match(styles, /\.assistant-launcher img\s*{[^}]*animation:\s*assistant-float/s);
    assert.match(styles, /bottom: var\(--assistant-dock-bottom\)/);
    assert.match(
      styles,
      /@media \(max-height: 500px\) and \(orientation: landscape\)[\s\S]*\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*inset:/s,
    );
    assert.match(styles, /body:has\(\.analytics-consent\) \.assistant-panel/);
    assert.match(
      styles,
      /\.assistant-panel\s*{[^}]*border-radius:\s*var\(--lv-r-lg\);[^}]*background:\s*linear-gradient/s,
    );
    assert.match(
      styles,
      /\.assistant-composer button\s*{[^}]*display:\s*grid;[^}]*width:\s*44px;[^}]*height:\s*44px;[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;[^}]*aspect-ratio:\s*1\s*\/\s*1;[^}]*place-items:\s*center;[^}]*border-radius:\s*50%;/s,
    );
    assert.match(
      styles,
      /\.assistant-composer button svg\s*{[^}]*display:\s*block;[^}]*width:\s*19px;[^}]*height:\s*19px;/s,
    );
    assert.match(styles, /env\(safe-area-inset-bottom\)/);
    assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\)/);
    assert.match(
      readFileSync(
        new URL("../../../packages/contracts/styles/_assistant-presentation.scss", import.meta.url),
        "utf8",
      ),
      /@media \(prefers-reduced-motion: reduce\)/,
    );
  });
});

test("assistant shares product policy and semantic visibility", () => {
  const component = read("components/SupportDock.tsx");
  assert.doesNotMatch(component, /const quickPrompts =/);
  assert.match(component, /assistantPresentation/);
  assert.match(component, /data-assistant-state/);
  assert.match(component, /observeAssistantVisibility/);
});

test("assistant depth and semantic hiding remain accessible", () => {
  const css =
    read("app/globals/_assistant.scss") +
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

test("Site uses intrinsic safe-area geometry without legacy viewport compensation", () => {
  const css = read("app/globals/_assistant.scss");
  assert.doesNotMatch(css, /\b(?:92|116|132|104)px\b/);
  assert.match(css, /--assistant-dock-bottom/);
  assert.match(css, /grid-template-rows: auto minmax\(0, 1fr\) auto/);
});

test("Site panel geometry reserves the keyboard-visible launcher and gap", () => {
  const css = read("app/globals/_assistant.scss");
  assert.equal((css.match(/--assistant-panel-bottom\s*:/g) ?? []).length, 1);
  assert.match(
    css,
    /--assistant-panel-bottom:\s*calc\(\s*var\(--assistant-dock-bottom\)\s*\+\s*var\(--lv-space-64\)\s*\+\s*var\(--lv-space-12\)\s*\)/,
  );
  const panel = css.match(/\.assistant-panel\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(panel, /bottom:\s*var\(--assistant-panel-bottom\)/);
  assert.match(panel, /max-height:\s*calc\(\s*100dvh - var\(--assistant-panel-bottom\)/);
  const landscape = css.slice(css.indexOf("@media (max-height: 500px)"));
  assert.match(landscape, /inset:[^;]*var\(--assistant-panel-bottom\)/);
  assert.match(landscape, /bottom:\s*var\(--assistant-panel-bottom\)/);
  assert.doesNotMatch(landscape, /var\(--assistant-dock-bottom\)/);
});

test("launcher progressively consumes shared media without adding a control", () => {
  const source = read("components/SupportDock.tsx");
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
