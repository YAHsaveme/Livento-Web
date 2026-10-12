import assert from "node:assert/strict";
import { test } from "node:test";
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
