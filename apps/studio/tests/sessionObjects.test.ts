import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MUSIC_DEFAULT_PLAYBACK,
  assetsReplacedBy,
  clampMusicVolume,
  duckedDb,
  findDuplicateArtifact,
  isLayoutEditable,
  isOnAirStatus,
  isMusicFile,
  libraryAudio,
  musicName,
  musicPercent,
  placementPlayback,
  speechAmplitude,
  speechLevelText,
  uiToVolume,
  volumeToUi,
} from "../src/features/studio-actions/sessionObjects.ts";
import {
  buildLayoutOnlyMetadata,
  buildSavedMetadata,
  isStudioLayoutMergeStatus,
} from "../src/features/studio-actions/projectMetadata.ts";
import type { Artifact, SessionAssetAttachment } from "../src/types.ts";

const attachment = (id: string, role: string, artifactID: string) =>
  ({ id, role, artifact_id: artifactID }) as SessionAssetAttachment;
const audio = (id: string, extra: Partial<Artifact> = {}) =>
  ({ id, type: "audio", url: `https://x/${id}.mp3`, status: "ready", ...extra }) as Artifact;

// Pictures ------------------------------------------------------------------------------------

test("placing keeps the rest of the playback config", () => {
  const playback = placementPlayback({ loop: false, autoplay: true, volume: 1 }, "sticker", {
    x_pct: 50,
    y_pct: 50,
    w_pct: 30,
  });
  assert.deepEqual([playback.loop, playback.autoplay, playback.volume], [false, true, 1]);
});

test("placing writes the kind and a full object", () => {
  const playback = placementPlayback(undefined, "sticker", { x_pct: 50, y_pct: 50, w_pct: 30 });
  assert.deepEqual(playback.layout, {
    kind: "sticker",
    x_pct: 50,
    y_pct: 50,
    w_pct: 30,
    rotation_deg: 0,
    z: 40,
  });
});

test("placing clamps to the contract limits", () => {
  const playback = placementPlayback(undefined, "image", { x_pct: 999, y_pct: 50, w_pct: 999 });
  assert.deepEqual([playback.layout?.x_pct, playback.layout?.w_pct], [120, 200]);
});

test("placing does not change the config it was given", () => {
  const before = { volume: 1 };
  placementPlayback(before, "sticker", { x_pct: 1, y_pct: 1, w_pct: 5 });
  assert.deepEqual(before, { volume: 1 });
});

test("a duplicate is found whatever role the first attachment has", () => {
  const found = findDuplicateArtifact([attachment("a", "background", "m1")], { id: "m1" });
  assert.equal(found?.id, "a");
});

test("a new picture is not a duplicate", () => {
  assert.equal(findDuplicateArtifact([attachment("a", "overlay", "m1")], { id: "m2" }), undefined);
});

// Music ---------------------------------------------------------------------------------------

test("the default music is quiet, ducked, looping and fades", () => {
  assert.deepEqual(MUSIC_DEFAULT_PLAYBACK, {
    volume: 0.36,
    loop: true,
    autoplay: true,
    ducking_enabled: true,
    ducking_level: 0.28,
    fade_ms: 320,
  });
});

test("the slider's 100% is volume 0.6", () => {
  assert.equal(uiToVolume(100), 0.6);
});

test("the slider's 60% is the default volume 0.36", () => {
  assert.equal(uiToVolume(60), 0.36);
});

test("the slider cannot go past 100%", () => {
  assert.equal(uiToVolume(250), 0.6);
});

test("the slider cannot go below 0", () => {
  assert.equal(uiToVolume(-5), 0);
});

test("volume 0.36 reads as 60% on the slider", () => {
  assert.equal(volumeToUi(0.36), 60);
});

test("an old louder volume shows as the slider's maximum", () => {
  assert.equal(volumeToUi(0.9), 100);
});

test("a track with no volume shows the slider's maximum", () => {
  assert.equal(musicPercent({}), 100);
});

test("the slider and the volume round-trip", () => {
  assert.equal(volumeToUi(uiToVolume(45)), 45);
});

test("with ducking the volume may reach 0.6", () => {
  assert.equal(clampMusicVolume(0.6, true), 0.6);
});

test("without ducking the volume is held at 0.24", () => {
  assert.equal(clampMusicVolume(0.6, false), 0.24);
});

test("a volume under the cap is kept when ducking goes off", () => {
  assert.equal(clampMusicVolume(0.2, false), 0.2);
});

test("the default music is about -20 dB under speech", () => {
  assert.equal(duckedDb(speechAmplitude(MUSIC_DEFAULT_PLAYBACK)), -20);
});

test("silence is minus infinity dB", () => {
  assert.equal(duckedDb(0), -Infinity);
});

test("without ducking the music under speech is its plain volume", () => {
  assert.equal(speechAmplitude({ volume: 0.2, ducking_enabled: false, ducking_level: 0.28 }), 0.2);
});

test("a missing ducking level falls back to 0.28", () => {
  assert.equal(speechAmplitude({ volume: 0.5 }), 0.14);
});

test("the speech line reads percent and dB", () => {
  assert.equal(speechLevelText(MUSIC_DEFAULT_PLAYBACK), "Khi người dẫn nói: ~10% (−20 dB)");
});

test("the speech line for a muted track says it is silent", () => {
  assert.equal(speechLevelText({ volume: 0 }), "Khi người dẫn nói: tắt tiếng");
});

const accepted = [
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
];
for (const type of accepted) {
  test(`${type} is accepted as music`, () => {
    assert.equal(isMusicFile({ type }), true);
  });
}

test("a video file is not music", () => {
  assert.equal(isMusicFile({ type: "video/mp4" }), false);
});

