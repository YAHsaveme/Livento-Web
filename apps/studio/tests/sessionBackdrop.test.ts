import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearBackdrop,
  currentAttachment,
  isBackdropImage,
  libraryImages,
  replaceBackdrop,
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
