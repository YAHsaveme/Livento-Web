import fs from "node:fs";
import crypto from "node:crypto";
import assert from "node:assert/strict";

export const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
export const authorityPath =
  "D:/AI-Orchestrator/state/livento-w0b-v82-dispatch-authority-20261025.json";
const raw = fs.readFileSync(authorityPath);
assert.equal(raw.length, 8013, "dispatch authority bytes");
assert.equal(
  sha(raw),
  "5fda91fc67a257163db447d19e14adfd79d1cc94fbdd989353f018e28546f17a",
  "dispatch authority SHA",
);
export const authority = JSON.parse(raw);
export function pinned(pin) {
  const bytes = fs.readFileSync(pin.path);
  assert.equal(bytes.length, pin.bytes, pin.path);
  assert.equal(sha(bytes), pin.sha256, pin.path);
  return bytes;
}
export const sources = JSON.parse(pinned(authority.brandManifest)).assets;
export const recipe = pinned(authority.generationRecipe).toString("utf8");
export const pngOptions = {
  compressionLevel: 9,
  adaptiveFiltering: false,
  palette: false,
  progressive: false,
  force: true,
};
export const backgrounds = {
  transparent: { r: 0, g: 0, b: 0, alpha: 0 },
  white: { r: 255, g: 255, b: 255, alpha: 1 },
  navy: { r: 12, g: 20, b: 70, alpha: 1 },
};
export const pngs = [
  ...recipe.matchAll(
    /^\| `([^`]+)` \| (a[356]) \| (\d+)×(\d+) \| (\d+)×(\d+) \| (\w+) \| (\d+)\/(\d+)\/(\d+)\/(\d+) \| (\d+) \| `([a-f0-9]{64})` \|$/gm,
  ),
].map((m) => ({
  path: m[1],
  source: m[2],
  width: +m[3],
  height: +m[4],
  artW: +m[5],
  artH: +m[6],
  background: m[7],
  left: +m[8],
  top: +m[9],
  right: +m[10],
  bottom: +m[11],
  bytes: +m[12],
  sha256: m[13],
}));
assert.equal(pngs.length, 13, "frozen PNG recipe count");
export const ico = {
  path: "apps/studio/public/favicon.ico",
  source: "a3",
  bytes: 2118,
  sha256: "efc7c055cfec77c9dff03fc2cd433bc7e3aa98ebe27cbd3b6d5916e545127f63",
};
export const alts = ["opengraph-image", "twitter-image"].map((name) => ({
  path: `apps/site/app/${name}.alt.txt`,
  source: "a6",
  bytes: 7,
  sha256: "fb60c2f650491bfdebcdd25deb7f647461d45c7a869b5450ad5e53053d9e15fe",
}));
export const outputs = [...pngs, ico, ...alts];
export const officialRoots = [
  "brand/official",
  "apps/site/public/brand/official",
  "apps/studio/public/brand/official",
];
export const sourceFor = (id) =>
  sources.find((s) => s.name === `livento-logoAsset-${id.slice(1)}.svg`);
export function sourceBytes(s) {
  const b = fs.readFileSync(s.local_source);
  assert.equal(sha(b), s.sha256, `official source drift: ${s.name}`);
  return b;
}
export function assertOutput(b, o) {
  assert.equal(b.length, o.bytes, `BLOCKED_GENERATION_ENVIRONMENT bytes: ${o.path}`);
  assert.equal(sha(b), o.sha256, `BLOCKED_GENERATION_ENVIRONMENT SHA: ${o.path}`);
}