test("the music picker lists usable audio only", () => {
  const media = [
    audio("ok"),
    { ...audio("img"), type: "image" } as Artifact,
    audio("gone", { status: "archived" }),
    audio("nourl", { url: "" }),
  ];
  assert.deepEqual(
    libraryAudio(media).map((item) => item.id),
    ["ok"],
  );
});

test("a track with no file name gets a plain name", () => {
  assert.equal(musicName(audio("x")), "Bài nhạc đã chọn");
});

// Saved metadata ------------------------------------------------------------------------------

const avatar = { x_pct: 30, y_pct: 60, w_pct: 50, rotation_deg: 0, z: 30 };
const NOW = "2026-11-17T00:00:00.000Z";

test("a layout-only save leaves the voice and the saved-at stamp alone", () => {
  const metadata = buildSavedMetadata({ keep: 1 }, { studioLayout: { avatar } }, "voice-1", NOW);
  assert.deepEqual(metadata, { keep: 1, studio_layout: { avatar } });
});

test("a layout save keeps every other metadata key", () => {
  const metadata = buildSavedMetadata(
    { studio_script: "x", studio_tts_voice_profile_id: "v" },
    { studioLayout: { avatar } },
    "other",
    NOW,
  );
  assert.equal(metadata.studio_tts_voice_profile_id, "v");
});

test("an empty save still refreshes the voice and the stamp as before", () => {
  const metadata = buildSavedMetadata({ keep: 1 }, {}, "voice-1", NOW);
  assert.deepEqual(metadata, {
    keep: 1,
    studio_tts_voice_profile_id: "voice-1",
    studio_project_saved_at: NOW,
  });
});

test("a save with no voice stores null", () => {
  assert.equal(buildSavedMetadata({}, {}, "", NOW).studio_tts_voice_profile_id, null);
});

test("a canvas format save also turns on auto layout", () => {
  const metadata = buildSavedMetadata({}, { canvasFormat: "square" }, "", NOW);
  assert.deepEqual([metadata.studio_canvas_format, metadata.studio_auto_layout], ["square", true]);
});

test("a script save together with a layout does both", () => {
  const metadata = buildSavedMetadata({}, { script: "hi", studioLayout: { avatar } }, "", NOW);
  assert.deepEqual([metadata.studio_script, metadata.studio_layout], ["hi", { avatar }]);
});

// Frame layout while on air -------------------------------------------------------------------

test("the frame layout is editable from draft through paused", () => {
  assert.deepEqual(
    (["draft", "scheduled", "preparing", "ready", "live", "paused"] as const).map(isLayoutEditable),
    [true, true, true, true, true, true],
  );
});

test("the frame layout is read-only once the session is ending or over", () => {
  assert.deepEqual((["ending", "ended", "canceled", "failed"] as const).map(isLayoutEditable), [
    false,
    false,
    false,
    false,
  ]);
});

test("only live and paused count as on air", () => {
  assert.deepEqual((["live", "paused", "ready", "draft"] as const).map(isOnAirStatus), [
    true,
    true,
    false,
    false,
  ]);
});

// Layout-only save ------------------------------------------------------------------------------

test("a layout-only save past draft sends just studio_layout, never the rest of the metadata", () => {
  const base = { studio_script: "x", other: 1, studio_layout: { order_tag: { x_pct: 1 } } };
  const sent = buildLayoutOnlyMetadata(base, { avatar: { x_pct: 30, y_pct: 60, w_pct: 50 } });
  assert.deepEqual(Object.keys(sent), ["studio_layout"]);
  assert.deepEqual(Object.keys(sent.studio_layout).sort(), ["avatar", "order_tag"]);
});

test("clearing the last placement sends an empty studio_layout, not nothing", () => {
  const base = { studio_layout: { avatar: { x_pct: 1, y_pct: 1, w_pct: 50 } } };
  assert.deepEqual(buildLayoutOnlyMetadata(base, { avatar: null }), { studio_layout: {} });
});

test("only preparing, ready, live and paused use the single-key layout merge", () => {
  assert.deepEqual(
    (["draft", "scheduled", "preparing", "ready", "live", "paused"] as const).map(
      isStudioLayoutMergeStatus,
    ),
    [false, false, true, true, true, true],
  );
});

const slotAsset = (id: string, role: SessionAssetAttachment["role"], layout?: boolean) =>
  ({
    id,
    role,
    artifact_id: `art-${id}`,
    playback_config: layout
      ? { layout: { kind: "sticker", x_pct: 50, y_pct: 50, w_pct: 30, rotation_deg: 0, z: 40 } }
      : {},
  }) as unknown as SessionAssetAttachment;

test("a new background or music takes the place of every earlier one", () => {
  const assets = [
    slotAsset("b1", "background"),
    slotAsset("b2", "background"),
    slotAsset("m1", "audio_track"),
  ];
  assert.deepEqual(
    assetsReplacedBy(assets, "background", {}).map((item) => item.id),
    ["b1", "b2"],
  );
  assert.deepEqual(
    assetsReplacedBy(assets, "audio_track", {}).map((item) => item.id),
    ["m1"],
  );
});

test("a new cover layer replaces only earlier cover layers, never placed stickers", () => {
  const assets = [slotAsset("o1", "overlay"), slotAsset("s1", "overlay", true)];
  assert.deepEqual(
    assetsReplacedBy(assets, "overlay", {}).map((item) => item.id),
    ["o1"],
  );
});

test("placing another sticker replaces nothing", () => {
  const assets = [slotAsset("o1", "overlay"), slotAsset("s1", "overlay", true)];
  const layout = {
    layout: { kind: "sticker", x_pct: 10, y_pct: 10, w_pct: 20, rotation_deg: 0, z: 41 },
  };
  assert.deepEqual(assetsReplacedBy(assets, "overlay", layout as never), []);
});
