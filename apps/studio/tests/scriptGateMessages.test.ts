import { test } from "node:test";
import assert from "node:assert/strict";
import { scriptGateMessage } from "../src/features/studio-actions/scriptGateMessages.ts";

test("script errors name the failed check in Vietnamese and keep unknown codes bounded", () => {
  assert.match(scriptGateMessage("CLAIM_PRICE"), /Giá.*chưa khớp/);
  assert.match(scriptGateMessage("REPETITION_CROSS"), /lặp.*giữa các phần/);
  assert.match(scriptGateMessage("SPEECH_DURATION_SEGMENT"), /Độ dài phần này/);
  assert.match(scriptGateMessage("NEW_RULE"), /NEW_RULE/);
  assert.doesNotMatch(scriptGateMessage("secret=bad body"), /secret/);
});
