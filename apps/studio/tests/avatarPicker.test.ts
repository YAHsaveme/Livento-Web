import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";
import {
  choicesFromCast,
  effectiveChoices,
  nextAvatarIndex,
  sameCastChoices,
  withAvatarChoices,
} from "../src/features/avatar-picker/logic.ts";
import { guidedCreateSignature } from "../src/features/studio-actions/guidedSession.ts";

const row = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "nhat-anh",
  display_name: "Nhật Anh",
  gender: "male",
  language: "vi",
  sample_line: "Chào cả nhà.",
  tier: "standard",
  suggested_voice_id: "Hải Đăng",
  eligible: true,
};

test("catalog parser keeps well-formed rows and drops malformed ones", () => {
  const parsed = parseAvatarCatalog({
    avatars: [
      row,
      { ...row, id: "" },
      { ...row, tier: "gold" },
      { ...row, eligible: "yes" },
      { ...row, sample_line: undefined },
      null,
      "x",
    ],
  });
  assert.deepEqual(
    parsed.map((entry) => entry.display_name),
    ["Nhật Anh"],
  );
  assert.deepEqual(parseAvatarCatalog(null), []);
  assert.deepEqual(parseAvatarCatalog({ avatars: "nope" }), []);
});

test("platform thumbnails on the Studio origin survive the catalog filter", () => {
  for (const slug of ["nhat-anh", "nu-mac-dinh"]) {
    const thumbnail_url = `https://studio.livento.id.vn/avatars/${slug}.jpg`;
    assert.equal(
      parseAvatarCatalog({ avatars: [{ ...row, thumbnail_url }] })[0].thumbnail_url,
      thumbnail_url,
    );
  }
  for (const thumbnail_url of [
    null,
    "",
    "/avatars/nhat-anh.jpg",
    "http://studio.livento.id.vn/avatars/nhat-anh.jpg",
    "data:image/jpeg;base64,eA==",
  ]) {
    assert.equal(
      parseAvatarCatalog({ avatars: [{ ...row, thumbnail_url }] })[0].thumbnail_url,
      undefined,
    );
  }
});

test("only an https thumbnail survives and a locked row carries its reason", () => {
  const [safe, unsafe, locked] = parseAvatarCatalog({
    avatars: [
      { ...row, thumbnail_url: "https://cdn.example.test/a.png" },
      { ...row, id: "2", thumbnail_url: "javascript:alert(1)" },
      { ...row, id: "3", eligible: false, locked_reason: "plan_required" },
    ],
  });
  assert.equal(safe.thumbnail_url, "https://cdn.example.test/a.png");
  assert.equal(unsafe.thumbnail_url, undefined);
  assert.equal(locked.eligible, false);
  assert.equal(locked.locked_reason, "plan_required");
});

const entry = (id: string, eligible = true, voice = "Hải Đăng") =>
  parseAvatarCatalog({ avatars: [{ ...row, id, eligible, suggested_voice_id: voice }] })[0];
const member = (host: string, extra: object = {}) =>
  ({
    ai_host_id: host,
    ai_host_config_id: `cfg-${host}`,
    role: "primary",
    position: 0,
    ...extra,
  }) as never;

test("a session always shows an explicit choice: the pick, else the first usable avatar", () => {
  const catalog = [entry("locked", false), entry("a", true, "Trúc Ly"), entry("b")];
  const picked = { h2: { avatar_catalog_id: "b", voice_id: "Hải Đăng" } };
  assert.deepEqual(effectiveChoices(["h1", "h2"], picked, catalog), {
    h1: { avatar_catalog_id: "a", voice_id: "Trúc Ly" },
    h2: { avatar_catalog_id: "b", voice_id: "Hải Đăng" },
  });
  assert.deepEqual(effectiveChoices(["h1"], {}, []), {});
});

test("cast members carry the merchant avatar and voice; a host without a choice is untouched", () => {
  const members = [member("h1"), member("h2")];
  const out = withAvatarChoices(members, { h1: { avatar_catalog_id: "a", voice_id: "Trúc Ly" } });
  assert.equal((out[0] as { avatar_catalog_id?: string }).avatar_catalog_id, "a");
  assert.equal((out[0] as { voice_id?: string }).voice_id, "Trúc Ly");
  assert.equal(out[1], members[1]);
  const noVoice = withAvatarChoices([member("h1")], {
    h1: { avatar_catalog_id: "a", voice_id: "" },
  });
  assert.equal("voice_id" in noVoice[0], false);
});

