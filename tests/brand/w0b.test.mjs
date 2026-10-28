import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
export const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const authorityPath = "D:/AI-Orchestrator/state/livento-w0b-v82-dispatch-authority-20261025.json";
const authorityBytes = fs.readFileSync(authorityPath);
assert.equal(authorityBytes.length, 8013);
assert.equal(
  sha(authorityBytes),
  "5fda91fc67a257163db447d19e14adfd79d1cc94fbdd989353f018e28546f17a",
);
export const authority = JSON.parse(authorityBytes);
export function pinned(pin) {
  const b = fs.readFileSync(pin.path);
  assert.equal(b.length, pin.bytes, pin.path);
  assert.equal(sha(b), pin.sha256, pin.path);
  return b;
}
export const sources = JSON.parse(pinned(authority.brandManifest)).assets;
export const recipeText = pinned(authority.generationRecipe).toString("utf8");
export const outputs = [
  ...recipeText.matchAll(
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
assert.equal(outputs.length, 13, "frozen recipe table parses all 13 PNGs");
outputs.push({
  path: "apps/studio/public/favicon.ico",
  bytes: 2118,
  sha256: "efc7c055cfec77c9dff03fc2cd433bc7e3aa98ebe27cbd3b6d5916e545127f63",
});
for (const name of ["opengraph-image", "twitter-image"])
  outputs.push({
    path: `apps/site/app/${name}.alt.txt`,
    bytes: 7,
    sha256: "fb60c2f650491bfdebcdd25deb7f647461d45c7a869b5450ad5e53053d9e15fe",
  });
export const officialRoots = [
  "brand/official",
  "apps/site/public/brand/official",
  "apps/studio/public/brand/official",
];
const manifestPath = "brand/derivatives.manifest.json";
const manifest = () => JSON.parse(fs.readFileSync(manifestPath));
export function checkBytes(file, expected) {
  assert.ok(fs.existsSync(file), `product output absent: ${file}`);
  const b = fs.readFileSync(file);
  assert.equal(b.length, expected.bytes, `byte count: ${file}`);
  assert.equal(sha(b), expected.sha256, `SHA: ${file}`);
  return b;
}

async function officialCopies() {
  for (const s of sources) {
    assert.equal(sha(fs.readFileSync(s.local_source)), s.sha256, `external source: ${s.name}`);
    for (const dir of officialRoots) {
      const f = `${dir}/${s.name}`;
      assert.ok(fs.existsSync(f), `official destination absent: ${f}`);
      assert.deepEqual(fs.readFileSync(f), fs.readFileSync(s.local_source), f);
    }
  }
}
async function integrity() {
  assert.ok(fs.existsSync(manifestPath), "derivative manifest absent");
  const m = manifest();
  assert.equal(m.level, "A0");
  assert.equal(m.outputs.length, 16);
  assert.equal(m.recipeSha256, authority.generationRecipe.sha256);
  assert.equal(m.generatorSha256, sha(fs.readFileSync("scripts/brand/generate-brand-assets.mjs")));
  assert.equal(m.rootLockSha256, sha(fs.readFileSync("package-lock.json")));
  const sharp = require("../../node_modules/sharp");
  for (const o of outputs) {
    const b = checkBytes(o.path, o);
    const row = m.outputs.find((r) => r.path === o.path);
    assert.ok(row, `manifest row: ${o.path}`);
    assert.equal(row.bytes, o.bytes);
    assert.equal(row.sha256, o.sha256);
    const source = sources.find((s) =>
      s.name.includes(`-${o.source?.slice(1) ?? (o.path.endsWith(".txt") ? "6" : "3")}.svg`),
    );
    assert.equal(row.source.name, source.name);
    assert.equal(row.source.sha256, source.sha256);
    assert.equal(row.recipeSha256, m.recipeSha256);
    assert.equal(row.generatorSha256, m.generatorSha256);
    assert.equal(row.rootLockSha256, m.rootLockSha256);
    assert.equal(row.renderer.version, "0.35.5");
    assert.deepEqual(row.renderer.nativeVersions, sharp.versions);
    assert.equal(row.stableUrl, o.path.startsWith("apps/studio/"));
    assert.equal(row.laterServingOwner, "W2b");
    if (o.width) {
      const meta = await sharp(b).metadata();
      assert.equal(meta.width, o.width);
      assert.equal(meta.height, o.height);
      assert.equal(row.width, o.width);
      assert.equal(row.height, o.height);
      assert.equal(row.parameters.density, 288);
      for (const k of ["artW", "artH", "left", "top", "right", "bottom", "background"])
        assert.equal(row.parameters[k], o[k], `${o.path}: ${k}`);
      for (const k of ["left", "top", "right", "bottom"])
        assert.ok(o[k] >= o.artH / 4, `${o.path}: clear space ${k}`);
    } else if (o.path.endsWith(".txt")) assert.deepEqual(b, Buffer.from("LIVENTO"));
  }
  const safe = outputs.find((o) => o.path.includes("maskable"));
  assert.ok(Math.hypot(safe.artW / 2, safe.artH / 2) <= safe.width * 0.4);
  const ico = fs.readFileSync("apps/studio/public/favicon.ico");
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 3);
  let offset = 54;
  for (const [i, n] of [16, 32, 48].entries()) {
    const png = fs.readFileSync(`apps/studio/public/favicon-${n}.png`),
      p = 6 + i * 16;
    assert.deepEqual([...ico.subarray(p, p + 4)], [n, n, 0, 0]);
    assert.equal(ico.readUInt16LE(p + 4), 1);
    assert.equal(ico.readUInt16LE(p + 6), 32);
    assert.equal(ico.readUInt32LE(p + 8), png.length);
    assert.equal(ico.readUInt32LE(p + 12), offset);
    assert.deepEqual(ico.subarray(offset, offset + png.length), png);
    offset += png.length;
  }
  assert.equal(offset, ico.length);
}
async function deterministic() {
  assert.ok(fs.existsSync("scripts/brand/generate-brand-assets.mjs"), "generator absent");
  for (const o of outputs) {
    const a = checkBytes(`docs/ux/evidence/W0b/render-tmp/runA/${o.path}`, o);
    const b = checkBytes(`docs/ux/evidence/W0b/render-tmp/runB/${o.path}`, o);
    assert.deepEqual(a, b, o.path);
    assert.deepEqual(a, fs.readFileSync(o.path), o.path);
  }
}
async function email() {
  const o = outputs.find((o) => o.path.includes("/email/"));
  checkBytes(o.path, o);
  const r = manifest().outputs.find((r) => r.path === o.path);
  assert.equal(r.width, 76);
  assert.equal(r.height, 96);
  assert.equal(r.width * 48, r.height * 38);
  assert.equal(r.sha256, o.sha256);
}
async function inventory() {
  assert.ok(fs.existsSync("docs/ux/logo-references.csv"), "reference inventory absent");
  const { verifyInventory } = await import("../../scripts/brand/references.mjs");
  const result = verifyInventory();
  assert.equal(result.unowned, 0);
  assert.equal(result.missing, 0);
  assert.equal(result.extra, 0);
  assert.equal(result.repositories, 4);
  assert.ok(result.rows > 0);
}
async function completePaths() {
  const missing = outputs.filter((o) => !fs.existsSync(o.path)).map((o) => o.path);
  assert.deepEqual(missing, [], "planned exact paths missing (including monochrome and favicons)");
}
async function renderer() {
  assert.equal(
    JSON.parse(fs.readFileSync("package.json")).devDependencies?.sharp,
    "0.35.5",
    "root direct exact sharp@0.35.5 devDependency absent",
  );
  const { verifyEnvironment } = await import("../../scripts/brand/generate-brand-assets.mjs");
  verifyEnvironment();
}
const tests = {
  officialCopies,
  integrity,
  deterministic,
  email,
  inventory,
  completePaths,
  renderer,
};
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  let failed = 0;
  for (const [name, run] of Object.entries(tests)) {
    try {
      await run();
      console.log(`PASS ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}\n${e.stack}`);
    }
  }
  console.log(
    JSON.stringify({
      timestampUtc: new Date().toISOString(),
      pass: 7 - failed,
      fail: failed,
      skip: 0,
      level: "A0",
    }),
  );
  process.exitCode = failed ? 1 : 0;
}
