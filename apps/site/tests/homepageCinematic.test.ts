import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const page = readFileSync(path.join(root, "app/(marketing)/page.tsx"), "utf8");
const media = readFileSync(path.join(root, "components/home/DemoSaasMedia.tsx"), "utf8");
const publicStyles = readFileSync(
  path.join(root, "../../packages/contracts/styles/public.scss"),
  "utf8",
);
const siteGlobals = readFileSync(path.join(root, "app/globals.scss"), "utf8");
const studioSite = readFileSync(path.join(root, "../studio/src/site/site.scss"), "utf8");
const contractPackage = JSON.parse(
  readFileSync(path.join(root, "../../packages/contracts/package.json"), "utf8"),
);
const styles = readFileSync(
  path.join(root, "../../packages/contracts/styles/_cinematic-home.scss"),
  "utf8",
);

test("Site and Studio import the cinematic contract before the public stylesheet", () => {
  for (const source of [siteGlobals, studioSite]) {
    const cinematic = source.indexOf('@use "@livento/web-contract/cinematic-home.scss";');
    const publicContract = source.indexOf('@use "@livento/web-contract/public.scss";');
    assert.ok(cinematic >= 0);
    assert.ok(publicContract > cinematic);
  }
  assert.doesNotMatch(publicStyles, /cinematic-home/);
  assert.equal(contractPackage.exports["./cinematic-home.scss"], "./styles/_cinematic-home.scss");
});

test("homepage renders the seven cinematic scenes in the required narrative order", () => {
  const scenes = [
    "hero",
    "commerce-world",
    "ai-host-stage",
    "workflow-transformation",
    "pricing-landscape",
    "knowledge-trust",
    "final-close",
  ];
  let previous = -1;
  for (const scene of scenes) {
    const marker = `data-scene="${scene}"`;
    const index = page.indexOf(marker);
    assert.ok(index > previous, `${scene} is missing or out of order`);
    previous = index;
  }
  assert.equal(page.match(/data-scene=/g)?.length, scenes.length);
});

test("homepage keeps Facebook-first, pricing and FAQ truth server-readable", () => {
  assert.match(page, /<h1 id="home-title"[^>]*>\s*Người dẫn AI cho phiên live Facebook\.\s*<\/h1>/);
  assert.match(page, /<PlanCredits \/>/);
  assert.match(page, /publicFAQs\.map/);
  assert.match(page, /Facebook Live/);
  // Prices come from the customer API (PlanCredits); the page source and its SEO text carry none.
  assert.match(page, /Gói phút có hạn dùng rõ ràng/);
  assert.doesNotMatch(page, /\d{1,3}(?:\.\d{3})+\s?(?:đ|₫|VND)/);
  assert.doesNotMatch(page, /TikTok|Shopee|YouTube|Lazada|Tiki|aggregateRating|testimonial/i);
});

