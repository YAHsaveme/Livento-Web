import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { liventoVisualAssets } from "../src/visualMedia.ts";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));

async function sha256(path: string) {
  return createHash("sha256")
    .update(await readFile(path))
    .digest("hex")
    .toUpperCase();
}

test("the production image contract contains the 24 sealed LIVENTO originals", () => {
  assert.equal(liventoVisualAssets.length, 24);
  assert.equal(new Set(liventoVisualAssets.map(({ id }) => id)).size, 24);
  assert.equal(new Set(liventoVisualAssets.map(({ src }) => src)).size, 24);

  for (const asset of liventoVisualAssets) {
    assert.match(asset.src, /^\/assets\/livento\/visual\/[a-z0-9-]+\.webp$/);
    assert.match(asset.sha256, /^[A-F0-9]{64}$/);
    assert.ok(asset.width > 0 && asset.height > 0, asset.id);
    assert.equal(asset.evidence, "illustrative");
    assert.equal(asset.proof, false);
    assert.match(asset.disclosure, /minh họa/i);
    assert.ok(asset.alt.length > 8, asset.id);
    assert.ok(asset.fallback.label.length > 4, asset.id);
    assert.ok(asset.targets.length > 0, asset.id);
  }
});

test("no sealed still competes with the hero film poster for eager loading", () => {
  // The hero film poster is the homepage LCP image; every sealed still now loads lazily.
  assert.deepEqual(
    liventoVisualAssets.filter(({ loading }) => loading === "eager").map(({ id }) => id),
    [],
  );
  for (const asset of liventoVisualAssets) assert.equal(asset.fetchPriority, "auto", asset.id);
});

test("each selected image is copied only to its declared application targets", async () => {
  for (const asset of liventoVisualAssets) {
    for (const target of asset.targets) {
      const path = `${repositoryRoot}apps/${target}/public${asset.src}`;
      assert.equal(await sha256(path), asset.sha256, `${target}:${asset.id}`);
    }
  }
});

test("the contract exposes no film selection; the Homepage film is DEMO SAAS only", async () => {
  const contract = await import("../src/index.ts");
  assert.equal("cinematicMedia" in contract, false);
  assert.equal("findLiventoCinematicMedia" in contract, false);
});
