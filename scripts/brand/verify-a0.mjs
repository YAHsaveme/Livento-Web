import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { authority, sources, pngs, ico, alts, outputs, officialRoots, sha } from "./contract.mjs";
import { verifyEnvironment } from "./generate-brand-assets.mjs";
import { verifyInventory } from "./references.mjs";

// A0 (file-level) proof for W0b. Starts no server, asserts no header, reads only committed files and fresh render sets.
const require = createRequire(import.meta.url);
const sharp = require("../../node_modules/sharp");
const env = verifyEnvironment();
const read = (f) => fs.readFileSync(f);
const report = {
  schemaVersion: 1,
  wave: "W0b",
  level: "A0",
  timestampUtc: new Date().toISOString(),
  environment: {
    node: env.node,
    platform: env.platform,
    arch: env.arch,
    sharp: env.sharp,
    vips: env.vips,
    rsvg: env.rsvg,
    png: env.png,
  },
};

report.officialSources = sources.map((s) => {
  const b = read(s.local_source);
  assert.equal(sha(b), s.sha256);
  return { name: s.name, sha256: s.sha256, bytes: b.length };
});
report.officialSourcesExact = `${report.officialSources.length}/${sources.length}`;
let copies = 0;
for (const s of sources)
  for (const d of officialRoots) {
    assert.deepEqual(read(`${d}/${s.name}`), read(s.local_source));
    copies++;
  }
report.officialCopiesExact = `${copies}/12`;
report.svgWeightBytes = Object.fromEntries(report.officialSources.map((s) => [s.name, s.bytes]));

const manifest = JSON.parse(read("brand/derivatives.manifest.json"));
let exact = 0,
  runIdentical = 0;
for (const o of outputs) {
  const a = read(`docs/ux/evidence/W0b/render-tmp/runA/${o.path}`),
    b = read(`docs/ux/evidence/W0b/render-tmp/runB/${o.path}`),
    f = read(o.path);
  assert.deepEqual(a, b);
  assert.deepEqual(a, f);
  runIdentical++;
  assert.equal(f.length, o.bytes);
  assert.equal(sha(f), o.sha256);
  const row = manifest.outputs.find((r) => r.path === o.path);
  assert.equal(row.sha256, o.sha256);
  assert.equal(row.bytes, o.bytes);
  exact++;
}
report.outputsExactRecipeAndManifest = `${exact}/16`;
report.runAvsRunBvsProduct = { compared: runIdentical, diffCount: outputs.length - runIdentical };

// Measured clear space: bounding box of pixels that differ from the background in the final PNG.
const bg = { transparent: [0, 0, 0, 0], white: [255, 255, 255, 255], navy: [12, 20, 70, 255] };
report.clearSpace = [];
for (const o of pngs) {
  const { data, info } = await sharp(read(o.path))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const [r, g, b, al] = bg[o.background];
  let x0 = info.width,
    y0 = info.height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      const same =
        o.background === "transparent"
          ? data[i + 3] === 0
          : data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === al;
      if (!same) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  const sides = { left: x0, top: y0, right: info.width - 1 - x1, bottom: info.height - 1 - y1 };
  const min = Math.min(...Object.values(sides)),
    need = Math.floor(o.artH / 4);
  assert.ok(
    min >= need - 0 && x1 >= 0,
    `measured clear space ${o.path}: ${JSON.stringify(sides)} need >= ${need}`,
  );
  assert.ok(
    x0 >= o.left && y0 >= o.top && x1 < o.left + o.artW && y1 < o.top + o.artH,
    `art inside recipe bounds: ${o.path}`,
  );
  report.clearSpace.push({
    path: o.path,
    measuredSides: sides,
    minMeasured: min,
    required25PercentOfArtH: o.artH / 4,
    ok: min >= o.artH / 4 - 1,
  });
}
const mask = pngs.find((o) => o.path.includes("maskable"));
report.maskableSafeZone = {
  artW: mask.artW,
  artH: mask.artH,
  cornerRadius: Math.hypot(mask.artW / 2, mask.artH / 2),
  limit: mask.width * 0.4,
};
assert.ok(report.maskableSafeZone.cornerRadius <= report.maskableSafeZone.limit);
const email = pngs.find((o) => o.path.endsWith("email/logo.png")),
  em = await sharp(read(email.path)).metadata();
