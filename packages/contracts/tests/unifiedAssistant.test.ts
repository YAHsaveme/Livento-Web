import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as contract from "../src/assistant.ts";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const apps = [
  "../../../apps/site/components/SupportDock.tsx",
  "../../../apps/studio/src/site/support/SupportChat.tsx",
];
const shared = () => read("../styles/_assistant-presentation.scss");

test("legacy Site mobile dock rules cannot clip the assistant's spatial layers or heading", () => {
  for (const file of [
    "../../../apps/site/app/globals/_media-max-width-640px.scss",
    "../../../apps/site/app/globals/_platform-rail-span-hover.scss",
  ]) {
    const css = read(file);
    assert.doesNotMatch(css, /\.support-dock(?:\s+span|\s+a|\s*\{)/);
    assert.match(css, /\.support-dock:not\(\.livento-assistant\)/);
  }
});

test("passive attenuation never disarms or hides an interactive launcher", () => {
  for (const state of ["scrolling", "suppressed-region"]) {
    const rule =
      shared().match(new RegExp(`\\[data-assistant-state="${state}"\\][^{]*\\{([^}]+)}`))?.[1] ??
      "";
    assert.ok(rule, `missing ${state} policy`);
    assert.doesNotMatch(rule, /pointer-events:\s*none|opacity:\s*0\s*;/);
  }
  assert.match(shared(), /\.assistant-launcher:hover/);
  assert.match(shared(), /\.assistant-launcher:focus-within/);
});

test("both apps use the identical decorative spatial core, never a poster identity", () => {
  for (const app of apps) {
    const source = read(app);
    assert.doesNotMatch(source, /<Image|<img|<video|assistantPresentation\.media/);
    // The Studio launcher dropped its brand mark in the layout fix; the Site dock keeps it.
    if (app.includes("apps/site/"))
      assert.ok(source.includes('href="/brand/official/livento-logoAsset-3.svg"'));
    assert.equal((source.match(/className="assistant-core"/g) ?? []).length, 2, app);
    assert.equal((source.match(/assistantPresentation\.spatialLayers\.map/g) ?? []).length, 2, app);
    assert.equal((source.match(/className="assistant-launcher"/g) ?? []).length, 1, app);
    assert.match(source, /className="assistant-heading"/);
    assert.match(source, /observeAssistantPanel/);
    assert.match(source, /observeAssistantViewport/);
  }
  const anatomy = (source: string) =>
    [...source.matchAll(/className="(assistant-[^"]+)"/g)]
      .map((m) => m[1])
      // The Studio launcher deliberately has no brand mark (layout fix); everything else must match.
      .filter((name) => name !== "assistant-brand-mark");
  assert.deepEqual(anatomy(read(apps[0])), anatomy(read(apps[1])));
});

test("Studio measures the actual positioned semantic dock so keyboard variables reach its offsets", () => {
  const chat = read(apps[1]);
  const dock = read("../../../apps/studio/src/site/support/SupportDock.tsx");
  assert.doesNotMatch(dock, /className=/);
  assert.match(chat, /<aside\s/);
  assert.match(
    chat,
    /className=\{`support-chat support-dock support-dock-compact livento-assistant/,
  );
  assert.match(chat, /aria-label=\{assistantPresentation.identity\}/);
});

test("panel DOM, prompts, recovery and composer stay identical across the two transport adapters", () => {
  const panel = (source: string) => {
    const start = source.indexOf("<section");
    return source
      .slice(start, source.indexOf("</section>", start) + "</section>".length)
      .replace(/livento-assistant-|studio-assistant-/g, "assistant-")
      .replaceAll("support-message", "assistant-message")
      .replaceAll('href={migrationHref("/lien-he")}', 'href="/lien-he"')
      .replaceAll("onSubmit={submit}", "onSubmit={send}")
      .replace(/\s+/g, " ");
  };
  assert.deepEqual(panel(read(apps[0])), panel(read(apps[1])));
});

test("one shared stylesheet owns the shell, core and motion", () => {
  for (const file of [
    "../../../apps/site/app/globals/_assistant.scss",
    "../../../apps/studio/src/site/styles/site-base/_assistant.scss",
  ]) {
    const local = read(file);
    assert.match(local, /@use "@livento\/web-contract\/assistant.scss"/);
    assert.doesNotMatch(local, /\.assistant-(?:launcher|panel|header|composer|core)\s*\{/);
  }
  for (const selector of [
    "assistant-core",
    "assistant-core-glass",
    "assistant-core-light",
    "assistant-core-orbit",
    "assistant-panel",
    "assistant-header",
    "assistant-composer",
  ]) {
    assert.ok(shared().includes(`.${selector}`), selector);
  }
  const reduced = shared().slice(shared().indexOf("@media (prefers-reduced-motion"));
  assert.match(reduced, /\.assistant-core/);
  assert.match(reduced, /animation:\s*none/);
  assert.match(shared(), /--assistant-visible-height/);
  assert.match(shared(), /env\(safe-area-inset-bottom\)/);
});

test("Studio reserves the actual workspace at wide widths without regressing Mobile First", () => {
  const css = read("../../../apps/studio/src/styles/_ui-polish.scss");
  assert.match(
    css,
    /@media \(min-width: 701px\)[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\) var\(--studio-assistant-rail-width\)/,
  );
  assert.match(
    css,
    /@media \(max-width: 700px\)[\s\S]*\.assistant-launcher\s*\{\s*display:\s*none/,
  );
  assert.match(
    css,
    /@media \(min-width: 80rem\)[\s\S]*\.studio-workspace-layout:has\(\.support-chat\.is-open\)/,
  );
  assert.match(css, /grid-template-columns:[^;]*var\(--assistant-panel-width/);
  assert.match(css, /container-type:\s*inline-size/);
  assert.doesNotMatch(css, /--studio-assistant-width/);
});

test("logout has a single final owner and an explicit compact 44px action rhythm", () => {
  const old = read("../../../apps/studio/src/styles/_customer-ready.scss");
  const owner = read("../../../apps/studio/src/styles/_ui-polish.scss");
  assert.doesNotMatch(old, /\.sidebar-account-logout/);
  assert.match(owner, /\.sidebar-account-actions \.sidebar-account-logout\s*\{/);
  assert.match(owner, /--sidebar-action-size:\s*2\.75rem/);
  assert.match(owner, /\.sidebar-account-logout svg\s*\{[^}]*flex-shrink:\s*0/s);
  assert.match(owner, /\.sidebar-account-logout span\s*\{[^}]*display:\s*none/s);
  const account = read("../../../apps/studio/src/components/AccountControls.tsx");
  assert.match(account, /sessionActive &&\s*!window.confirm/);
  assert.match(account, /api\.clearTokens\(\)/);
});

test("shared viewport lifecycle follows keyboard resize/scroll and cleans its styles", () => {
  const listeners = new Map<string, () => void>();
  const values = new Map<string, string>();
  const viewport = {
    height: 460,
    offsetTop: 12,
    addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const root = {
    style: {
      setProperty: (key: string, value: string) => values.set(key, value),
      removeProperty: (key: string) => values.delete(key),
    },
  } as unknown as HTMLElement;
  const cleanup = contract.observeAssistantViewport(root, {
    innerHeight: 844,
    visualViewport: viewport,
  } as unknown as Window);
  assert.equal(values.get("--assistant-visible-height"), "460px");
  assert.equal(values.get("--assistant-viewport-bottom"), "372px");
  viewport.height = 844;
  viewport.offsetTop = 0;
  listeners.get("resize")!();
  assert.equal(values.get("--assistant-viewport-bottom"), "0px");
  assert.equal(listeners.has("scroll"), true);
  cleanup();
  assert.equal(listeners.size, 0);
  assert.equal(values.size, 0);
});

test("shared panel lifecycle focuses composer, requests Escape focus restoration, ignores inside clicks and cleans up", () => {
  const listeners = new Map<string, (event: never) => void>();
  const focus: string[] = [];
  const closed: boolean[] = [];
  const host = {
    requestAnimationFrame: (fn: () => void) => {
      fn();
      return 1;
    },
    cancelAnimationFrame: () => {},
    document: {
      addEventListener: (name: string, fn: (event: never) => void) => listeners.set(name, fn),
      removeEventListener: (name: string) => listeners.delete(name),
    },
  } as unknown as Window;
  const root = { contains: (target: string) => target === "inside" } as unknown as HTMLElement;
  const composer = { focus: () => focus.push("composer") } as unknown as HTMLElement;
  const launcher = { focus: () => focus.push("launcher") } as unknown as HTMLElement;
  const cleanup = contract.observeAssistantPanel(
    { root, composer, launcher, close: (restoreFocus = false) => closed.push(restoreFocus) },
    host,
  );
  assert.deepEqual(focus, ["composer"]);
  listeners.get("pointerdown")!({ target: "inside" } as never);
  assert.equal(closed.length, 0);
  listeners.get("pointerdown")!({ target: "outside" } as never);
  assert.deepEqual(closed, [false]);
  listeners.get("keydown")!({ key: "Escape", preventDefault() {} } as never);
  assert.deepEqual(closed, [false, true]);
  assert.deepEqual(focus, ["composer"]);
  cleanup();
  assert.equal(listeners.size, 0);
});

test("adapters share mascot state, reply windows and a single mount-only gaze owner", () => {
  for (const app of apps) {
    const source = read(app);
    assert.match(source, /data-assistant-mascot=\{assistantMascotState\(/);
    assert.equal((source.match(/observeAssistantGaze\(/g) ?? []).length, 1);
    assert.match(
      source,
      /useEffect\(\(\) => \{\s*if \(rootRef.current\) return observeAssistantGaze\(rootRef.current\);\s*\}, \[\]\)/,
    );
    assert.doesNotMatch(source, /onPointerMove|onMouseMove|addEventListener\(["']pointer/);
    assert.match(source, /setLastAttempt\(["']["']\);\s*setReply\(["']speaking["']\)/);
    assert.match(
      source,
      /setTimeout\([\s\S]*?nextAssistantReplyPhase\(reply\)[\s\S]*?assistantPresentation.mascot.replyPhaseMs\[reply\]/,
    );
  }
});
