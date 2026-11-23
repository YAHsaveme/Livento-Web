import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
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

test("no sealed still competes with the hero film poster for eager loading", () => {
  // The hero film poster is the homepage LCP image; every sealed still now loads lazily.
  assert.deepEqual(
    liventoVisualAssets.filter(({ loading }) => loading === "eager").map(({ id }) => id),
    [],
  );
  for (const asset of liventoVisualAssets) assert.equal(asset.fetchPriority, "auto", asset.id);
  assert.equal(cinematicMedia[0]?.loading, "idle-after-load");
});

test("each selected image is copied only to its declared application targets", async () => {
  for (const asset of liventoVisualAssets) {
    for (const target of asset.targets) {
      const path = `${repositoryRoot}apps/${target}/public${asset.src}`;
      assert.equal(await sha256(path), asset.sha256, `${target}:${asset.id}`);
    }
  }
});

// Byte ceilings per file (WebM and MP4 alike) keep the films cheap on phones.
const budgets = {
  "hero-cinematic": { landscape: 2_200_000, portrait: 1_400_000 },
  "product-studio-cinematic": { landscape: 4_000_000, portrait: 2_500_000 },
} as const;

test("films cannot gate LCP and always declare a real static escape path", async () => {
  assert.deepEqual(
    cinematicMedia.map(({ id, kind }) => [id, kind]),
    [
      ["hero-cinematic", "ambient-loop"],
      ["product-studio-cinematic", "story-film"],
    ],
  );

  for (const media of cinematicMedia) {
    assert.equal(media.preload, "none");
    assert.equal(media.autoPlay, true);
    assert.equal(media.muted, true);
    assert.equal(media.hasAudio, false);
    assert.equal(media.loop, true);
    assert.equal(media.playsInline, true);
    assert.equal(media.fps, 30);
    assert.equal(media.mobile, "portrait-rendition");
    assert.equal(media.reducedMotion, "poster");
    assert.equal(media.saveData, "poster");
    assert.notEqual(media.fallbackAssetId, "");
    assert.ok(media.seamSsim >= 0.9, `${media.id} loop seam ${media.seamSsim}`);
    assert.deepEqual(media.targets, ["site"]);
    assert.deepEqual(
      media.renditions.map(({ orientation, media: query }) => [orientation, query]),
      [
        ["landscape", "(min-width: 768px)"],
        ["portrait", "(max-width: 767px)"],
      ],
    );
  }

  assert.equal(cinematicMedia[0]?.loading, "idle-after-load");
  assert.equal(cinematicMedia[1]?.loading, "below-fold-intersection");
  assert.ok(cinematicMedia[0]!.durationSeconds >= 10 && cinematicMedia[0]!.durationSeconds <= 16);
  assert.ok(cinematicMedia[1]!.durationSeconds >= 25 && cinematicMedia[1]!.durationSeconds <= 40);
});

test("every film rendition ships WebM before MP4 within budget and matches its sealed hash", async () => {
  for (const media of cinematicMedia) {
    for (const rendition of media.renditions) {
      const portrait = rendition.orientation === "portrait";
      assert.ok(portrait ? rendition.height > rendition.width : rendition.width > rendition.height);
      assert.deepEqual(
        rendition.sources.map(({ type }) => type),
        ["video/webm", "video/mp4"],
      );
      for (const source of rendition.sources) {
        assert.match(source.src, /^\/assets\/livento\/film\/livento-film-[a-z-]+\.(webm|mp4)$/);
        assert.ok(source.bytes <= budgets[media.id][rendition.orientation], source.src);
        for (const target of media.targets) {
          const file = `${repositoryRoot}apps/${target}/public${source.src}`;
          assert.equal((await stat(file)).size, source.bytes, source.src);
          assert.equal(await sha256(file), source.sha256, `${target}:${source.src}`);
        }
      }
      for (const target of media.targets)
        assert.equal(
          await sha256(`${repositoryRoot}apps/${target}/public${rendition.poster}`),
          rendition.posterSha256,
          `${target}:${rendition.poster}`,
        );
    }
  }
});
