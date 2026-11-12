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

test("author falls back when empty or only an id", () => {
  assert.equal(chat({ user_name: "  " })?.author, "Khách xem");
  assert.equal(chat({ user_name: "1234567890123" })?.author, "Khách xem");
});

test("AI and moderation entries are unchanged", () => {
  const ai = realtimeEventToChat(ev("ai.response.received", { text: "x", user_name: "N" }));
  assert.equal(ai?.kind, "ai");
  assert.equal(ai?.author, "Người dẫn AI");
  const mod = realtimeEventToChat(ev("platform.comment.moderated", { text: "x", user_name: "N" }));
  assert.equal(mod?.kind, "moderation");
});
