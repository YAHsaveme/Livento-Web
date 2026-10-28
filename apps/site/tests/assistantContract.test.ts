import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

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
    const component = read("components/SupportDock.tsx");
    assert.match(component, />Trợ lý AI LIVENTO</);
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
    assert.match(launcher, /width:\s*80px;/);
    assert.match(launcher, /height:\s*80px;/);
    assert.doesNotMatch(launcher, /animation:/);
    assert.match(styles, /\.assistant-launcher img\s*{[^}]*animation:\s*assistant-float/s);
    assert.match(
      styles,
      /@media \(max-width: 640px\)[\s\S]*\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*left:\s*16px;[^}]*right:\s*16px;/s,
    );
    assert.match(
      styles,
      /@media \(max-height: 500px\) and \(orientation: landscape\)[\s\S]*\.assistant-panel\s*{[^}]*position:\s*fixed;[^}]*inset:/s,
    );
    assert.match(styles, /body:has\(\.analytics-consent\) \.assistant-panel/);
    assert.match(
      styles,
      /\.assistant-panel\s*{[^}]*border-radius:\s*22px;[^}]*background:\s*linear-gradient/s,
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
    assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  });
});
