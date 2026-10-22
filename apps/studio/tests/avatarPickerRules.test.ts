import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";
import {
  castHasDistinctAvatars,
  effectiveChoices,
  takenByOthers,
} from "../src/features/avatar-picker/logic.ts";

const catalog = parseAvatarCatalog({
  avatars: ["a", "b", "c"].map((id, index) => ({
    id,
    slug: `slug-${id}`,
    display_name: id.toUpperCase(),
    gender: "female",
    language: "vi",
    sample_line: "Chào.",
    tier: "standard",
    suggested_voice_id: `voice-${id}`,
    eligible: index !== 2,
  })),
});

test("each selected KOL gets a different default avatar", () => {
  const choices = effectiveChoices(["h1", "h2"], {}, catalog);
  assert.equal(choices.h1.avatar_catalog_id, "a");
  assert.equal(choices.h2.avatar_catalog_id, "b");
  assert.equal(castHasDistinctAvatars(["h1", "h2"], choices), true);
});

test("an explicit pick is kept and reserved, so the default skips it", () => {
  const picked = { h2: { avatar_catalog_id: "a", voice_id: "voice-a" } };
  const choices = effectiveChoices(["h1", "h2"], picked, catalog);
  assert.equal(choices.h2.avatar_catalog_id, "a");
  assert.equal(choices.h1.avatar_catalog_id, "b");
});

test("with fewer usable avatars than KOLs the cast is not complete and cannot continue", () => {
  const choices = effectiveChoices(["h1", "h2", "h3"], {}, catalog);
  assert.equal(choices.h3, undefined);
  assert.equal(castHasDistinctAvatars(["h1", "h2", "h3"], choices), false);
  assert.equal(castHasDistinctAvatars(["h1"], {}), false);
});

test("two KOLs sharing one avatar is detected", () => {
  const same = {
    h1: { avatar_catalog_id: "a", voice_id: "x" },
    h2: { avatar_catalog_id: "a", voice_id: "x" },
  };
  assert.equal(castHasDistinctAvatars(["h1", "h2"], same), false);
});

test("the picker of one KOL sees which avatars the others use", () => {
  const choices = {
    h1: { avatar_catalog_id: "a", voice_id: "" },
    h2: { avatar_catalog_id: "b", voice_id: "" },
  };
  assert.deepEqual(takenByOthers("h1", choices), { b: "h2" });
  assert.deepEqual(takenByOthers("h3", choices), { a: "h1", b: "h2" });
});
