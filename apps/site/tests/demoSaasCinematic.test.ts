import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const page = read("app/(marketing)/page.tsx");
const media = read("components/home/DemoSaasMedia.tsx");
const assets = read("components/home/demoSaasAssets.ts");
const availability = read("lib/demoSaas.ts");
const build = read("tools/film/build-demo-saas.mjs");
const styles = readFileSync(
  path.join(root, "../../packages/contracts/styles/_cinematic-home.scss"),
  "utf8",
);
const manifest = JSON.parse(read("tools/film/demo-saas.manifest.json"));
const filmDir = path.join(root, "public/assets/livento/film");

const APPROVED_SOURCE_SHA256 = "AF314ADD0B11BD8FA221F76C9F99FCB5F3D392EEDC9E3CD2E2ADBE3E1774A7D9";
const sha256 = (file: string) =>
  createHash("sha256").update(readFileSync(file)).digest("hex").toUpperCase();

test("the Homepage uses the user-supplied DEMO SAAS film for hero and story, with no other film", () => {
  assert.match(page, /<DemoSaasMedia mode="hero" available=\{demoSaas\}/);
  assert.match(page, /<DemoSaasMedia mode="story" available=\{demoSaas\}/);
  assert.match(page, /demoSaasAvailable\(\)/);
  assert.equal(page.match(/<DemoSaasMedia /g)?.length, 2);
  assert.doesNotMatch(page, /CinematicMedia|existsSync|\.mp4|\.webm/);
});

test("no code path can select the historical cinematic or AI-avatar films", () => {
  assert.equal(existsSync(path.join(root, "components/home/CinematicMedia.tsx")), false);
  for (const source of [page, media, assets, availability])
    assert.doesNotMatch(
      source,
      /CinematicMedia|findLiventoCinematicMedia|cinematicMedia|livento-film-|\/assets\/livento\/cinematic\/|\.webm/,
    );
  // The only film path in the Site source is the DEMO SAAS rendition.
  assert.match(assets, /livento-demo-saas-homepage\.mp4/);
  assert.match(assets, /livento-demo-saas-poster\.webp/);
  assert.doesNotMatch(media, /https?:\/\//);
});

test("historical film binaries are preserved on disk, unused", () => {
  const old = readdirSync(filmDir).filter((name) => name.startsWith("livento-film-"));
  assert.equal(old.length, 12);
});

test("a deployment without the files shows a non-video placeholder, never another film", () => {
  const unavailable = media.slice(
    media.indexOf("if (!available)"),
    media.indexOf("return mode ==="),
  );
  assert.match(unavailable, /cinematic-media--unavailable/);
  assert.match(unavailable, /Phim DEMO SAAS đang được cập nhật/);
  assert.doesNotMatch(unavailable, /<video|<img|<source|Poster|DEMO_SAAS_VIDEO/);
  assert.match(availability, /existsSync/);
  assert.match(availability, /DEMO_SAAS_VIDEO, DEMO_SAAS_POSTER/);
});

test("the committed MP4 and poster are byte-identical to the verified manifest", () => {
  assert.equal(manifest.source.sha256, APPROVED_SOURCE_SHA256);
  assert.equal(manifest.source.bytes, 54_390_119);
  assert.match(build, new RegExp(APPROVED_SOURCE_SHA256));
  for (const entry of [manifest.video, manifest.poster]) {
    const file = path.join(root, entry.path);
    assert.equal(statSync(file).size, entry.bytes, entry.path);
    assert.equal(sha256(file), entry.sha256, entry.path);
  }
  assert.equal(
    `/${manifest.video.path.replace(/^public\//, "")}`,
    assets.match(/DEMO_SAAS_DIR = "([^"]+)"/)![1] + "/livento-demo-saas-homepage.mp4",
  );
  assert.equal(manifest.video.width, 1920);
  assert.equal(manifest.video.height, 1080);
  assert.equal(manifest.video.fps, 24);
  assert.ok(Math.abs(manifest.video.durationSeconds - 53.75) < 0.05);
  assert.equal(manifest.video.videoCodec, "h264");
  assert.equal(manifest.video.audioCodec, "aac");
  assert.equal(manifest.video.audioMd5MatchesSource, true);
  assert.ok(manifest.video.ssimVsSource >= 0.99);
  assert.ok(manifest.poster.ssimVsVideoFrame0 >= 0.97);
  assert.ok(manifest.video.bytes < 100 * 1024 * 1024);
  assert.ok(manifest.poster.bytes < 100 * 1024);
});

test("the MP4 is a faststart file so playback starts before the download finishes", () => {
  const head = readFileSync(path.join(root, manifest.video.path)).subarray(0, 1_000_000);
  const moov = head.indexOf("moov");
  const mdat = head.indexOf("mdat");
  assert.ok(moov > 0 && (mdat < 0 || moov < mdat));
});

