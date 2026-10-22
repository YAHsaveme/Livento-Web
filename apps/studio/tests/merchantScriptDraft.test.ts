import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  persistProjectDraft,
  restoreProjectDraft,
} from "../src/features/studio-actions/projectDraft.ts";
import { scriptStateLabels } from "../src/features/studio-actions/merchantScriptDraft.ts";
import {
  readScriptDraft,
  writeScriptDraft,
  clearScriptDrafts,
} from "../src/features/studio-actions/scriptDraftStorage.ts";

test("every script state has a plain Vietnamese label", () => {
  for (const state of ["EMPTY", "DRAFT", "GATE_FAILED", "REVIEWABLE", "APPROVED"] as const) {
    assert.ok(scriptStateLabels[state].length > 0, state);
    assert.ok(!/[A-Z_]{4,}/.test(scriptStateLabels[state]), `${state} must not show the raw state`);
  }
});

test("draft recovery is scoped to tenant/session/preparation and the server text it edited", () => {
  const original = globalThis.window;
  const values = new Map<string, string>();
  globalThis.window = {
    sessionStorage: {
      getItem: (key: string) => values.get(key) || null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      key: (index: number) => [...values.keys()][index] || null,
      get length() {
        return values.size;
      },
    },
  } as unknown as Window & typeof globalThis;
  try {
    writeScriptDraft("tenant:session:set", "P", "server text", ["my edit"]);
    assert.deepEqual(readScriptDraft("tenant:session:set", "P", "server text"), ["my edit"]);
    assert.equal(readScriptDraft("tenant:other:set", "P", "server text"), null);
    assert.equal(readScriptDraft("tenant:session:new-set", "P", "server text"), null);
    assert.equal(readScriptDraft("tenant:session:set", "P", "new server version"), null);
    values.set("unrelated", "keep");
    clearScriptDrafts();
    assert.equal(values.size, 1);
    assert.equal(values.get("unrelated"), "keep");
  } finally {
    globalThis.window = original;
  }
});

test("project title and script prompt survive remount and refresh without leaking to another workspace/session", () => {
  const original = globalThis.window;
  const values = new Map<string, string>();
  globalThis.window = {
    sessionStorage: {
      getItem: (key: string) => values.get(key) || null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  } as unknown as Window & typeof globalThis;
  try {
    const saved = { title: "Phiên đã lưu", script: "Gợi ý đã lưu", canvasFormat: "portrait" };
    const draft = { title: "Tên đang soạn", script: "Gợi ý chưa lưu", canvasFormat: "landscape" };
    persistProjectDraft("tenant-A", "session-A", saved, draft);
    assert.deepEqual(restoreProjectDraft("tenant-A", "session-A", saved), draft);
    assert.deepEqual(restoreProjectDraft("tenant-B", "session-A", saved), saved);
    assert.deepEqual(restoreProjectDraft("tenant-A", "session-B", saved), saved);
    const changedByServer = { ...saved, title: "Tên mới từ máy chủ" };
    assert.deepEqual(
      restoreProjectDraft("tenant-A", "session-A", changedByServer),
      changedByServer,
    );
    persistProjectDraft("tenant-A", "session-A", draft, draft);
    assert.equal(values.size, 0, "successful save removes the recovered draft");
  } finally {
    globalThis.window = original;
  }
});

test("content editor guards external navigation and refresh, preserving drafts through metadata polls", () => {
  const editor = readFileSync(
    new URL("../src/components/studio/StudioProjectEditor.tsx", import.meta.url),
    "utf8",
  );
  assert.match(editor, /restoreProjectDraft\(stream.tenant_id, stream.id, saved\)/);
  assert.match(editor, /persistProjectDraft\(stream.tenant_id, stream.id, saved, next\)/);
  assert.match(editor, /if \(dirty\) return;/);
  assert.match(editor, /addEventListener\("beforeunload", beforeUnload\)/);
  assert.match(editor, /addEventListener\("click", beforeNavigation, true\)/);
  assert.match(editor, /window.confirm\(PROJECT_DRAFT_LEAVE_NOTICE\)/);
});

test("Facebook P0 on-air room replaces business pause with the existing capability-driven AI controls", () => {
  const room = readFileSync(
    new URL("../src/components/studio/StudioOnAirRoom.tsx", import.meta.url),
    "utf8",
  );
  const studio = readFileSync(
    new URL("../src/components/studio/GuidedLiveStudio.tsx", import.meta.url),
    "utf8",
  );
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const controls = readFileSync(
    new URL("../src/components/RescueControls.tsx", import.meta.url),
    "utf8",
  );
  assert.match(room, /directInputDisabled && executionControls/);
  assert.match(room, /!directInputDisabled &&\s*\(?\s*<button/);
  assert.match(studio, /executionControls=\{props.executionControls\}/);
  assert.match(app, /executionControls=\{[\s\S]*?p0Execution[\s\S]*?<RescueControls/);
  assert.match(controls, /canRunCommand\(shown\?\.capabilities, command\)/);
  assert.match(controls, /tín hiệu Facebook Live vẫn tiếp tục phát và credit/);
  assert.match(controls, /vẫn được tính khi phiên hoạt động/);
});
