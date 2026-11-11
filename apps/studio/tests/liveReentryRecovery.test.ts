import assert from "node:assert/strict";
import { test } from "node:test";
import {
  liveElsewhere,
  pickWorkspaceID,
  readLastWorkspace,
  rememberLastWorkspace,
} from "../src/studio/workspaceMemory.ts";
import { addRealtimeEvent } from "../src/features/studio-actions/realtimeStore.ts";
import { forgetLastRealtimeEvent } from "../src/realtime/liventoRealtime.ts";
import type { RealtimeEvent, StreamSession, Workspace } from "../src/types.ts";

const ws = (id: string, name = id) => ({ id, name, slug: id }) as Workspace;
const list = [ws("w1"), ws("w2"), ws("w3")];

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

test("workspace choice: link, then this tab, then last used, then first; unknown ids are ignored", () => {
  assert.equal(pickWorkspaceID(list, {}), "w1");
  assert.equal(pickWorkspaceID(list, { last: "w3" }), "w3");
  assert.equal(pickWorkspaceID(list, { last: "gone" }), "w1");
  assert.equal(pickWorkspaceID(list, { tab: "w2", last: "w3" }), "w2");
  assert.equal(pickWorkspaceID(list, { entry: "w3", tab: "w2", last: "w1" }), "w3");
  assert.equal(pickWorkspaceID(list, { entry: "not-mine", last: "w2" }), "w2");
  assert.equal(pickWorkspaceID([], { last: "w2" }), "");
});

test("last workspace is stored per user and survives blocked or empty storage", () => {
  const store = memoryStore();
  rememberLastWorkspace(store, "u1", "w2");
  rememberLastWorkspace(store, "u2", "w3");
  assert.equal(readLastWorkspace(store, "u1"), "w2");
  assert.equal(readLastWorkspace(store, "u2"), "w3");
  assert.equal(readLastWorkspace(store, ""), "");
  rememberLastWorkspace(store, "", "w1");
  assert.equal(store.data.size, 2);
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readLastWorkspace(blocked, "u1"), "");
  rememberLastWorkspace(blocked, "u1", "w1");
  assert.equal(readLastWorkspace(undefined, "u1"), "");
});

test("live elsewhere lists other workspaces with a live session, never the active one", () => {
  const stream = (id: string, status: string) => ({ id, status }) as StreamSession;
  const found = [
    { workspace: ws("w1", "Một"), streams: [stream("a", "live")] },
    { workspace: ws("w2", "Hai"), streams: [stream("b", "ended"), stream("c", "paused")] },
    { workspace: ws("w3", "Ba"), streams: [stream("d", "ready")] },
  ];
  assert.deepEqual(liveElsewhere(found, "w1"), [
    { workspaceID: "w2", name: "Hai", sessionID: "c" },
  ]);
  assert.equal(liveElsewhere(found, "w2").length, 1);
  assert.deepEqual(liveElsewhere([], "w1"), []);
});

test("reload: forgetting the resume point makes the stream replay, and replay keeps order without duplicates", () => {
  const storage = memoryStore() as ReturnType<typeof memoryStore> & {
    removeItem: (key: string) => void;
  };
  storage.removeItem = (key) => void storage.data.delete(key);
  (globalThis as unknown as { window: unknown }).window = { sessionStorage: storage };
  const key = "livento.realtime.last-event.t1.s1";
  storage.setItem(key, "evt-5");
  forgetLastRealtimeEvent("t1", "s1");
  assert.equal(storage.getItem(key), null, "no last_event_id is sent, so the gateway replays");

  const event = (n: number) => ({ event_id: `evt-${n}`, event_type: "chat" }) as RealtimeEvent;
  // Replay delivers evt-1..5 oldest first; one live event arrives afterwards; a repeat is ignored.
  let all: Record<string, RealtimeEvent[]> = {};
  for (const n of [1, 2, 3, 4, 5, 6, 3]) all = addRealtimeEvent(all, "t1|s1", event(n));
  assert.deepEqual(
    all["t1|s1"].map((item) => item.event_id),
    ["evt-6", "evt-5", "evt-4", "evt-3", "evt-2", "evt-1"],
  );
});
