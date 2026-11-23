import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const page = readFileSync(path.join(root, "app/(marketing)/page.tsx"), "utf8");
const media = readFileSync(path.join(root, "components/home/DemoSaasMedia.tsx"), "utf8");
const installer = readFileSync(path.join(root, "tools/film/install-demo-saas.ps1"), "utf8");
const styles = readFileSync(
  path.join(root, "../../packages/contracts/styles/_cinematic-home.scss"),
  "utf8",
);

test("the exact supplied DEMO SAAS video takes precedence only after both files exist", () => {
  assert.match(page, /const demoSaasReady =/);
  assert.match(page, /existsSync\(join\(process\.cwd\(\), "public"/);
  assert.match(page, /livento-demo-saas-homepage\.mp4/);
  assert.match(page, /livento-demo-saas-poster\.webp/);
  assert.match(page, /<DemoSaasMedia mode="hero"/);
  assert.match(page, /<DemoSaasMedia mode="story"/);
  assert.match(page, /<CinematicMedia mediaId="hero-cinematic"/);
  assert.match(page, /mediaId="product-studio-cinematic"/);
});

test("hero is muted, progressive, and pauses offscreen while story plays with user audio controls", () => {
  assert.match(media, /prefers-reduced-motion: reduce/);
  assert.match(media, /connection\?\.saveData/);
  assert.match(media, /IntersectionObserver/);
  assert.match(media, /allowed && idle && visible/);
  assert.match(media, /autoPlay/);
  assert.match(media, /muted/);
  assert.match(media, /loop/);
  assert.match(media, /playsInline/);
  assert.match(media, /controls/);
  assert.match(media, /preload="none"/);
  assert.match(media, /<source src=\{VIDEO\} type="video\/mp4"/);
  assert.doesNotMatch(media, /https?:\/\//);
});

test("the correct user-provided video checksum is required; the original films are preserved", () => {
  assert.match(installer, /2931878619568F42B90D4F2F0E7E38A38BBA9521F98BB23DF71E2E91F6BCF74D/);
  assert.match(installer, /AF314ADD0B11BD8FA221F76C9F99FCB5F3D392EEDC9E3CD2E2ADBE3E1774A7D9/);
  assert.match(installer, /Get-FileHash/);
  assert.match(installer, /livento-demo-saas-homepage\.mp4/);
  assert.doesNotMatch(installer, /git (?:reset|clean|checkout)|Force-Push|Remove-Item/);
  assert.match(styles, /\.cinematic-media--demo/);
  assert.ok(existsSync(path.join(root, "components/home/CinematicMedia.tsx")));
});
