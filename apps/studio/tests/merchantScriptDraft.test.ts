import assert from "node:assert/strict";
import { test } from "node:test";
import {
  scriptStateLabels,
  starterDraft,
} from "../src/features/studio-actions/merchantScriptDraft.ts";

test("the starter draft uses only the product name and its approved claims", () => {
  assert.equal(
    starterDraft("Áo cotton", ["Có size S, M, L.", "Đổi size trong 7 ngày"]),
    "Áo cotton. Có size S, M, L. Đổi size trong 7 ngày.",
  );
});

test("a product with no approved claim gets only its name, never an invented claim", () => {
  assert.equal(starterDraft("  Giày bata ", []), "Giày bata");
  assert.equal(starterDraft("Giày bata", ["  ", ""]), "Giày bata");
});

test("every script state has a plain Vietnamese label", () => {
  for (const state of ["EMPTY", "DRAFT", "GATE_FAILED", "REVIEWABLE", "APPROVED"] as const) {
    assert.ok(scriptStateLabels[state].length > 0, state);
    assert.ok(!/[A-Z_]{4,}/.test(scriptStateLabels[state]), `${state} must not show the raw state`);
  }
});
