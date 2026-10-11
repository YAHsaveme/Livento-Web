import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  readAdminThemePreference,
  resolveAdminTheme,
  setAdminThemePreference,
} from "../src/features/platform-admin/theme.ts";

const originalWindow = globalThis.window;

function withStorage(seed: Record<string, string>, run: (values: Map<string, string>) => void) {
  const values = new Map(Object.entries(seed));
  globalThis.window = {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  } as unknown as Window & typeof globalThis;
  try {
    run(values);
  } finally {
    globalThis.window = originalWindow;
  }
}

function rgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  assert.match(value, /^[0-9a-f]{6}$/i);
  return [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function luminance(hex: string) {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex).map(channel) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const high = Math.max(luminance(a), luminance(b));
  const low = Math.min(luminance(a), luminance(b));
  return (high + 0.05) / (low + 0.05);
}

function token(block: string, name: string) {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  assert.ok(match, `missing --${name}`);
  return match[1];
}

function themeBlock(source: string, theme: "light" | "dark") {
  const match = new RegExp(`\\[data-theme=["']${theme}["']\\]\\s*\\{([\\s\\S]*?)\\}`).exec(source);
  assert.ok(match, `missing ${theme} theme block`);
  return match[1];
}

test("admin theme preference is isolated from credentials and unsupported values fall back to light", () => {
  withStorage(
    {
      "livento.platform_admin.theme": "system",
      "livento.platform_admin.access_token": "secret-token",
    },
    (values) => {
      assert.equal(readAdminThemePreference(), "light");
      setAdminThemePreference("dark");
      assert.equal(values.get("livento.platform_admin.theme"), "dark");
      assert.equal(values.get("livento.platform_admin.access_token"), "secret-token");
      setAdminThemePreference("light");
      assert.equal(readAdminThemePreference(), "light");
    },
  );
});

test("theme preference and resolution support only explicit light and dark modes", () => {
  const source = readFileSync(
    new URL("../src/features/platform-admin/theme.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /"system"/);
  assert.equal(resolveAdminTheme("light"), "light");
  assert.equal(resolveAdminTheme("dark"), "dark");
});

test("declared LIVENTO semantic token pairs meet WCAG contrast floors in both themes", () => {
  const source = readFileSync(
    new URL("../src/features/platform-admin/styles/_tokens.scss", import.meta.url),
    "utf8",
  );
  for (const theme of ["light", "dark"] as const) {
    const block = themeBlock(source, theme);
    const canvas = token(block, "pa-canvas");
    const surface = token(block, "pa-surface");
    const text = token(block, "pa-text");
    const muted = token(block, "pa-text-muted");
    const focus = token(block, "pa-focus");
    const actionBg = token(block, "pa-action-bg");
    const actionHoverBg = token(block, "pa-action-hover-bg");
    const actionFg = token(block, "pa-action-fg");
    const lineStrong = token(block, "pa-line-strong");
    assert.ok(contrast(text, canvas) >= 4.5, `${theme} primary text`);
    assert.ok(contrast(muted, canvas) >= 4.5, `${theme} muted text`);
    assert.ok(contrast(text, surface) >= 4.5, `${theme} surface text`);
    assert.ok(contrast(focus, canvas) >= 3, `${theme} focus on canvas`);
    assert.ok(contrast(lineStrong, surface) >= 3, `${theme} strong boundary`);
    assert.ok(contrast(actionFg, actionBg) >= 4.5, `${theme} primary action text`);
    assert.ok(contrast(actionFg, actionHoverBg) >= 4.5, `${theme} primary action hover text`);
  }
});

test("logo cyan is explicitly an accent, not normal light-theme text", () => {
  assert.ok(contrast("#49AADE", "#FFFFFF") < 4.5);
  assert.ok(contrast("#406BB2", "#FFFFFF") >= 4.5);
  assert.ok(contrast("#49AADE", "#17234D") >= 4.5);
});

test("both themes declare the semantic card shadow token used by commercial surfaces", () => {
  const source = readFileSync(
    new URL("../src/features/platform-admin/styles/_tokens.scss", import.meta.url),
    "utf8",
  );
  assert.match(themeBlock(source, "light"), /--pa-shadow:/);
  assert.match(themeBlock(source, "dark"), /--pa-shadow:/);
});
test("primary action hover uses the semantic hover token", () => {
  const source = readFileSync(
    new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /platform-admin__primary:hover[\s\S]*background:\s*var\(--pa-action-hover-bg\)/,
  );
  assert.doesNotMatch(source, /platform-admin__primary:hover[\s\S]{0,180}#8aefef/i);
});
test("login backdrop uses a theme semantic glow instead of a fixed dark overlay", () => {
  const tokens = readFileSync(
    new URL("../src/features/platform-admin/styles/_tokens.scss", import.meta.url),
    "utf8",
  );
  const styles = readFileSync(
    new URL("../src/features/platform-admin/platform-admin.scss", import.meta.url),
    "utf8",
  );
  assert.match(themeBlock(tokens, "light"), /--pa-login-glow:/);
  assert.match(themeBlock(tokens, "dark"), /--pa-login-glow:/);
  assert.match(styles, /radial-gradient\([^\n]*var\(--pa-login-glow\)/);
  assert.doesNotMatch(styles, /radial-gradient\([^\n]*rgba\(12,\s*53,\s*108,\s*0\.55\)/);
});
