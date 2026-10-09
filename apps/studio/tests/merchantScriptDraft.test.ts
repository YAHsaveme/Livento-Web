import assert from "node:assert/strict";
import { test } from "node:test";
import { scriptStateLabels } from "../src/features/studio-actions/merchantScriptDraft.ts";

test("every script state has a plain Vietnamese label", () => {
  for (const state of ["EMPTY", "DRAFT", "GATE_FAILED", "REVIEWABLE", "APPROVED"] as const) {
    assert.ok(scriptStateLabels[state].length > 0, state);
    assert.ok(!/[A-Z_]{4,}/.test(scriptStateLabels[state]), `${state} must not show the raw state`);
  }
});
