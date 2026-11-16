import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyPoll,
  holdRemaining,
  initialOverlayState,
  OVERLAY_HOLD_MS,
  parseOverlayPayload,
  pollDelay,
  visibleCode,
} from "../src/orderCodeTagState.ts";

const ok = (code: string | null) => ({ ok: true as const, code });
const fail = { ok: false as const };

test("parses a well-formed answer and treats anything else as a failed poll", () => {
  assert.deepEqual(parseOverlayPayload({ v: 1, code: "A01", seq: 12 }), ok("A01"));
  assert.deepEqual(parseOverlayPayload({ v: 1, code: null, seq: 13 }), ok(null));
  assert.deepEqual(parseOverlayPayload({ v: 1 }), ok(null));
  for (const bad of [null, "A01", { v: 2, code: "A01" }, { v: 1, code: "a 1" }, { v: 1, code: 7 }])
    assert.deepEqual(parseOverlayPayload(bad), fail);
});

test("shows the latest code while polling works and hides on code null", () => {
  let state = applyPoll(initialOverlayState, ok("A01"), 1_000);
  assert.equal(visibleCode(state, 1_000), "A01");
  state = applyPoll(state, ok("B02"), 3_000);
  assert.equal(visibleCode(state, 3_000), "B02");
  state = applyPoll(state, ok(null), 5_000);
  assert.equal(visibleCode(state, 5_000), null);
});

test("holds the last code for 10s after failures, then hides, and shows again on recovery", () => {
  let state = applyPoll(initialOverlayState, ok("A01"), 0);
  state = applyPoll(state, fail, 2_000);
  assert.equal(visibleCode(state, 2_000), "A01");
  assert.equal(visibleCode(state, OVERLAY_HOLD_MS), "A01");
  assert.equal(visibleCode(state, OVERLAY_HOLD_MS + 1), null);
  state = applyPoll(state, ok("A01"), 20_000);
  assert.equal(visibleCode(state, 20_000), "A01");
});

test("never shows a code before the first successful poll", () => {
  const state = applyPoll(initialOverlayState, fail, 500);
  assert.equal(visibleCode(state, 500), null);
});

test("backs off 2s, 3s, 5s and resets after a success", () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(pollDelay), [2_000, 3_000, 5_000, 5_000, 5_000]);
  let state = applyPoll(initialOverlayState, ok("A01"), 0);
  state = applyPoll(applyPoll(state, fail, 2_000), fail, 5_000);
  assert.equal(pollDelay(state.failures), 5_000);
  state = applyPoll(state, ok("A01"), 10_000);
  assert.equal(pollDelay(state.failures), 2_000);
});

test("holdRemaining tells when a held code must be hidden", () => {
  let state = applyPoll(initialOverlayState, ok("A01"), 0);
  assert.equal(holdRemaining(state, 1_000), 0);
  state = applyPoll(state, fail, 2_000);
  assert.equal(holdRemaining(state, 4_000), 6_000);
  assert.equal(holdRemaining(state, 11_000), 0);
});
