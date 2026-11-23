import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  persistProjectDraft,
  restoreProjectDraft,
} from "../src/features/studio-actions/projectDraft.ts";
import {
  changedProjectFields,
  readLatestStream,
  serverChangedEditedField,
} from "../src/features/studio-actions/projectDraft.ts";
import {
  scriptGenerationScope,
  scriptStateLabels,
} from "../src/features/studio-actions/merchantScriptDraft.ts";
import {
  readScriptDraft,
  writeScriptDraft,
  clearScriptDrafts,
  readScriptDraftOrigins,
} from "../src/features/studio-actions/scriptDraftStorage.ts";

test("every script state has a plain Vietnamese label", () => {
  for (const state of ["EMPTY", "DRAFT", "GATE_FAILED", "REVIEWABLE", "APPROVED"] as const) {
    assert.ok(scriptStateLabels[state].length > 0, state);
    assert.ok(!/[A-Z_]{4,}/.test(scriptStateLabels[state]), `${state} must not show the raw state`);
  }
});

test("generation fills only when every product without text is in EMPTY state", () => {
  const preparation = (states: Record<string, string>) => ({
    product_ids: Object.keys(states),
    items: Object.fromEntries(Object.entries(states).map(([id, state]) => [id, { state }])),
  });
  assert.deepEqual(
    scriptGenerationScope(preparation({ a: "DRAFT", b: "EMPTY", c: "empty" }), ["b", "c"]),
    { fillCount: 2, confirmRewrite: false },
  );
  for (const state of ["FAILED", "CANCELLED", "GATE_FAILED", "DRAFT", "REVIEWABLE"]) {
    assert.deepEqual(
      scriptGenerationScope(preparation({ a: "DRAFT", b: "EMPTY", c: state }), ["b", "c"]),
      { fillCount: 0, confirmRewrite: true },
      state,
    );
  }
  assert.deepEqual(scriptGenerationScope(preparation({ a: "DRAFT" }), ["a"]), {
    fillCount: 0,
    confirmRewrite: true,
  });
  assert.deepEqual(scriptGenerationScope(preparation({ a: "EMPTY" }), []), {
    fillCount: 0,
    confirmRewrite: true,
  });
  assert.deepEqual(scriptGenerationScope(preparation({ a: "EMPTY" }), ["a"]), {
    fillCount: 0,
    confirmRewrite: false,
  });
});

test("session product chips and reorder buttons have 44px tap targets", () => {
  const styles = readFileSync(new URL("../src/styles/_products.scss", import.meta.url), "utf8");
  assert.match(
    styles,
    /\.session-products-actions button,\s*\.session-products-chip \{\s*min-height: 44px;\s*min-width: 44px;/,
  );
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
    assert.equal(readScriptDraftOrigins("tenant:session:set", "P", "server text"), null);
    writeScriptDraft(
      "tenant:session:set",
      "P",
      "server text",
      ["manual", "edited AI\n\nparagraph"],
      [null, 7],
    );
    assert.deepEqual(readScriptDraftOrigins("tenant:session:set", "P", "server text"), [null, 7]);
    assert.deepEqual(readScriptDraft("tenant:session:set", "P", "server text"), [
      "manual",
      "edited AI\n\nparagraph",
    ]);
    assert.equal(readScriptDraftOrigins("tenant:other:set", "P", "server text"), null);
    assert.equal(readScriptDraftOrigins("tenant:session:set", "P", "changed server text"), null);
    writeScriptDraft("tenant:session:set", "P", "server text", ["old edit"], ["recovered"]);
    assert.deepEqual(readScriptDraftOrigins("tenant:session:set", "P", "server text"), [
      "recovered",
    ]);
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
    persistProjectDraft("user-A", "tenant-A", "session-A", saved, draft);
    assert.deepEqual(
      restoreProjectDraft("user-B", "tenant-A", "session-A", saved),
      saved,
      "another account on the same tab must not receive the draft",
    );
    assert.deepEqual(restoreProjectDraft("", "tenant-A", "session-A", saved), saved);
    assert.deepEqual(restoreProjectDraft("user-A", "tenant-A", "session-A", saved), draft);
    assert.deepEqual(restoreProjectDraft("user-A", "tenant-B", "session-A", saved), saved);
    assert.deepEqual(restoreProjectDraft("user-A", "tenant-A", "session-B", saved), saved);
    const changedByServer = { ...saved, title: "Tên mới từ máy chủ" };
    assert.deepEqual(
      restoreProjectDraft("user-A", "tenant-A", "session-A", changedByServer),
      changedByServer,
    );
    persistProjectDraft("user-A", "tenant-A", "session-A", draft, draft);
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
  assert.match(editor, /restoreProjectDraft\(api.userID, stream.tenant_id, stream.id, saved\)/);
  assert.match(
    editor,
    /persistProjectDraft\(api.userID, stream.tenant_id, stream.id, saved, next\)/,
  );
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
  assert.match(controls, /tín hiệu Facebook Live vẫn tiếp tục phát và\s+phút\s+live/);
  assert.match(controls, /vẫn được tính khi phiên hoạt động/);
});

test("saving sends only edited fields and flags a server change to the same field", () => {
  const saved = { title: "T", script: "S", canvasFormat: "portrait" };
  const changed = changedProjectFields(saved, { ...saved, script: "S mới" });
  assert.deepEqual(changed, { script: "S mới" });
  // Someone else edited the title meanwhile: not our field, no conflict, and we do not send it.
  assert.equal(serverChangedEditedField(saved, changed, { ...saved, title: "T khác" }), false);
  // Someone else edited the script we are overwriting: conflict.
  assert.equal(serverChangedEditedField(saved, changed, { ...saved, script: "S khác" }), true);
});

test("pre-save read: success returns the session, failure or timeout returns null (never saves silently)", async () => {
  const live = { title: "T" } as never;
  assert.equal(await readLatestStream("t", "s", async () => live, 50), live);
  assert.equal(
    await readLatestStream("t", "s", async () => Promise.reject(new Error("net")), 50),
    null,
  );
  assert.equal(await readLatestStream("t", "s", () => new Promise(() => {}), 20), null);
});

test("a refreshed preparation gets back the written text of products still on the list", async () => {
  const { carriedDrafts } = await import("../src/features/studio-actions/merchantScriptDraft.ts");
  const item = (text: string) => ({
    state: "APPROVED" as const,
    current_version: { id: "v", display_text: text, spoken_text: text },
  });
  const scope = {
    tenant_id: "t",
    business_session_id: "s",
    fact_source: "f",
    product_facts_version: "a",
    promotion_version: "p",
  };
  const previous = {
    id: "old",
    product_ids: ["kept", "removed", "blank"],
    items: { kept: item(" Áo thun cotton "), removed: item("Quần"), blank: item("  ") },
    merchant_scope: scope,
  };
  const fresh = {
    id: "new",
    product_ids: ["kept", "blank", "added"],
    items: {},
    merchant_scope: { ...scope, product_facts_version: "b" },
  };
  assert.deepEqual(carriedDrafts(previous, fresh), [
    { product_id: "kept", display_text: "Áo thun cotton" },
  ]);
});
