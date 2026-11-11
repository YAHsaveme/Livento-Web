import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createTrailingRunner, nextPollDelay, startSparsePoll } from "../src/studio/pollPolicy.ts";
import { readOtherWorkspaces } from "../src/studio/workspaceMemory.ts";
import type { StreamSession, Workspace } from "../src/types.ts";

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("backoff doubles after failures up to 5 minutes, honours Retry-After, resets on success", () => {
  let delay = 45_000;
  const seen: number[] = [];
  for (let i = 0; i < 5; i++) seen.push((delay = nextPollDelay(delay, 45_000, { ok: false })));
  assert.deepEqual(seen, [90_000, 180_000, 300_000, 300_000, 300_000]);
  assert.equal(nextPollDelay(45_000, 45_000, { ok: false, error: { retryAfterS: 120 } }), 120_000);
  assert.equal(nextPollDelay(45_000, 45_000, { ok: false, error: { retryAfterS: 9999 } }), 300_000);
  assert.equal(nextPollDelay(300_000, 45_000, { ok: true }), 45_000);
});

test("poll: a 429 slows it down, success speeds it up again, a slow request never overlaps", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let calls = 0;
    let running = 0;
    let maxRunning = 0;
    let mode: "429" | "ok" | "slow" = "429";
    let release: () => void = () => {};
    const stop = startSparsePoll({
      baseMs: 45_000,
      read: async () => {
        calls++;
        running++;
        maxRunning = Math.max(maxRunning, running);
        try {
          if (mode === "slow") await new Promise<void>((resolve) => (release = resolve));
          if (mode === "429") throw Object.assign(new Error("429"), { retryAfterS: 0 });
        } finally {
          running--;
        }
      },
    });
    mock.timers.tick(45_000);
    await tick();
    assert.equal(calls, 1);
    mock.timers.tick(45_000); // still backing off: next one is 90s after the failure
    await tick();
    assert.equal(calls, 1);
    mock.timers.tick(45_000);
    await tick();
    assert.equal(calls, 2);
    mode = "ok";
    mock.timers.tick(180_000);
    await tick();
    assert.equal(calls, 3);
    mock.timers.tick(45_000); // success: back to the base interval
    await tick();
    assert.equal(calls, 4);
    mode = "slow";
    mock.timers.tick(45_000);
    await tick();
    assert.equal(calls, 5);
    mock.timers.tick(45_000); // the 5th is still running: no second request
    await tick();
    assert.equal(calls, 5);
    assert.equal(maxRunning, 1);
    release();
    stop();
  } finally {
    mock.timers.reset();
  }
});

test("poll: nothing while hidden, one refresh when shown again (not more often than the minimum gap)", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let hidden = true;
    let show: () => void = () => {};
    let clock = 0;
    let calls = 0;
    const stop = startSparsePoll({
      baseMs: 45_000,
      now: () => clock,
      hidden: () => hidden,
      onShow: (callback) => {
        show = callback;
        return () => {};
      },
      read: async () => {
        calls++;
      },
    });
    for (let i = 0; i < 4; i++) {
      clock += 45_000;
      mock.timers.tick(45_000);
      await tick();
    }
    assert.equal(calls, 0);
    hidden = false;
    show();
    await tick();
    assert.equal(calls, 1);
    show(); // inside the minimum gap
    await tick();
    assert.equal(calls, 1);
    stop();
    show();
    await tick();
    assert.equal(calls, 1);
  } finally {
    mock.timers.reset();
  }
});

test("20 replayed control events cause one read per second per session", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const runner = createTrailingRunner(1_000);
    const reads: string[] = [];
    for (let i = 0; i < 20; i++) runner.schedule("t|a", () => reads.push("a"));
    for (let i = 0; i < 5; i++) runner.schedule("t|b", () => reads.push("b"));
    assert.deepEqual(reads, []);
    mock.timers.tick(1_000);
    assert.deepEqual(reads, ["a", "b"]);
    runner.schedule("t|a", () => reads.push("a2"));
    runner.cancel();
    mock.timers.tick(5_000);
    assert.deepEqual(reads, ["a", "b"]);
  } finally {
    mock.timers.reset();
  }
});

test("other workspaces are read one at a time and the reading stops at a 429", async () => {
  const ws = (id: string) => ({ id, name: id, slug: id }) as Workspace;
  const others = ["a", "b", "c", "d", "e", "f"].map(ws);
  let running = 0;
  let maxRunning = 0;
  const asked: string[] = [];
  const result = await readOtherWorkspaces(others, async (id) => {
    asked.push(id);
    running++;
    maxRunning = Math.max(maxRunning, running);
    await tick();
    running--;
    if (id === "c") throw Object.assign(new Error("slow down"), { status: 429 });
    return [] as StreamSession[];
  });
  assert.equal(maxRunning, 1);
  assert.deepEqual(asked, ["a", "b", "c"]);
  assert.equal(result.found.length, 2);
  assert.equal((result.failure as { status: number }).status, 429);
  const none = await readOtherWorkspaces(
    others,
    async () => [],
    () => false,
  );
  assert.deepEqual(none.found, []);
});
