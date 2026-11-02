import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, test } from "node:test";

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const shared = () =>
  readFileSync(
    new URL("../../../packages/contracts/styles/_assistant-presentation.scss", import.meta.url),
    "utf8",
  );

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
    // LIVO is code-native: the identity is the shared spatial layers, not a still image.
    assert.match(component, /assistant-core-halo/);
    assert.match(component, /assistant-core-orbit assistant-core-orbit-rear/);
    for (const prompt of ["Cách bắt đầu", "Gói phút", "Facebook Live", "Tài khoản"])
      assert.match(component, new RegExp(prompt));
    assert.match(component, /aria-live="polite"/);
    assert.match(component, /Thử lại/);
    assert.match(component, /Gửi yêu cầu hỗ trợ/);
    assert.match(component, /mật khẩu, mã OTP hoặc thông tin thẻ/i);
  });

  it("keeps the non-modal panel keyboard-accessible and restores launcher focus", () => {
    const component = read("components/SupportDock.tsx");
    // Escape, outside click and composer focus belong to the shared panel lifecycle helper.
    assert.match(component, /observeAssistantPanel/);
    // Escape restores focus to whatever opened the assistant (header/menu entry), else the launcher.
    assert.match(component, /\(openerRef\.current \?\? launcherRef\.current\)\?\.focus\(\)/);
    assert.match(component, /openerRef\.current = launcherRef\.current/);
    assert.match(component, /livento:open-support/);
    assert.match(component, /aria-expanded=\{open\}/);
    assert.match(component, /aria-controls="livento-assistant-panel"/);
    assert.match(component, /<label htmlFor="livento-assistant-message"/);
    assert.doesNotMatch(component, /role="dialog"|aria-modal|focus-trap/i);
  });

  it("defines a stable launcher and viewport-safe mobile, landscape and reduced-motion presentation", () => {
    // The shared presentation is the single visual owner; the Site file only imports it.
    assert.match(
      read("app/globals/_assistant.scss"),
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
      /inset: auto max\(var\(--assistant-edge\), env\(safe-area-inset-right\)\) var\(--assistant-dock-bottom\)/,
    );
    assert.match(styles, /@media \(max-height: 31\.25rem\)/);
    assert.match(
      styles,
      /\.assistant-panel\s*{[^}]*border-radius:\s*var\(--lv-r-lg\);[^}]*background:\s*linear-gradient/s,
    );
    assert.match(
      styles,
      /\.assistant-composer button\s*{[^}]*display:\s*grid;[^}]*width:\s*var\(--assistant-action-size\);[^}]*height:\s*var\(--assistant-action-size\);[^}]*aspect-ratio:\s*1\s*\/\s*1;[^}]*place-items:\s*center;[^}]*border-radius:\s*50%;/s,
    );
    assert.match(styles, /env\(safe-area-inset-bottom\)/);
    assert.match(styles, /@media \(hover: hover\) and \(pointer: fine\)/);
    assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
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
  const css = read("app/globals/_assistant.scss") + shared();
  assert.match(css, /data-assistant-state="scrolling"/);
  assert.match(css, /data-assistant-state="suppressed-region"/);
  // Passive context softens the orb but never removes it from pointer or keyboard interaction.
  assert.match(css, /opacity:\s*0\.72;\s*pointer-events:\s*auto/);
  assert.doesNotMatch(css, /opacity:\s*0;\s*pointer-events:\s*none/);
  assert.match(css, /var\(--lv-night-1\)/);
  assert.match(css, /var\(--lv-live-night\)/);
});

test("Site uses intrinsic safe-area geometry without legacy viewport compensation", () => {
  const css = shared();
  assert.doesNotMatch(css, /\b(?:92|116|132|104)px\b/);
  assert.match(css, /--assistant-dock-bottom/);
  assert.match(css, /grid-template-rows: auto minmax\(0, 1fr\) auto/);
});

test("Site panel geometry reserves the keyboard-visible launcher and gap", () => {
  const css = shared();
  assert.equal((css.match(/--assistant-panel-clearance\s*:/g) ?? []).length, 1);
  assert.match(
    css,
    /--assistant-panel-clearance:\s*calc\(\s*var\(--assistant-dock-clearance\)\s*\+\s*var\(--lv-space-64\)\s*\+\s*var\(--lv-space-12\)\s*\)/,
  );
  const panel = [...css.matchAll(/\.assistant-panel\s*\{([^}]*)\}/g)].map((m) => m[1]).join("\n");
  assert.match(panel, /bottom:\s*var\(--assistant-panel-bottom\)/);
  assert.match(
    panel,
    /max-height:\s*calc\(\s*var\(--assistant-visible-height, 100dvh\) - var\(--assistant-panel-clearance\)/,
  );
});

test("launcher renders the shared code-native core without adding a control", () => {
  const source = read("components/SupportDock.tsx");
  assert.equal((source.match(/className="assistant-launcher"/g) ?? []).length, 1);
  assert.match(source, /assistantPresentation\.spatialLayers\.map/);
  assert.match(source, /observeAssistantGaze/);
  assert.match(source, /assistantMascotState/);
  assert.match(source, /data-assistant-mascot/);
  assert.doesNotMatch(source, /<(?:img|video)\b/);
  assert.doesNotMatch(source, /src="[^"\n]+\.(?:mp4|webm)"/);
});

test("in-flow mobile dock keeps the open panel above page content such as the footer", () => {
  const inFlow = read("app/globals/_assistant-in-flow.scss");
  // The dock stops being a fixed z-index:90 layer in flow, so the fixed panel must carry its own.
  assert.match(inFlow, /position:\s*static;/);
  assert.match(inFlow, /\.livento-assistant\s+\.assistant-panel\s*\{[^}]*z-index:\s*90;/s);
});