report.email = {
  width: em.width,
  height: em.height,
  ratio: em.width / em.height,
  target: 38 / 48,
  deltaAbs: Math.abs(em.width / em.height - 38 / 48),
  exact38to48: em.width * 48 === em.height * 38,
};
assert.ok(report.email.exact38to48);
const buf = read(ico.path),
  entries = [];
assert.equal(buf.readUInt16LE(0), 0);
assert.equal(buf.readUInt16LE(2), 1);
assert.equal(buf.readUInt16LE(4), 3);
for (let i = 0; i < 3; i++) {
  const p = 6 + i * 16,
    len = buf.readUInt32LE(p + 8),
    off = buf.readUInt32LE(p + 12);
  assert.deepEqual(
    [...buf.subarray(off, off + 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  );
  const m = await sharp(buf.subarray(off, off + len)).metadata();
  assert.equal(m.width, buf[p]);
  assert.equal(m.height, buf[p + 1]);
  entries.push({
    size: buf[p],
    bytes: len,
    offset: off,
    sha256: sha(buf.subarray(off, off + len)),
  });
}
report.ico = { bytes: buf.length, sha256: sha(buf), entries };
report.alt = alts.map((a) => {
  const b = read(a.path);
  assert.deepEqual(b, Buffer.from("LIVENTO"));
  return { path: a.path, bytes: b.length, sha256: sha(b), bom: false, trailingNewline: false };
});
report.inventory = verifyInventory();
assert.equal(report.inventory.unowned, 0);
report.manifest = {
  path: "brand/derivatives.manifest.json",
  sha256: sha(read("brand/derivatives.manifest.json")),
  outputs: manifest.outputs.length,
  recipeSha256: manifest.recipeSha256,
  generatorSha256: manifest.generatorSha256,
  rootLockSha256: manifest.rootLockSha256,
};
assert.equal(manifest.recipeSha256, authority.generationRecipe.sha256);

// Typed truth-scan statuses. Only what W0b measured is typed as measured.
const claimWords = /đa nền tảng|multi-?platform|số 1|#1\b|top\s?1|best in/i;
const scoped = ["apps/site/app/opengraph-image.alt.txt", "apps/site/app/twitter-image.alt.txt"];
const hits = scoped.filter((f) => claimWords.test(read(f).toString("utf8")));
report.truthScan = {
  "TS-1": {
    status: hits.length ? "FAIL_SCOPED" : "PASS_SCOPED_A0",
    scope:
      "W0b-authored Web TS-1 files: apps/site/app/{opengraph,twitter}-image.alt.txt; root package files carry only the sharp pin",
    files: scoped,
    claimHits: hits.length,
    note: "No W0b edit touches apps/*, packages/* or content/* source or copy beyond these two alt-text files.",
  },
  "TS-2": {
    status: "PASS_A0_FILE_LEVEL",
    scope: "12 official copies, derivatives manifest, 16 outputs, logo-references.csv",
    measured:
      "source hashes, byte-identical copies, recipe+manifest hashes, A==B re-render, email aspect, ICO structure, measured clear space",
  },
  "TS-3": { status: "NOT_YET_PRODUCED", owner: "W2b/W3a" },
  "TS-4": { status: "NOT_YET_PRODUCED", owner: "W2a/W2s" },
  "TS-5": { status: "NOT_YET_PRODUCED", owner: "W2a/W2b/W3a" },
  "TS-6": { status: "UNMEASURED", note: "no browser ran in W0b" },
  "TS-7": { status: "UNVERIFIED (H10)" },
  "TS-8": { status: "NOT_RUN", owner: "W9a" },
};
assert.equal(report.truthScan["TS-1"].status, "PASS_SCOPED_A0");
report.notes = [
  "Served Content-Type, cache headers, served-bytes hash and manifest/index wiring are W2b/W2a work and are not claimed here.",
];
fs.writeFileSync(
  "docs/ux/evidence/W0b/a0-verification.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    officialSourcesExact: report.officialSourcesExact,
    officialCopiesExact: report.officialCopiesExact,
    outputsExactRecipeAndManifest: report.outputsExactRecipeAndManifest,
    runAvsRunB: report.runAvsRunBvsProduct,
    maskable: report.maskableSafeZone,
    email: report.email,
    inventory: report.inventory.rows + " rows / unowned " + report.inventory.unowned,
    minClear: Math.min(...report.clearSpace.map((c) => c.minMeasured)),
    allClearOk: report.clearSpace.every((c) => c.ok),
  }),
);
