import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  authority,
  sources,
  pngs,
  ico,
  alts,
  outputs,
  officialRoots,
  sourceFor,
  sourceBytes,
  pngOptions,
  backgrounds,
  sha,
  assertOutput,
} from "./contract.mjs";

const require = createRequire(import.meta.url);
const sharp = require("../../node_modules/sharp");
const root = path.resolve(import.meta.dirname, "../..");
const evidenceRoot = "docs/ux/evidence/W0b";
const runRoot = `${evidenceRoot}/render-tmp`;

export function verifyEnvironment() {
  assert.equal(process.cwd().toLowerCase(), root.toLowerCase(), "run from frozen worktree root");
  assert.equal(
    root.replaceAll("\\", "/").toLowerCase(),
    authority.worktree.toLowerCase(),
    "frozen worktree",
  );
  const pkg = JSON.parse(fs.readFileSync("package.json"));
  const lock = JSON.parse(fs.readFileSync("package-lock.json"));
  assert.equal(pkg.devDependencies.sharp, "0.35.5");
  assert.equal(pkg.dependencies?.sharp, undefined, "renderer is dev tooling only");
  assert.equal(lock.packages[""].devDependencies.sharp, "0.35.5");
  assert.equal(lock.packages["node_modules/sharp"].version, "0.35.5");
  assert.equal(lock.packages["node_modules/sharp"].dev, true);
  const expected = {
    node: "v24.14.0",
    platform: "win32",
    arch: "x64",
    sharp: "0.35.5",
    vips: "8.18.7",
    rsvg: "2.63.2",
    png: "1.6.58",
  };
  const actual = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    sharp: sharp.versions.sharp,
    vips: sharp.versions.vips,
    rsvg: sharp.versions.rsvg,
    png: sharp.versions.png,
  };
  assert.deepEqual(actual, expected, "BLOCKED_GENERATION_ENVIRONMENT");
  for (const s of sources) sourceBytes(s);
  return {
    ...actual,
    nativeVersions: sharp.versions,
    license: require("../../node_modules/sharp/package.json").license,
  };
}

function write(file, b) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, b);
}

function icoContainer(pngBuffers) {
  const header = Buffer.alloc(54);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(3, 4);
  let offset = 54;
  const payloads = [16, 32, 48].map((n, i) => {
    const b = pngBuffers.get(`apps/studio/public/favicon-${n}.png`),
      p = 6 + i * 16;
    header[p] = n;
    header[p + 1] = n;
    header.writeUInt16LE(1, p + 4);
    header.writeUInt16LE(32, p + 6);
    header.writeUInt32LE(b.length, p + 8);
    header.writeUInt32LE(offset, p + 12);
    offset += b.length;
    return b;
  });
  return Buffer.concat([header, ...payloads]);
}

async function renderSet(directory) {
  assert.ok(!fs.existsSync(directory), `fresh render directory required: ${directory}`);
  const buffers = new Map();
  for (const o of pngs) {
    const s = await sharp(sourceBytes(sourceFor(o.source)), { density: 288 })
      .resize({ height: o.artH, kernel: sharp.kernel.lanczos3 })
      .toColourspace("srgb")
      .png(pngOptions)
      .toBuffer({ resolveWithObject: true });
    assert.equal(s.info.width, o.artW, `BLOCKED_GENERATION_ENVIRONMENT art width: ${o.path}`);
    assert.equal(s.info.height, o.artH);
    assert.equal(Math.floor((o.width - o.artW) / 2), o.left);
    assert.equal(Math.floor((o.height - o.artH) / 2), o.top);
    for (const side of ["left", "top", "right", "bottom"])
      assert.ok(o[side] >= o.artH / 4, `clear space: ${o.path}`);
    if (o.path.includes("maskable")) assert.ok(Math.hypot(o.artW / 2, o.artH / 2) <= o.width * 0.4);
    const b = await sharp({
      create: {
        width: o.width,
        height: o.height,
        channels: 4,
        background: backgrounds[o.background],
      },
    })
      .composite([{ input: s.data, left: o.left, top: o.top }])
      .toColourspace("srgb")
      .png(pngOptions)
      .toBuffer();
    assertOutput(b, o);
    buffers.set(o.path, b);
    write(`${directory}/${o.path}`, b);
  }
  const ib = icoContainer(buffers);
  assertOutput(ib, ico);
  buffers.set(ico.path, ib);
  write(`${directory}/${ico.path}`, ib);
  for (const o of alts) {
    const b = Buffer.from("LIVENTO", "utf8");
    assertOutput(b, o);
    buffers.set(o.path, b);
    write(`${directory}/${o.path}`, b);
  }
  return buffers;
}

