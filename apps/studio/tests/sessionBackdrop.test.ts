import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attachmentsForRole,
  clearBackdrop,
  currentAttachment,
  isBackdropImage,
  libraryImages,
  replaceBackdrop,
  withSignedArtifactUrls,
} from "../src/features/studio-actions/sessionBackdrop.ts";
import type { Artifact, SessionAssetAttachment, SessionAssetRole } from "../src/types.ts";

const artifact = (id: string, extra: Partial<Artifact> = {}) =>
  ({
    id,
    tenant_id: "t",
    type: "image",
    url: `https://x/${id}.png`,
    status: "ready",
    ...extra,
  }) as Artifact;
const attachment = (id: string, role: SessionAssetRole, artifactID: string) =>
  ({ id, role, artifact_id: artifactID, artifact: artifact(artifactID) }) as SessionAssetAttachment;

function handlers(failAttach = false) {
  const calls: string[] = [];
  return {
    calls,
    onAttach: async (item: Artifact, role: SessionAssetRole) => {
      calls.push(`attach:${role}:${item.id}`);
      return !failAttach;
    },
    onDetach: async (id: string) => {
      calls.push(`detach:${id}`);
      return true;
    },
  };
}

test("the slot shows the last attachment of its role and ignores other roles", () => {
  const assets = [
    attachment("a1", "background", "m1"),
    attachment("a2", "overlay", "m2"),
    attachment("a3", "background", "m3"),
    attachment("a4", "audio_track", "m4"),
  ];
  assert.equal(currentAttachment(assets, "background")?.id, "a3");
  assert.equal(currentAttachment(assets, "overlay")?.id, "a2");
  assert.equal(currentAttachment([], "overlay"), undefined);
});

test("replacing attaches the new image first, then detaches every old one of that role", async () => {
  const h = handlers();
  const assets = [
    attachment("a1", "background", "m1"),
    attachment("a2", "overlay", "m2"),
    attachment("a3", "background", "m3"),
  ];
  assert.equal(await replaceBackdrop(assets, "background", artifact("m9"), h), true);
  assert.deepEqual(h.calls, ["attach:background:m9", "detach:a1", "detach:a3"]);
});

test("an attachment listed twice is detached once", async () => {
  const h = handlers();
  const assets = [attachment("a1", "audio_track", "m1"), attachment("a1", "audio_track", "m1")];
  assert.equal(await replaceBackdrop(assets, "audio_track", artifact("m9"), h), true);
  assert.deepEqual(h.calls, ["attach:audio_track:m9", "detach:a1"]);
});

test("a failed attach keeps the old image and detaches nothing", async () => {
  const h = handlers(true);
  const assets = [attachment("a1", "overlay", "m2")];
  assert.equal(await replaceBackdrop(assets, "overlay", artifact("m9"), h), false);
  assert.deepEqual(h.calls, ["attach:overlay:m9"]);
});

test("choosing the image that is already in the slot does nothing", async () => {
  const h = handlers();
  assert.equal(
    await replaceBackdrop([attachment("a1", "background", "m1")], "background", artifact("m1"), h),
    true,
  );
  assert.deepEqual(h.calls, []);
});

test("an empty slot just attaches", async () => {
  const h = handlers();
  assert.equal(await replaceBackdrop([], "overlay", artifact("m1"), h), true);
  assert.deepEqual(h.calls, ["attach:overlay:m1"]);
});

test("clearing removes every attachment of the role and leaves other roles alone", async () => {
  const h = handlers();
  const assets = [
    attachment("a1", "background", "m1"),
    attachment("a2", "overlay", "m2"),
    attachment("a3", "background", "m3"),
  ];
  assert.equal(await clearBackdrop(assets, "background", h.onDetach), true);
  assert.deepEqual(h.calls, ["detach:a1", "detach:a3"]);
});

test("only JPG, PNG and WebP files are accepted", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"])
    assert.equal(isBackdropImage({ type }), true, type);
  for (const type of ["image/gif", "image/svg+xml", "video/mp4", "audio/mpeg", ""])
    assert.equal(isBackdropImage({ type }), false, type);
});

