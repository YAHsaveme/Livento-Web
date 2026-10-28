import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sharp = require("../../node_modules/sharp");
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const root = path.resolve(import.meta.dirname, "../..");
const manifestPath = path.join(root, "brand/current-wave-derivatives.manifest.json");
const generatorPath = path.join(root, "scripts/brand/generate-current-wave-assets.mjs");
const asset3Path = path.join(root, "apps/site/public/brand/official/livento-logoAsset-3.svg");
const asset3Sha256 = "a18406c370a7b51fa9bfad26c1e647faa785ac1938d559ab89da969035e7811a";
const expected = new Map([
  ["apps/site/app/opengraph-image.png", [1200, 630]],
  ["apps/site/app/twitter-image.png", [1200, 630]],
  ["apps/studio/public/pwa/icon-monochrome-512.png", [512, 512]],
]);

test("current-wave social and monochrome outputs are deterministic Asset-3 derivatives", async () => {
  assert.equal(sha256(fs.readFileSync(asset3Path)), asset3Sha256, "Asset 3 authority drifted");
  assert.ok(fs.existsSync(generatorPath), "current-wave generator is missing");
  assert.ok(fs.existsSync(manifestPath), "current-wave authority manifest is missing");

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.wave, "customer-ready-20261028");
  assert.deepEqual(manifest.source, {
    asset: "a3",
    name: "livento-logoAsset-3.svg",
    sha256: asset3Sha256,
  });
  assert.equal(manifest.generatorSha256, sha256(fs.readFileSync(generatorPath)));
  assert.equal(manifest.outputs.length, expected.size);

  for (const [relativePath, dimensions] of expected) {
    const outputPath = path.join(root, relativePath);
    const row = manifest.outputs.find((output) => output.path === relativePath);
    assert.ok(row, `missing current-wave manifest row: ${relativePath}`);
    assert.equal(row.sourceAsset, "a3", `${relativePath} must derive from Asset 3`);
    assert.equal(row.sourceSha256, asset3Sha256);
    const bytes = fs.readFileSync(outputPath);
    assert.equal(row.bytes, bytes.length);
    assert.equal(row.sha256, sha256(bytes));
    const metadata = await sharp(bytes).metadata();
    assert.deepEqual([metadata.width, metadata.height], dimensions);
  }

  const generator = await import("../../scripts/brand/generate-current-wave-assets.mjs");
  await generator.verifyCurrentWave();
});

test("historical W0b provenance remains sealed and separate", () => {
  const historical = JSON.parse(
    fs.readFileSync(path.join(root, "brand/derivatives.manifest.json"), "utf8"),
  );
  assert.equal(historical.wave, "W0b");
  assert.equal(historical.outputs.length, 16);
  assert.equal(
    historical.outputs.find((output) => output.path === "apps/site/app/opengraph-image.png").source
      .asset,
    "a6",
  );
  assert.equal(
    historical.outputs.find(
      (output) => output.path === "apps/studio/public/pwa/icon-monochrome-512.png",
    ).source.asset,
    "a5",
  );
});