test("the build script refuses any source other than the approved footage and keeps the audio", () => {
  assert.match(build, /DỪNG: nguồn có SHA256/);
  assert.match(build, /"-c:a",\s*"copy"/);
  assert.match(build, /"-movflags",\s*"\+faststart"/);
  assert.match(build, /"-threads",\s*"1"/);
  assert.doesNotMatch(build, /Remove-Item|unlinkSync|git (?:reset|clean)/);
  assert.equal(existsSync(path.join(root, "tools/film/install-demo-saas.ps1")), false);
});

test("hero autoplays muted only when allowed, idle and visible; story plays with user-triggered sound", () => {
  assert.match(media, /allowed && idle && visible/);
  assert.match(
    media,
    /shouldPlay = heroShouldPlay\(\{\s*armed,\s*allowed,\s*visible,\s*storyPlaying,\s*userPaused,\s*autoplayBlocked,\s*failed,/,
  );
  assert.match(media, /DEMO_SAAS_STORY_EVENT/);
  assert.match(media, /document\.hidden/);
  assert.match(media, /node\.muted = false/);
  assert.match(media, /onPlaying=\{\(\) => setPlaying\(true\)\}/);
});

test("hero schedules startup after hydration without waiting for window load", () => {
  const hero = media.slice(
    media.indexOf("function HeroLoop"),
    media.indexOf("function StoryPlayer"),
  );
  assert.doesNotMatch(hero, /document\.readyState|addEventListener\(["']load["']/);
  assert.match(hero, /requestIdleCallback\(\(\) => setIdle\(true\), \{ timeout: 400 \}\)/);
  assert.match(hero, /setTimeout\(\(\) => setIdle\(true\), 250\)/);
});

test("hero establishes both muted states before attempting autoplay", () => {
  const hero = media.slice(
    media.indexOf("function HeroLoop"),
    media.indexOf("function StoryPlayer"),
  );
  assert.match(hero, /node\.defaultMuted = true;\s*node\.muted = true;[\s\S]*?node\.play\(\)/);
});

test("hero is a full-bleed cover video; only the story player is letterboxed", () => {
  // Hero: the poster and the loop both fill the whole hero (cover), edge to edge.
  assert.match(
    styles,
    /\.cinematic-hero \.cinematic-media__poster,\s*\.cinematic-hero \.cinematic-media__video--demo\s*{[^}]*object-fit:\s*cover/s,
  );
  // Story: the full-length film is never cropped.
  assert.match(
    styles,
    /\.host-stage__cinematic \.cinematic-media__video--demo\s*{[^}]*object-fit:\s*contain/s,
  );
  assert.doesNotMatch(
    styles,
    /\.cinematic-media--demo \.cinematic-media__poster,\s*\.cinematic-media--demo \.cinematic-media__video--demo\s*{[^}]*object-fit:\s*contain/s,
  );
  assert.match(styles, /\.demo-saas-play\s*{/);
  assert.match(styles, /\.hero-film-link/);
});

test("the hero keeps the film behind the copy: no boxed half, no band above the copy, text-safe veil", () => {
  assert.doesNotMatch(styles, /inset:\s*50% 0 auto 48%/);
  assert.doesNotMatch(styles, /padding-top:\s*calc\(100vw \* 9 \/ 16\)/);
  assert.doesNotMatch(styles, /mask-composite/);
  assert.doesNotMatch(styles, /\.cinematic-hero \.cinematic-hero__veil\s*{[^}]*display:\s*none/s);
  const media =
    styles.match(/\.cinematic-hero__media,\s*\.cinematic-hero__veil\s*{([^}]*)}/s)?.[1] ?? "";
  assert.match(media, /position:\s*absolute/);
  assert.match(media, /inset:\s*0/);
  // The hero is at least a full viewport tall so the film truly fills the first screen.
  assert.match(styles, /\.cinematic-hero\s*{[^}]*min-height:\s*(?:calc\(100svh - 80px\)|100svh)/s);
  // Phones get a dedicated veil (the 16:9 source is cropped to portrait) and an object-position.
  assert.match(
    styles,
    /@media \(max-width: 767px\)[\s\S]*\.cinematic-hero \.cinematic-media__video--demo[\s\S]*object-position/,
  );
  assert.match(styles, /\.cinematic-hero__veil[\s\S]*linear-gradient/);
  assert.match(styles, /\.cinematic-hero__copy\s*{[^}]*text-shadow:/s);
});

test("deployment copies public media and the CSP allows same-origin video", () => {
  const dockerfile = readFileSync(path.join(root, "../../deployments/site/Dockerfile"), "utf8");
  assert.match(dockerfile, /COPY --from=build [^\n]*\/apps\/site\/public \.\/apps\/site\/public/);
  assert.match(read("proxy.ts"), /"media-src 'self' blob:"/);
});
