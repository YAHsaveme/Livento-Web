import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseTTSVoices } from "../src/api/ttsVoices.ts";
import {
  choiceFromAvatar,
  effectiveChoices,
  voiceOptions,
  withAvatarChoices,
  withVoice,
} from "../src/features/avatar-picker/logic.ts";
import type { AvatarCatalogItem } from "../src/types.ts";

const avatar = (id: string, voice?: string): AvatarCatalogItem => ({
  id,
  slug: id,
  display_name: id,
  gender: "male",
  language: "vi",
  sample_line: "x",
  tier: "standard",
  eligible: true,
  ...(voice ? { suggested_voice_id: voice } : {}),
});

test("parser drops malformed rows, dedupes by id, caps at 200", () => {
  const parsed = parseTTSVoices({
    available: true,
    voices: [
      { id: "a", name: "A", language: "vi", gender: "male" },
      { id: "a", name: "dup" },
      { id: "", name: "x" },
      { id: "b" },
      null,
      { id: "c".repeat(121), name: "long" },
      { id: "d", name: "D", language: 5 },
    ],
  });
  assert.equal(parsed.available, true);
  assert.deepEqual(parsed.voices, [
    { id: "a", name: "A", language: "vi", gender: "male" },
    { id: "d", name: "D" },
  ]);
  const many = Array.from({ length: 300 }, (_, i) => ({ id: `v${i}`, name: `V${i}` }));
  assert.equal(parseTTSVoices({ available: true, voices: many }).voices.length, 200);
});

test("parser treats unavailable, empty and ill-formed bodies as unavailable", () => {
  for (const body of [
    { available: false, voices: [{ id: "a", name: "A" }] },
    { available: true, voices: [] },
    { available: true, voices: "x" },
    { voices: [] },
    null,
    "oops",
  ])
    assert.deepEqual(parseTTSVoices(body), { voices: [], available: false });
});

test("voice defaults to the avatar suggestion and resets when the avatar changes", () => {
  const a = avatar("a", "Hải Đăng");
  const b = avatar("b", "Trúc Ly");
  let picked = effectiveChoices(["h1"], {}, [a, b]);
  assert.equal(picked.h1.voice_id, "Hải Đăng");
  picked = { h1: withVoice(picked.h1, "Minh Khang") };
  assert.equal(effectiveChoices(["h1"], picked, [a, b]).h1.voice_id, "Minh Khang");
  picked = { h1: choiceFromAvatar(b) };
  assert.equal(picked.h1.voice_id, "Trúc Ly");
  assert.equal(choiceFromAvatar(avatar("c")).voice_id, "");
});

test("the overridden voice is what the cast sends", () => {
  const choice = withVoice(choiceFromAvatar(avatar("a", "Hải Đăng")), "Trúc Ly");
  const [member] = withAvatarChoices([{ ai_host_id: "h1" } as never], { h1: choice });
  assert.equal(member.voice_id, "Trúc Ly");
});

test("options always start with the clear-override option; a missing current voice follows it", () => {
  const voices = [{ id: "a", name: "A" }];
  const clear = { id: "", label: "Giọng mặc định của người dẫn" };
  assert.deepEqual(voiceOptions(voices, "a"), [clear, { id: "a", label: "A" }]);
  assert.deepEqual(voiceOptions(voices, ""), [clear, { id: "a", label: "A" }]);
  assert.deepEqual(voiceOptions(voices, "zz"), [
    clear,
    { id: "zz", label: "zz (đang dùng)" },
    { id: "a", label: "A" },
  ]);
});

test("choosing the empty option clears the voice and the cast omits voice_id; a new avatar restores the suggestion", () => {
  const a = avatar("a", "Hải Đăng");
  const cleared = withVoice(choiceFromAvatar(a), "");
  assert.equal(cleared.voice_id, "");
  const [member] = withAvatarChoices([{ ai_host_id: "h1" } as never], { h1: cleared });
  assert.equal("voice_id" in member, false);
  assert.equal(choiceFromAvatar(avatar("b", "Trúc Ly")).voice_id, "Trúc Ly");
});

test("parser trims strings and rejects control or format characters", () => {
  const parsed = parseTTSVoices({
    available: true,
    voices: [
      { id: " a ", name: "  A  " },
      { id: "b", name: "B\u0000" },
      { id: "c\u202e", name: "C" },
      { id: "d", name: "D\u200b" },
      { id: "e", name: "   " },
      { id: "f", name: "F", language: "v\ti" },
    ],
  });
  assert.deepEqual(parsed.voices, [
    { id: "a", name: "A" },
    { id: "f", name: "F" },
  ]);
});

test("a workspace switch resets the voice list before fetching", () => {
  const source = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(
    source,
    /setTTSVoices\(\{ voices: \[\], available: false \}\);\s*if \(studioPhase !== "ready" \|\| !activeTenantID\) return;\s*let current = true;\s*api\s*\.listTTSVoices/,
  );
});

test("KOL step renders a labelled select and a status fallback", () => {
  const source = readFileSync(
    new URL("../src/components/studio/StudioKolStep.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /<label htmlFor=\{`studio-voice-\$\{hostID\}`\}>Giọng nói<\/label>/);
  assert.match(source, /<select\s+id=\{`studio-voice-\$\{hostID\}`\}/);
  assert.match(source, /Giọng sẽ dùng:/);
  assert.match(source, /<small role="status">Danh sách giọng chưa tải được<\/small>/);
});
