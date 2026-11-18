import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyMessage,
  trackApply,
  type ApplyState,
} from "../src/features/studio-actions/applyStatus.ts";

const record = () => {
  const seen: ApplyState[] = [];
  return { seen, set: (state: ApplyState) => seen.push(state) };
};

test("a successful change goes saving then applied", async () => {
  const { seen, set } = record();
  assert.equal(await trackApply(set, async () => true), true);
  assert.deepEqual(seen, ["saving", "applied"]);
});

test("a refused change goes saving then failed and reports false", async () => {
  const { seen, set } = record();
  assert.equal(await trackApply(set, async () => false), false);
  assert.deepEqual(seen, ["saving", "failed"]);
});

test("a thrown error is a failure, never an unhandled rejection", async () => {
  const { seen, set } = record();
  assert.equal(
    await trackApply(set, async () => {
      throw new Error("boom");
    }),
    false,
  );
  assert.deepEqual(seen, ["saving", "failed"]);
});

test("the arguments reach the action", async () => {
  const { set } = record();
  let got = "";
  await trackApply(set, async (value: string) => ((got = value), true), "x");
  assert.equal(got, "x");
});

test("on air the applied message says the change is live", () => {
  assert.match(applyMessage("applied", true), /Đã áp dụng lên sóng/);
  assert.equal(applyMessage("applied", false), "Đã lưu.");
  assert.equal(applyMessage("idle", true), "");
});

test("a failure on air says the frame is back to what is on air", () => {
  assert.match(applyMessage("failed", true), /trở về đúng như đang phát/);
});
