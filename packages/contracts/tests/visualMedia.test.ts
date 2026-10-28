import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { cinematicMedia, liventoVisualAssets } from "../src/visualMedia.ts";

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

test("only the lead hero image may compete for eager loading", () => {
  const eager = liventoVisualAssets.filter(({ loading }) => loading === "eager");
  assert.deepEqual(
    eager.map(({ id }) => id),
    ["hero-beauty-host"],
  );
  assert.equal(eager[0]?.fetchPriority, "high");

  for (const asset of liventoVisualAssets.filter(({ loading }) => loading === "lazy"))
    assert.equal(asset.fetchPriority, "auto", asset.id);
});

test("each selected image is copied only to its declared application targets", async () => {
  for (const asset of liventoVisualAssets) {
    for (const target of asset.targets) {
      const path = `${repositoryRoot}apps/${target}/public${asset.src.replaceAll("/", "\\")}`;
      assert.equal(await sha256(path), asset.sha256, `${target}:${asset.id}`);
    }
  }
});

test("cinematic media cannot gate LCP and always declares a real static escape path", async () => {
  assert.deepEqual(
    cinematicMedia.map(({ id }) => id),
    ["hero-cinematic", "product-studio-cinematic"],
  );

  for (const media of cinematicMedia) {
    assert.equal(media.preload, "none");
    assert.equal(media.autoPlay, true);
    assert.equal(media.muted, true);
    assert.equal(media.loop, true);
    assert.equal(media.playsInline, true);
    assert.equal(media.mobile, "poster");
    assert.equal(media.reducedMotion, "poster");
    assert.equal(media.saveData, "poster");
    assert.notEqual(media.fallbackAssetId, "");

    for (const target of media.targets) {
      const videoPath = `${repositoryRoot}apps/${target}/public${media.src.replaceAll("/", "\\")}`;
      const posterPath = `${repositoryRoot}apps/${target}/public${media.poster.replaceAll("/", "\\")}`;
      assert.equal(await sha256(videoPath), media.sha256, `${target}:${media.id}:video`);
      assert.equal(await sha256(posterPath), media.posterSha256, `${target}:${media.id}:poster`);
    }
  }

  assert.equal(cinematicMedia[0]?.loading, "desktop-progressive");
  assert.equal(cinematicMedia[1]?.loading, "below-fold-intersection");
});