test("the picker lists usable images only", () => {
  const media = [
    artifact("img"),
    artifact("vid", { type: "video" }),
    artifact("aud", { type: "audio" }),
    artifact("gone", { status: "archived" }),
    artifact("bad", { status: "failed" }),
    artifact("nourl", { url: "" }),
  ];
  assert.deepEqual(
    libraryImages(media).map((item) => item.id),
    ["img"],
  );
});

// Stickers belong to the stage editor, not to the "Lớp phủ" slot --------------------------------

const placed = (id: string, kind?: string) =>
  ({
    id,
    role: "overlay",
    artifact_id: `m-${id}`,
    artifact: artifact(`m-${id}`),
    playback_config: { layout: { kind, x_pct: 50, y_pct: 50, w_pct: 30 } },
  }) as SessionAssetAttachment;

test("the overlay slot ignores stickers and extra images", () => {
  const assets = [
    attachment("flat", "overlay", "m1"),
    placed("s", "sticker"),
    placed("i", "image"),
  ];
  assert.deepEqual(
    attachmentsForRole(assets, "overlay").map((item) => item.id),
    ["flat"],
  );
});

test("the overlay slot still owns an overlay placed with the plain kind", () => {
  assert.deepEqual(
    attachmentsForRole([placed("o", "overlay")], "overlay").map((item) => item.id),
    ["o"],
  );
});

test("a sticker added last is not the overlay slot's current image", () => {
  const assets = [attachment("flat", "overlay", "m1"), placed("s", "sticker")];
  assert.equal(currentAttachment(assets, "overlay")?.id, "flat");
});

test("replacing the overlay detaches the old overlay and keeps the stickers", async () => {
  const h = handlers();
  const assets = [attachment("flat", "overlay", "m1"), placed("s", "sticker")];
  await replaceBackdrop(assets, "overlay", artifact("m9"), h);
  assert.deepEqual(h.calls, ["attach:overlay:m9", "detach:flat"]);
});

test("clearing the overlay leaves every sticker attached", async () => {
  const h = handlers();
  const assets = [
    attachment("flat", "overlay", "m1"),
    placed("s", "sticker"),
    placed("i", "image"),
  ];
  await clearBackdrop(assets, "overlay", h.onDetach);
  assert.deepEqual(h.calls, ["detach:flat"]);
});

test("replacing the music attaches the new track then detaches the old one", async () => {
  const h = handlers();
  await replaceBackdrop([attachment("a1", "audio_track", "m1")], "audio_track", artifact("m9"), h);
  assert.deepEqual(h.calls, ["attach:audio_track:m9", "detach:a1"]);
});

test("an attachment saved without a playback config still counts as a flat overlay", () => {
  assert.equal(currentAttachment([attachment("flat", "overlay", "m1")], "overlay")?.id, "flat");
});

test("an attached artifact is shown with the signed URL the library lists for it", () => {
  const asset = attachment("a1", "background", "art-1");
  asset.artifact = artifact("art-1", { url: "https://bucket.s3.amazonaws.com/studio/art-1.webp" });
  const [shown] = withSignedArtifactUrls(
    [asset],
    [artifact("art-1", { url: "https://signed/art-1?sig=1" })],
  );
  assert.equal(shown.artifact?.url, "https://signed/art-1?sig=1");
});

test("an attached artifact the library does not list keeps its own URL", () => {
  const asset = attachment("a1", "background", "art-1");
  const [shown] = withSignedArtifactUrls([asset], [artifact("other")]);
  assert.equal(shown.artifact?.url, "https://x/art-1.png");
});

test("signing the URLs leaves the attachment itself and the original list untouched", () => {
  const asset = attachment("a1", "background", "art-1");
  const [shown] = withSignedArtifactUrls([asset], [artifact("art-1", { url: "https://signed/1" })]);
  assert.equal(asset.artifact?.url, "https://x/art-1.png");
  assert.equal(shown.id, "a1");
});
