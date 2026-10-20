import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";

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
    parsed.map((item) => item.display_name),
    ["Nhật Anh"],
  );
  assert.equal(parsed[0].suggested_voice_id, "Hải Đăng");
  assert.deepEqual(parseAvatarCatalog(null), []);
  assert.deepEqual(parseAvatarCatalog({ avatars: "nope" }), []);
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

test("catalog is read from the workspace avatar-catalog route", () => {
  const source = readFileSync(new URL("../src/api/avatars.ts", import.meta.url), "utf8");
  assert.match(source, /\/workspaces\/\$\{tenantID\}\/ai-runtime\/avatar-catalog/);
  assert.match(source, /parseAvatarCatalog\(result\)/);
});

test("picker panel is an accessible radio group that disables locked avatars", () => {
  const source = readFileSync(
    new URL("../src/components/AIHostPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /role="radiogroup"/);
  assert.match(source, /role="radio"/);
  assert.match(source, /aria-checked=\{selected\}/);
  assert.match(source, /aria-disabled=\{!item\.eligible\}/);
  assert.match(source, /Cần nâng cấp gói/);
  assert.match(source, /avatarPinForCreate\(pickedAvatar, currentAvatarID\)/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
});

test("creating a config pins the avatar only when one is chosen", () => {
  const source = readFileSync(
    new URL("../src/features/studio-actions/hosts.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /\.\.\.\(avatarCatalogID \? \{ avatar_catalog_id: avatarCatalogID \} : \{\}\)/,
  );
});

import {
  avatarPinForCreate,
  hostActiveConfig,
  newConfigBody,
  nextAvatarIndex,
  pendingConfig,
} from "../src/features/avatar-picker/logic.ts";

const item = (id: string, eligible = true) =>
  parseAvatarCatalog({ avatars: [{ ...row, id, eligible }] })[0];
const cfg = (id: string, version: number, status: string, host = "h1", avatar?: string) =>
  ({ id, ai_host_id: host, version, status, avatar_catalog_id: avatar }) as never;

test("the pin is sent only for a different, eligible pick", () => {
  const a = item("a");
  assert.equal(avatarPinForCreate(a, ""), "a");
  assert.equal(avatarPinForCreate(a, "a"), undefined);
  assert.equal(avatarPinForCreate(undefined, "a"), undefined);
  assert.equal(avatarPinForCreate(item("b", false), ""), undefined);
});

test("activation targets the newest draft or approved version above the live one", () => {
  const configs = [
    cfg("v1", 1, "archived"),
    cfg("v2", 2, "active", "h1", "a"),
    cfg("v3", 3, "draft"),
    cfg("v4", 4, "approved"),
    cfg("other", 9, "draft", "h2"),
  ];
  const live = hostActiveConfig(configs, "h1", configs[0]);
  assert.equal(live.id, "v2");
  assert.equal(pendingConfig(configs, "h1", live)?.id, "v4");
  assert.equal(pendingConfig(configs.slice(0, 2), "h1", live), undefined);
  assert.equal(hostActiveConfig([], "h1", configs[0]).id, "v1");
});

test("arrow keys move between eligible cards, skip locked ones and wrap", () => {
  const items = [item("a"), item("b", false), item("c")];
  assert.equal(nextAvatarIndex(items, 0, "ArrowRight"), 2);
  assert.equal(nextAvatarIndex(items, 2, "ArrowRight"), 0);
  assert.equal(nextAvatarIndex(items, 0, "ArrowLeft"), 2);
  assert.equal(nextAvatarIndex(items, 0, "End"), 2);
  assert.equal(nextAvatarIndex(items, 2, "Home"), 0);
  assert.equal(nextAvatarIndex(items, 0, "a"), null);
  assert.equal(nextAvatarIndex([item("x", false)], 0, "ArrowRight"), null);
});

test("a new version is cloned from the live host config, not from a stale stream config", () => {
  const stale = {
    ...cfg("v1", 1, "archived"),
    media_profile: { resolution: "720p", voice_id: "old" },
    prompt_config: { system_prompt: "old prompt" },
  } as never;
  const live = {
    ...cfg("v2", 2, "active", "h1", "a"),
    media_profile: { resolution: "1080p", voice_id: "new" },
    prompt_config: { system_prompt: "new prompt" },
  } as never;
  const audio = { backgroundMusic: true, volume: 40 };
  const body = newConfigBody(live, audio, "b") as never as {
    media_profile: { resolution: string; voice_id: string; audio_settings: unknown };
    prompt_config: { system_prompt: string };
    avatar_catalog_id?: string;
  };
  assert.equal(body.media_profile.resolution, "1080p");
  assert.equal(body.media_profile.voice_id, "new");
  assert.equal(body.prompt_config.system_prompt, "new prompt");
  assert.deepEqual(body.media_profile.audio_settings, { background_music: true, volume_level: 40 });
  assert.equal(body.avatar_catalog_id, "b");
  assert.equal("avatar_catalog_id" in (newConfigBody(stale, audio) as object), false);
});
