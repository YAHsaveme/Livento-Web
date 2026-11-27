import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";
import {
  castHasDistinctAvatars,
  continueBlockedReason,
  defaultVoiceLabel,
  effectiveChoices,
  hostPreviewImage,
  suggestedVoiceName,
  takenByOthers,
  voiceInUseLabel,
  voiceLabel,
  voiceSummaryLabel,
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

test("changing the look keeps the chosen voice in one update, or takes the suggested one", async () => {
  const { choiceForAvatar, needsVoiceQuestion } =
    await import("../src/features/avatar-picker/logic.ts");
  const a = { id: "a", suggested_voice_id: "Hải Đăng" } as never;
  const b = { id: "b", suggested_voice_id: "Trúc Ly" } as never;
  assert.deepEqual(choiceForAvatar(b, "Hải Đăng"), {
    avatar_catalog_id: "b",
    voice_id: "Hải Đăng",
  });
  assert.deepEqual(choiceForAvatar(b), { avatar_catalog_id: "b", voice_id: "Trúc Ly" });
  assert.equal(needsVoiceQuestion({ avatar_catalog_id: "a", voice_id: "Hải Đăng" }, a, b), false);
  assert.equal(needsVoiceQuestion({ avatar_catalog_id: "a", voice_id: "Khác" }, a, b), true);
  assert.equal(needsVoiceQuestion({ avatar_catalog_id: "a", voice_id: "Trúc Ly" }, a, b), false);
  assert.equal(needsVoiceQuestion({ avatar_catalog_id: "a", voice_id: "" }, a, b), false);
});

// A shop owner is shown the name of the suggested voice, never its internal id.
const voices = [
  { id: "vo-1", name: "Giọng Hà Nội nữ" },
  { id: "vo-2", name: "Giọng Sài Gòn nam" },
];

test("a suggested voice is shown by its name", () => {
  assert.equal(suggestedVoiceName("vo-2", voices), "Giọng Sài Gòn nam");
});

test("a suggested voice the list does not know has no name to show", () => {
  assert.equal(suggestedVoiceName("vo-9", voices), null);
});

test("no suggested voice or an empty list has no name either", () => {
  assert.equal(suggestedVoiceName(undefined, voices), null);
  assert.equal(suggestedVoiceName("", voices), null);
  assert.equal(suggestedVoiceName("vo-1", []), null);
});

test("a voice is labelled by name, by id when unknown, and by the default when empty", () => {
  assert.equal(voiceLabel("vo-1", voices), "Giọng Hà Nội nữ");
  assert.equal(voiceLabel("vo-9", voices), "vo-9");
  assert.equal(voiceLabel("", voices), defaultVoiceLabel);
});

// When the voice list could not be loaded the voice in use is still described, without its id.
test("without a voice list the voice in use is described, not named by id", () => {
  assert.equal(voiceInUseLabel("", "vo-1"), defaultVoiceLabel);
  assert.equal(voiceInUseLabel("vo-1", "vo-1"), "giọng gợi ý của diện mạo");
  assert.equal(voiceInUseLabel("vo-7", "vo-1"), "giọng bạn đã chọn trước đó");
  assert.equal(voiceInUseLabel("vo-7", undefined), "giọng bạn đã chọn trước đó");
});

// The continue button says why it is off, in words a shop owner can act on.
const ready = {
  canOperate: true,
  busy: false,
  hostCount: 1,
  readyHostCount: 1,
  selectedCount: 1,
  catalogReady: true,
  allHaveDistinctAvatar: true,
};

test("nothing blocks a complete choice", () => {
  assert.equal(continueBlockedReason(ready), null);
});

test("a host that is not chosen asks to choose one", () => {
  assert.equal(
    continueBlockedReason({ ...ready, selectedCount: 0 }),
    "Chọn một người dẫn ở trên để tiếp tục.",
  );
});

test("when no host is ready the reason points to the host settings", () => {
  assert.match(
    continueBlockedReason({ ...ready, selectedCount: 0, readyHostCount: 0 }) ?? "",
    /Chưa có người dẫn nào sẵn sàng.*Người dẫn AI/,
  );
});

test("a chosen host without its own look asks for a look", () => {
  assert.equal(
    continueBlockedReason({ ...ready, allHaveDistinctAvatar: false }),
    "Chọn diện mạo cho người dẫn để tiếp tục.",
  );
});

test("a missing permission is named before anything else", () => {
  assert.match(
    continueBlockedReason({ ...ready, canOperate: false, selectedCount: 0 }) ?? "",
    /chưa lưu được ở bước này/,
  );
});

test("an empty host list, a loading or failed catalog and a busy save have their own messages", () => {
  assert.equal(continueBlockedReason({ ...ready, hostCount: 0, selectedCount: 0 }), null);
  assert.equal(continueBlockedReason({ ...ready, catalogReady: false }), null);
  assert.equal(continueBlockedReason({ ...ready, busy: true }), null);
});

// The stage editor draws the look the shop chose for the host, not just its initials.
const looks = parseAvatarCatalog({
  avatars: [
    {
      id: "look-a",
      slug: "look-a",
      display_name: "Một",
      gender: "female",
      language: "vi",
      sample_line: "Chào.",
      tier: "standard",
      eligible: true,
      thumbnail_url: "https://cdn.example/a.jpg",
    },
    {
      id: "look-b",
      slug: "look-b",
      display_name: "Hai",
      gender: "male",
      language: "vi",
      sample_line: "Chào.",
      tier: "standard",
      eligible: true,
    },
  ],
});
const cast = [
  { ai_host_id: "h1", position: 1, avatar_catalog_id: "look-a" },
  { ai_host_id: "h2", position: 2, avatar_catalog_id: "look-b" },
  { ai_host_id: "h3", position: 3 },
];

test("a host is shown with the thumbnail of the look it was given", () => {
  assert.equal(hostPreviewImage(cast, "h1", looks), "https://cdn.example/a.jpg");
});

test("a look without a thumbnail, no look, an unknown host or no cast gives no image", () => {
  assert.equal(hostPreviewImage(cast, "h2", looks), undefined);
  assert.equal(hostPreviewImage(cast, "h3", looks), undefined);
  assert.equal(hostPreviewImage(cast, "zz", looks), undefined);
  assert.equal(hostPreviewImage(undefined, "h1", looks), undefined);
});

test("a look that is not in the catalog any more gives no image", () => {
  assert.equal(
    hostPreviewImage([{ ai_host_id: "h1", position: 1, avatar_catalog_id: "gone" }], "h1", looks),
    undefined,
  );
});

// The one-line summary of the host step is a whole phrase and never carries a voice id.
test("the summary names a known voice", () => {
  assert.equal(voiceSummaryLabel("vo-1", voices, "vo-2"), "Giọng Hà Nội nữ");
});

test("the summary does not repeat the word Giọng, and adds it to a plain name", () => {
  assert.equal(
    voiceSummaryLabel("vo-3", [{ id: "vo-3", name: "Minh Anh" }], undefined),
    "Giọng Minh Anh",
  );
});

test("the summary of an unknown voice says where it came from, not its id", () => {
  assert.equal(voiceSummaryLabel("vo-1", [], "vo-1"), "Giọng gợi ý của diện mạo");
  assert.equal(voiceSummaryLabel("vo-9", voices, "vo-1"), "Giọng bạn đã chọn trước đó");
  assert.equal(voiceSummaryLabel("vo-9", [], undefined), "Giọng bạn đã chọn trước đó");
});

test("the summary of no voice is the default voice", () => {
  assert.equal(voiceSummaryLabel("", voices, "vo-1"), defaultVoiceLabel);
});
