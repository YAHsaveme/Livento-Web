import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createAvatarsApi, parseAvatarCatalog } from "../src/api/avatars.ts";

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

test("catalog is read from the workspace avatar-catalog route", async () => {
  const seen: string[] = [];
  const api = createAvatarsApi({
    async request(path: string) {
      seen.push(path);
      return { avatars: [row] };
    },
  } as never);
  const items = await api.listAvatarCatalog("t-1");
  assert.deepEqual(seen, ["/workspaces/t-1/ai-runtime/avatar-catalog"]);
  assert.equal(items.length, 1);
});

test("picker panel is an accessible radio group that disables locked avatars", () => {
  const source = readFileSync(
    new URL("../src/components/AIHostPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /role="radiogroup"/);
  assert.match(source, /role="radio"/);
  assert.match(source, /aria-checked=\{selected\}/);
  assert.match(source, /disabled=\{!item\.eligible\}/);
  assert.match(source, /Cần nâng cấp gói/);
  // an unchanged pick must not send a catalog id (the API then keeps the active pin)
  assert.match(source, /pickedAvatar\.id !== currentAvatarID/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
});

test("creating a config pins the avatar only when one is chosen", () => {
  const source = readFileSync(
    new URL("../src/features/studio-actions/hosts.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /\.\.\.\(avatarCatalogID \? \{ avatar_catalog_id: avatarCatalogID \} : \{\}\)/);
});