export async function generate() {
  const environment = verifyEnvironment();
  const runA = await renderSet(`${runRoot}/runA`);
  const runB = await renderSet(`${runRoot}/runB`);
  for (const o of outputs) {
    assertOutput(runA.get(o.path), o);
    assertOutput(runB.get(o.path), o);
    assert.deepEqual(runA.get(o.path), runB.get(o.path), o.path);
  }
  // Product files are accepted only after BOTH fresh render sets match the frozen recipe.
  const officialCopies = [];
  for (const s of sources)
    for (const dir of officialRoots) {
      const file = `${dir}/${s.name}`,
        b = sourceBytes(s);
      write(file, b);
      officialCopies.push({
        path: file,
        source: s.name,
        sourceSha256: s.sha256,
        sha256: sha(b),
        bytes: b.length,
      });
    }
  for (const o of outputs) write(o.path, runA.get(o.path));
  const provenance = {
    recipeSha256: authority.generationRecipe.sha256,
    generatorSha256: sha(fs.readFileSync(import.meta.filename)),
    rootLockSha256: sha(fs.readFileSync("package-lock.json")),
  };
  const renderer = {
    name: "sharp",
    version: environment.sharp,
    license: environment.license,
    node: environment.node,
    platform: environment.platform,
    arch: environment.arch,
    nativeVersions: sharp.versions,
  };
  const manifest = {
    schemaVersion: 1,
    wave: "W0b",
    level: "A0",
    ...provenance,
    officialSourceManifestSha256: authority.brandManifest.sha256,
    environment,
    officialCopies,
    outputs: outputs.map((o) => ({
      path: o.path,
      source: {
        asset: o.source,
        name: sourceFor(o.source).name,
        sha256: sourceFor(o.source).sha256,
      },
      renderer,
      ...provenance,
      width: o.width ?? null,
      height: o.height ?? null,
      bytes: o.bytes,
      sha256: o.sha256,
      stableUrl: o.path.startsWith("apps/studio/"),
      laterServingOwner: "W2b",
      parameters: o.width
        ? {
            density: 288,
            colourspace: "srgb",
            kernel: "lanczos3",
            channels: 4,
            png: pngOptions,
            backgroundRgba: backgrounds[o.background],
            background: o.background,
            artW: o.artW,
            artH: o.artH,
            left: o.left,
            top: o.top,
            right: o.right,
            bottom: o.bottom,
            metadata: "stripped",
          }
        : o.path.endsWith(".ico")
          ? {
              container: "Node built-in Buffer",
              reserved: 0,
              type: 1,
              count: 3,
              planes: 1,
              bitCount: 32,
              sizes: [16, 32, 48],
              payloads: [16, 32, 48].map((n) => `apps/studio/public/favicon-${n}.png`),
            }
          : { encoding: "utf8", text: "LIVENTO", bom: false, trailingNewline: false },
    })),
  };
  write("brand/derivatives.manifest.json", JSON.stringify(manifest, null, 2) + "\n");
  const result = {
    timestampUtc: new Date().toISOString(),
    level: "A0",
    ...provenance,
    officialSources: sources.length,
    officialCopies: officialCopies.length,
    derivatives: outputs.length,
    runA: outputs.length,
    runB: outputs.length,
    diffCount: 0,
    recipeMismatchCount: 0,
    environment,
  };
  write(`${evidenceRoot}/generation.json`, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  try {
    if (process.argv.includes("--verify-environment"))
      console.log(JSON.stringify(verifyEnvironment()));
    else await generate();
  } catch (e) {
    console.error("BLOCKED_GENERATION_ENVIRONMENT", e.stack);
    process.exitCode = 1;
  }
}
