import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = require("../../node_modules/sharp");
const root = path.resolve(import.meta.dirname, "../..");
const sourcePath = path.join(root, "apps/site/public/brand/official/livento-logoAsset-3.svg");
const manifestPath = path.join(root, "brand/current-wave-derivatives.manifest.json");
const asset3Sha256 = "a18406c370a7b51fa9bfad26c1e647faa785ac1938d559ab89da969035e7811a";
const png = {
  compressionLevel: 9,
  adaptiveFiltering: false,
  palette: false,
  progressive: false,
  force: true,
};
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

const outputSpecs = [
  {
    path: "apps/site/app/opengraph-image.png",
    role: "social-preview",
    width: 1200,
    height: 630,
  },
  {
    path: "apps/site/app/twitter-image.png",
    role: "social-preview",
    width: 1200,
    height: 630,
  },
  {
    path: "apps/studio/public/pwa/icon-monochrome-512.png",
    role: "pwa-monochrome",
    width: 512,
    height: 512,
  },
];

function sourceBytes() {
  const bytes = fs.readFileSync(sourcePath);
  assert.equal(sha256(bytes), asset3Sha256, "Asset 3 authority drifted");
  return bytes;
}

async function renderSocialPreview() {
  const logo = await sharp(sourceBytes(), { density: 288 })
    .resize({ height: 330, kernel: sharp.kernel.lanczos3 })
    .toColourspace("srgb")
    .png(png)
    .toBuffer({ resolveWithObject: true });
  assert.equal(logo.info.width, 260);
  assert.equal(logo.info.height, 330);

  const background = Buffer.from(`
    <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="mist" cx="50%" cy="43%" r="64%">
          <stop offset="0" stop-color="#B3CDE0" stop-opacity=".36"/>
          <stop offset=".46" stop-color="#2B5C92" stop-opacity=".22"/>
          <stop offset="1" stop-color="#0C1446" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ribbon" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#B3CDE0" stop-opacity=".24"/>
          <stop offset="1" stop-color="#2B5C92" stop-opacity=".04"/>
        </linearGradient>
        <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#FFFFFF" stop-opacity=".98"/>
          <stop offset="1" stop-color="#B3CDE0" stop-opacity=".92"/>
        </linearGradient>
        <filter id="shadow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="24" stdDeviation="28" flood-color="#02082B" flood-opacity=".44"/>
        </filter>
      </defs>
      <rect width="1200" height="630" fill="#0C1446"/>
      <rect width="1200" height="630" fill="url(#mist)"/>
      <path d="M-90 510 C260 260 360 650 700 390 S1130 120 1310 260" fill="none" stroke="url(#ribbon)" stroke-width="92" stroke-linecap="round"/>
      <path d="M-70 126 C240 340 440 42 735 206 S1060 486 1280 360" fill="none" stroke="#FFFFFF" stroke-opacity=".055" stroke-width="2"/>
      <g filter="url(#shadow)">
        <rect x="416" y="72" width="368" height="486" rx="104" fill="url(#glass)"/>
        <rect x="417" y="73" width="366" height="484" rx="103" fill="none" stroke="#FFFFFF" stroke-opacity=".9" stroke-width="2"/>
      </g>
      <circle cx="600" cy="315" r="236" fill="none" stroke="#B3CDE0" stroke-opacity=".16"/>
      <circle cx="600" cy="315" r="272" fill="none" stroke="#FFFFFF" stroke-opacity=".08"/>
    </svg>
  `);

  return sharp(background)
    .composite([{ input: logo.data, left: 470, top: 150 }])
    .toColourspace("srgb")
    .png(png)
    .toBuffer();
}

async function renderMonochromeIcon() {
  const source = await sharp(sourceBytes(), { density: 288 })
    .resize({ height: 340, kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .toColourspace("srgb")
    .png(png)
    .toBuffer({ resolveWithObject: true });
  assert.equal(source.info.width, 267);
  assert.equal(source.info.height, 340);

  const logo = await sharp({
    create: {
      width: 267,
      height: 340,
      channels: 4,
      background: { r: 12, g: 20, b: 70, alpha: 1 },
    },
  })
    .composite([{ input: source.data, blend: "dest-in" }])
    .png(png)
    .toBuffer();

  return sharp({
    create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: logo, left: 122, top: 86 }])
    .toColourspace("srgb")
    .png(png)
    .toBuffer();
}

async function renderOutputs() {
  const social = await renderSocialPreview();
  const monochrome = await renderMonochromeIcon();
  return new Map([
    [outputSpecs[0].path, social],
    [outputSpecs[1].path, social],
    [outputSpecs[2].path, monochrome],
  ]);
}

function makeManifest(outputs) {
  const generatorSha256 = sha256(fs.readFileSync(import.meta.filename));
  return {
    schemaVersion: 1,
    wave: "customer-ready-20261028",
    source: {
      asset: "a3",
      name: "livento-logoAsset-3.svg",
      sha256: asset3Sha256,
    },
    generator: "scripts/brand/generate-current-wave-assets.mjs",
    generatorSha256,
    renderer: { name: "sharp", version: sharp.versions.sharp },
    outputs: outputSpecs.map((spec) => {
      const bytes = outputs.get(spec.path);
      return {
        ...spec,
        sourceAsset: "a3",
        sourceSha256: asset3Sha256,
        bytes: bytes.length,
        sha256: sha256(bytes),
      };
    }),
  };
}

export async function generateCurrentWave() {
  assert.equal(process.cwd().toLowerCase(), root.toLowerCase(), "run from repository root");
  const outputs = await renderOutputs();
  for (const [relativePath, bytes] of outputs) {
    fs.writeFileSync(path.join(root, relativePath), bytes);
  }
  fs.writeFileSync(manifestPath, `${JSON.stringify(makeManifest(outputs), null, 2)}\n`);
}

export async function verifyCurrentWave() {
  const outputs = await renderOutputs();
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.deepEqual(manifest, makeManifest(outputs), "current-wave manifest drifted");
  for (const [relativePath, bytes] of outputs) {
    assert.deepEqual(fs.readFileSync(path.join(root, relativePath)), bytes, relativePath);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  if (process.argv.includes("--check")) await verifyCurrentWave();
  else await generateCurrentWave();
}
