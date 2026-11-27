import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { heroAutoplayAllowed, heroShouldPlay } from "../components/home/demoSaasPlayback.ts";

const root = process.cwd();
const media = readFileSync(path.join(root, "components/home/DemoSaasMedia.tsx"), "utf8");
const styles = readFileSync(
  path.join(root, "../../packages/contracts/styles/_cinematic-home.scss"),
  "utf8",
);

test("hero autoplay is refused for reduced motion, reduced data and Save-Data", () => {
  const ok = { reducedMotion: false, reducedData: false, saveData: false };
  assert.equal(heroAutoplayAllowed(ok), true);
  assert.equal(heroAutoplayAllowed({ ...ok, reducedMotion: true }), false);
  assert.equal(heroAutoplayAllowed({ ...ok, reducedData: true }), false);
  assert.equal(heroAutoplayAllowed({ ...ok, saveData: true }), false);
  assert.equal(heroAutoplayAllowed({ ...ok, saveData: undefined }), true);
});

test("a visitor pause always wins over every other reason to play", () => {
  const base = {
    armed: true,
    allowed: true,
    visible: true,
    storyPlaying: false,
    userPaused: false,
    autoplayBlocked: false,
    failed: false,
  };
  assert.equal(heroShouldPlay(base), true);
  assert.equal(heroShouldPlay({ ...base, userPaused: true }), false);
  assert.equal(heroShouldPlay({ ...base, visible: false }), false);
  assert.equal(heroShouldPlay({ ...base, storyPlaying: true }), false);
  assert.equal(heroShouldPlay({ ...base, allowed: false }), false);
  assert.equal(heroShouldPlay({ ...base, armed: false }), false);
  assert.equal(heroShouldPlay({ ...base, autoplayBlocked: true }), false);
  assert.equal(heroShouldPlay({ ...base, failed: true }), false);

  for (const visible of [false, true]) {
    for (const storyPlaying of [true, false]) {
      for (const allowed of [false, true]) {
        assert.equal(
          heroShouldPlay({ ...base, userPaused: true, visible, storyPlaying, allowed }),
          false,
        );
      }
    }
  }
});

test("the hero loop has a native, labelled pause/resume button outside the aria-hidden video", () => {
  const hero = media.slice(
    media.indexOf("function HeroLoop"),
    media.indexOf("function StoryPlayer"),
  );
  assert.match(hero, /<button[^>]*type="button"[^>]*hero-film-toggle/s);
  assert.match(hero, /Tạm dừng phim nền/);
  assert.match(hero, /Phát phim nền/);
  assert.match(hero, /heroShouldPlay\(/);
  assert.match(hero, /<\/video>[\s\S]*<button/);
  // Only exists while the loop exists: reduced-motion / Save-Data visitors get no video and no control.
  assert.match(hero, /hasLoop \?[\s\S]*<button/);
  // A blocked autoplay turns the control into "Phát"; a pause()-interrupted play() must not.
  assert.match(hero, /NotAllowedError/);
  assert.match(styles, /\.hero-film-toggle\s*\{[^}]*z-index:\s*3/s);
  assert.match(styles, /\.hero-film-toggle:focus-visible/);
  assert.match(styles, /\.hero-film-toggle\s*\{[^}]*min-height:\s*44px/s);
});

test("the story player reports a media-load failure with a retry and a still fallback", () => {
  const story = media.slice(media.indexOf("function StoryPlayer"));
  assert.match(story, /onError=/);
  assert.match(story, /role="alert"/);
  assert.match(story, /Không tải được phim DEMO SAAS/);
  assert.match(story, /Thử lại/);
  assert.match(story, /DEMO_SAAS_POSTER/);
  assert.match(story, /if \(failed\)[\s\S]*data-failed="true"[\s\S]*<video/);
  assert.match(story, /action\.current\?\.focus\(/);
  // Failing hands the page back to the hero loop.
  assert.match(story, /announce\(false\)/);
  assert.match(styles, /\.demo-saas-error\s*\{/);
  assert.match(
    styles,
    /\.host-stage__cinematic \.cinematic-media__poster\s*\{[^}]*object-fit:\s*contain/s,
  );
});