test("editing an existing session starts from the saved choices and detects real changes", () => {
  const cast = [member("h1", { avatar_catalog_id: "a", voice_id: "Trúc Ly" })];
  assert.deepEqual(choicesFromCast(cast), { h1: { avatar_catalog_id: "a", voice_id: "Trúc Ly" } });
  assert.deepEqual(choicesFromCast(undefined), {});
  const same = { h1: { avatar_catalog_id: "a", voice_id: "Trúc Ly" } };
  assert.equal(sameCastChoices(cast, ["h1"], same), true);
  assert.equal(
    sameCastChoices(cast, ["h1"], { h1: { avatar_catalog_id: "b", voice_id: "Trúc Ly" } }),
    false,
  );
  assert.equal(
    sameCastChoices(cast, ["h1"], { h1: { avatar_catalog_id: "a", voice_id: "Hải Đăng" } }),
    false,
  );
  assert.equal(sameCastChoices(cast, ["h2"], same), false);
});

test("the create-session retry key changes when the avatar choice changes", () => {
  const identity = { platform: "tiktok", platform_account_id: "acc" } as never;
  const a = guidedCreateSignature("t", ["h"], identity, {
    h: { avatar_catalog_id: "a", voice_id: "x" },
  });
  assert.equal(
    a,
    guidedCreateSignature("t", ["h"], identity, { h: { avatar_catalog_id: "a", voice_id: "x" } }),
  );
  assert.notEqual(
    a,
    guidedCreateSignature("t", ["h"], identity, { h: { avatar_catalog_id: "b", voice_id: "x" } }),
  );
});

test("arrow keys move between usable cards, skip locked ones and wrap", () => {
  const items = [entry("a"), entry("b", false), entry("c")];
  assert.equal(nextAvatarIndex(items, 0, "ArrowRight"), 2);
  assert.equal(nextAvatarIndex(items, 2, "ArrowRight"), 0);
  assert.equal(nextAvatarIndex(items, 0, "ArrowLeft"), 2);
  assert.equal(nextAvatarIndex(items, 0, "End"), 2);
  assert.equal(nextAvatarIndex(items, 2, "Home"), 0);
  assert.equal(nextAvatarIndex(items, 0, "a"), null);
  assert.equal(nextAvatarIndex([entry("x", false)], 0, "ArrowRight"), null);
});

test("the KOL step offers the picker per selected host", () => {
  const source = readFileSync(
    new URL("../src/components/studio/StudioKolStep.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /<AvatarPicker/);
  assert.match(source, /Nhân vật AI cho/);
  const picker = readFileSync(
    new URL("../src/components/studio/AvatarPicker.tsx", import.meta.url),
    "utf8",
  );
  assert.match(picker, /role="radiogroup"/);
  assert.match(picker, /aria-disabled=\{!item\.eligible \|\| disabled\}/);
});

test("a new session clears earlier picks and the picker is locked while saving", () => {
  const studio = readFileSync(
    new URL("../src/components/studio/GuidedLiveStudio.tsx", import.meta.url),
    "utf8",
  );
  assert.equal((studio.match(/setPickedAvatars\(\{\}\)/g) ?? []).length, 2);
  const step = readFileSync(
    new URL("../src/components/studio/StudioKolStep.tsx", import.meta.url),
    "utf8",
  );
  assert.match(step, /disabled=\{!canOperate \|\| busy\}/);
});

test("the wizard is single-KOL and shows loading and the current choice in plain words", () => {
  const step = readFileSync(
    new URL("../src/components/studio/StudioKolStep.tsx", import.meta.url),
    "utf8",
  );
  assert.match(step, /const maxCastSize = 1;/);
  assert.match(step, /role="status"/);
  assert.match(step, /Đang chọn:/);
  assert.doesNotMatch(step, /Mặc định cho phiên này|Đồng dẫn/);
  const picker = readFileSync(
    new URL("../src/components/studio/AvatarPicker.tsx", import.meta.url),
    "utf8",
  );
  assert.match(picker, /selectedIndex >= 0 \? selectedIndex/);
});

test("an older multi-KOL draft collapses to one KOL so it can still be saved", () => {
  const studio = readFileSync(
    new URL("../src/components/studio/GuidedLiveStudio.tsx", import.meta.url),
    "utf8",
  );
  assert.match(studio, /function soleKolWhileEditable/);
  assert.equal((studio.match(/soleKolWhileEditable\(stream/g) ?? []).length, 3);
});
