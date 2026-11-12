import assert from "node:assert/strict";
import { test } from "node:test";
import { realtimeEventToChat } from "../src/studio/eventPresentation.ts";
import type { RealtimeEvent } from "../src/types.ts";

const ev = (event_type: string, payload: Record<string, unknown>) =>
  ({ event_id: "e1", event_type, occurred_at: "2026-11-12T00:00:00Z", payload }) as RealtimeEvent;
const chat = (payload: Record<string, unknown>) =>
  realtimeEventToChat(ev("livestream.chat.message.received", { text: "hi", ...payload }));

test("author reads user_name from connector payload", () => {
  assert.equal(chat({ user_name: "Lan Anh", user_id: "123456789" })?.author, "Lan Anh");
});

test("author reads other payload shapes", () => {
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ message: { text: "hi", user_name: "A" } }, "A"],
    [{ author_name: "B" }, "B"],
    [{ user: { name: "C" } }, "C"],
    [{ user: { user_name: "D" } }, "D"],
    [{ from: { name: "E" } }, "E"],
    [{ author: "F" }, "F"],
  ];
  for (const [payload, name] of cases) assert.equal(chat(payload)?.author, name);
});

test("author preserves numeric names in explicit name fields", () => {
  const cases: Record<string, unknown>[] = [
    { user_name: "123456" },
    { message: { user_name: "123456" } },
    { author_name: "123456" },
    { message: { author_name: "123456" } },
    { display_name: "123456" },
    { user: { name: "123456" } },
    { user: { user_name: "123456" } },
    { user: { nickname: "123456" } },
    { user: { display_name: "123456" } },
    { from: { name: "123456" } },
  ];
  for (const payload of cases) assert.equal(chat(payload)?.author, "123456");
  assert.equal(chat({ user_name: " 123456 " })?.author, "123456");
});

test("author falls back when empty or only an id", () => {
  assert.equal(chat({ user_name: "  " })?.author, "Khách xem");
  for (const payload of [
    { author: "123456789012" },
    { author_username: "123456789012" },
    { username: "123456789012" },
    { user: { username: "123456789012" } },
  ]) {
    assert.equal(chat(payload)?.author, "Khách xem");
  }
  assert.equal(chat({ username: "123456789012", display_name: "Lan" })?.author, "Lan");
  assert.equal(chat({ username: "12345" })?.author, "12345");
});

test("AI and moderation entries are unchanged", () => {
  const ai = realtimeEventToChat(ev("ai.response.received", { text: "x", user_name: "N" }));
  assert.equal(ai?.kind, "ai");
  assert.equal(ai?.author, "Người dẫn AI");
  const mod = realtimeEventToChat(ev("platform.comment.moderated", { text: "x", user_name: "N" }));
  assert.equal(mod?.kind, "moderation");
  assert.equal(mod?.author, "N");
});