test("all 18 Site visuals are used once as authored scene material", () => {
  const ids = [...page.matchAll(/assetId="([a-z0-9-]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, 18);
  assert.equal(new Set(ids).size, 18);
  assert.deepEqual(
    [...new Set(ids)].sort(),
    [
      "assistant-chat-panel",
      "assistant-orb-energy",
      "assistant-orb-hero",
      "assistant-orb-soft",
      "hero-beauty-host",
      "hero-fashion-host",
      "hero-food-host",
      "hero-home-kitchen-host",
      "hero-tech-host",
      "product-beauty-stilllife",
      "product-fashion-stilllife",
      "product-multi-category-showroom",
      "world-cloud-pavilion",
      "world-fashion-showroom",
      "world-luminous-cloud-stage",
      "world-luminous-terrace",
      "world-midnight-portal",
      "world-starry-terrace",
    ].sort(),
  );
});

test("the hero film is progressive enhancement behind a poster with data and motion fallbacks", () => {
  // The poster owns LCP: it is a real <img> before any video exists.
  assert.match(media, /fetchPriority: "high"/);
  assert.match(media, /cinematic-media__poster/);
  // The loop mounts only when idle, on screen, with motion allowed and Save-Data off.
  assert.match(media, /prefers-reduced-motion: reduce/);
  assert.match(media, /prefers-reduced-data: reduce/);
  assert.match(media, /connection\?\.saveData/);
  assert.match(media, /requestIdleCallback/);
  assert.match(media, /IntersectionObserver/);
  assert.match(media, /allowed && idle && visible/);
  assert.match(media, /armed && allowed/);
  // Decorative, muted, looping and inline; the same single MP4 source feeds both players.
  const hero = media.slice(
    media.indexOf("function HeroLoop"),
    media.indexOf("function StoryPlayer"),
  );
  assert.match(hero, /aria-hidden="true"/);
  assert.match(hero, /\bmuted\b/);
  assert.match(hero, /\bloop\b/);
  assert.match(hero, /playsInline/);
  assert.doesNotMatch(hero, /controls|autoPlay/);
  assert.match(hero, /<source src=\{DEMO_SAAS_VIDEO\}/);
  assert.doesNotMatch(media, /<track|webm/);
});

test("the story keeps the film click-to-play with sound and a real button for keyboards", () => {
  const story = media.slice(media.indexOf("function StoryPlayer"));
  assert.match(story, /preload="none"/);
  assert.match(story, /\bsrc=\{DEMO_SAAS_VIDEO\}/);
  assert.match(story, /\bonError=\{fail\}/);
  assert.match(story, /<button\b[^>]*\btype="button"[^>]*\bclassName="demo-saas-play"/);
  assert.match(story, /node\.muted = false/);
  assert.match(story, /controls=\{!enhanced \|\| started\}/);
  assert.match(story, /aria-label="Phim giới thiệu DEMO SAAS/);
  assert.doesNotMatch(story, /autoPlay/);
});

test("the story's on-screen message is repeated as real page text", () => {
  assert.match(page, /<DemoSaasMedia mode="story"/);
  const note = (page.match(/<p className="host-stage__film-note">([\s\S]*?)<\/p>/)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  for (const phrase of ["DEMO SAAS", "có âm thanh", "Người dẫn AI", "Xem toàn bộ phim"])
    assert.ok(note.includes(phrase), phrase);
  assert.doesNotMatch(note, /không có âm thanh|Chốt A12/);
});

test("the homepage film is reproducible from committed, deterministic authoring source", () => {
  const film = path.join(root, "tools/film");
  for (const file of [
    "film.html",
    "film.scss",
    "film-styles.mjs",
    "film.js",
    "render.mjs",
    "README.md",
    "film.manifest.json",
  ])
    assert.ok(existsSync(path.join(film, file)), file);
  const script = readFileSync(path.join(film, "film.js"), "utf8");
  assert.match(script, /window\.__seek = async/);
  assert.doesNotMatch(
    script,
    /Date\.now|performance\.now|Math\.random|requestAnimationFrame|setTimeout|setInterval/,
  );
  // Truth rules apply to the burned-in film copy too.
  assert.match(script, /Facebook Live/);
  assert.doesNotMatch(script, /TikTok|Shopee|YouTube|Lazada|Tiki/);
  assert.doesNotMatch(script, /\d{1,3}(?:\.\d{3})+\s?(?:đ|₫|VND)/);
  // Historical exports stay on disk as unused files; nothing the Homepage ships may select them.
  const contract = readFileSync(
    path.join(root, "../../packages/contracts/src/visualMedia.ts"),
    "utf8",
  );
  for (const source of [page, media, contract])
    assert.doesNotMatch(source, /\/assets\/livento\/cinematic\/|livento-film-/);
});

test("desktop storytelling has three bounded sticky moments and neutral mobile behavior", () => {
  const desktopBoundary =
    "@media (min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";
  const desktop = styles.slice(styles.indexOf(desktopBoundary));
  assert.ok(desktop.startsWith(desktopBoundary));
  for (const selector of [
    ".commerce-world__canvas",
    ".host-stage__media",
    ".workflow-transformation__map",
  ]) {
    assert.match(
      desktop,
      new RegExp(`${selector.replaceAll(".", "\\.")}\\s*\\{[^}]*position:\\s*sticky`, "s"),
      selector,
    );
  }
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(
    styles,
    /@media \(max-width: 767px\)[\s\S]*\.cinematic-hero__content\s*{[^}]*padding-block:\s*var\(--lv-space-48\) var\(--lv-space-24\)/s,
  );
  assert.match(
    styles,
    /body:has\(\.analytics-consent\) \.cinematic-hero__truth-rail\s*{[^}]*visibility:\s*hidden/s,
  );
  assert.doesNotMatch(
    styles,
    /body:has\(\.analytics-consent\) \.cinematic-hero__content\s*{[^}]*var\(--consent-h/s,
  );
  assert.doesNotMatch(styles, /transition:\s*all/);
});

test("hero secondary action stays readable on the dark cinematic surface", () => {
  const heroSecondary =
    styles.match(/\.cinematic-home \.cinematic-hero \.button-secondary\s*{([^}]*)}/s)?.[1] ?? "";
  assert.match(heroSecondary, /color:\s*var\(--lv-(?:white|mist)\)/);
  assert.match(heroSecondary, /border-color:\s*var\(--lv-mist\)/);
  assert.match(
    heroSecondary,
    /background:\s*color-mix\(in srgb, var\(--lv-(?:navy|deep)\) \d+%, transparent\)/,
  );
  assert.doesNotMatch(heroSecondary, /(?:linear|radial|conic)-gradient|neon/i);
});

test("final close secondary signup action outranks the light public button theme", () => {
  const selector =
    ".cinematic-home .final-cinematic-close :is(.button-secondary, .site-button-outline)";
  const escaped = selector.replace(/[.()]/g, "\\$&");
  const base = styles.match(new RegExp(`${escaped}\\s*{([^}]*)}`, "s"))?.[1] ?? "";
  const hover = styles.match(new RegExp(`${escaped}:hover\\s*{([^}]*)}`, "s"))?.[1] ?? "";
  assert.match(base, /color:\s*var\(--lv-white\)/);
  assert.match(base, /border-color:\s*var\(--lv-mist\)/);
  assert.match(hover, /color:\s*var\(--lv-white\)/);
  assert.match(hover, /background:\s*var\(--lv-night-2\)/);
});

test("the hero leaves the moving live stage visible instead of covering it with a still", () => {
  assert.doesNotMatch(page, /cinematic-hero__editorial-frame/);
  assert.doesNotMatch(styles, /cinematic-hero__editorial-frame/);
  const shortLandscape = styles
    .split("@media (min-width: 640px) and (max-height: 500px) {")[1]
    ?.split("\n@media ")[0];
  assert.match(shortLandscape ?? "", /\.cinematic-hero__copy\s*{\s*grid-column:\s*1;/);
  // The story film is shown unveiled: one 16:9 film, uncropped on every viewport.
  assert.match(styles, /\.host-stage__screen\s*{[^}]*aspect-ratio:\s*16 \/ 9/s);
  assert.match(
    styles,
    /@media \(max-width: 767px\)[\s\S]*\.host-stage__screen\s*{[^}]*aspect-ratio:\s*16 \/ 9/s,
  );
  assert.doesNotMatch(styles, /host-stage__cinematic::after/);
});

test("homepage has no fixed scene dot rail and keeps native section anchors", () => {
  assert.equal(existsSync(path.join(root, "components/home/SceneNavigation.tsx")), false);
  assert.doesNotMatch(page, /SceneNavigation|scene-navigation/);
  assert.doesNotMatch(styles, /scene-navigation/);

  const sectionIds = new Set(
    [...page.matchAll(/<section[^>]*?\sid="([a-z0-9-]+)"/g)].map((match) => match[1]),
  );
  assert.ok(sectionIds.size >= 7);
  const anchors = [...page.matchAll(/href="#([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.ok(anchors.length > 0);
  // The hero film link targets the story player (a div inside the stage section), not a section.
  const playerIds = new Set(
    [...page.matchAll(/<div[^>]*?\sid="(phim-demo-saas)"/g)].map((m) => m[1]),
  );
  for (const anchor of anchors)
    assert.ok(sectionIds.has(anchor) || playerIds.has(anchor), `#${anchor} has no target`);
  assert.match(page, /<main[^>]*id="main-content"/);
});
