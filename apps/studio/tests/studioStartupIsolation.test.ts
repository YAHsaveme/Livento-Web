import assert from "node:assert/strict";
import test from "node:test";
import { errorKind, faultLogLine } from "../src/studio/faultLog.ts";
import {
  STUDIO_START_ERROR,
  analyticsAnswerAction,
  createRequestGate,
  createStartupAttempt,
  focusStartupDestination,
  loadAnalyticsStartup,
  loadOptional,
  partitionAnalyticsForStream,
  optionalLabels,
  realtimeLossNotice,
  settle,
  withTimeout,
} from "../src/studio/startupData.ts";

const ok = {
  listModerationQueue: async () => ({ items: [] }),
  getBudgetSummary: async () => ({ policy: {} }),
  listPlatformIntegrations: async () => ({ items: [] }),
};
const fail500 = async () => {
  throw new Error("HTTP 500: internal detail that must not reach the screen");
};
const never = () => new Promise<never>(() => undefined);

test("retry completion focuses ready, setup and empty destinations", () => {
  for (const phase of ["ready", "setup", "empty"]) {
    let focused = false;
    const destination = {
      tabIndex: 0,
      focus: () => {
        focused = true;
      },
    };
    const queries: string[] = [];
    const root = {
      querySelector: (selector: string) => {
        queries.push(selector);
        return selector === (phase === "ready" ? "#studio-main, main" : ".studio-gate > section")
          ? destination
          : null;
      },
    };
    focusStartupDestination(root as unknown as Pick<Document, "querySelector">);
    assert.equal(focused, true, phase);
    assert.equal(destination.tabIndex, -1, phase);
    assert.equal(queries.length, phase === "ready" ? 1 : 2);
  }
});

test("essential deadline -> retry -> success ignores stale writes and redirects", async () => {
  const writes: string[] = [];
  let release!: () => void;
  const first = createStartupAttempt(() => writes.push("unavailable"), 15);
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  }).then(() => {
    if (first.current()) writes.push("stale redirect");
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(first.current(), false);
  const retry = createStartupAttempt(() => writes.push("wrong timeout"), 15);
  if (retry.current()) writes.push("ready");
  retry.finish();
  release();
  await pending;
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(writes, ["unavailable", "ready"]);
});

test("superseded or unmounted essential attempts cannot publish or time out", async () => {
  let timeouts = 0;
  const first = createStartupAttempt(() => timeouts++, 10);
  first.cancel();
  const retry = createStartupAttempt(() => timeouts++, 10);
  assert.equal(first.current(), false);
  assert.equal(retry.current(), true);
  retry.cancel();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(timeouts, 0);
});

test("each optional read succeeds on its own", async () => {
  assert.equal((await loadOptional(ok as never, "t1", "moderation")).ok, true);
  assert.equal((await loadOptional(ok as never, "t1", "budget")).ok, true);
  assert.equal((await loadOptional(ok as never, "t1", "integrations")).ok, true);
});

for (const [key, method] of [
  ["moderation", "listModerationQueue"],
  ["budget", "getBudgetSummary"],
  ["integrations", "listPlatformIntegrations"],
] as const) {
  test(`optional ${key} returning 500 resolves as failed, others unaffected`, async () => {
    const api = { ...ok, [method]: fail500 } as never;
    assert.deepEqual(await loadOptional(api, "t1", key), { ok: false });
    assert.ok(optionalLabels[key].length > 0);
  });

  test(`optional ${key} that never answers fails after the timeout`, async () => {
    const api = { ...ok, [method]: never } as never;
    const started = Date.now();
    assert.deepEqual(await loadOptional(api, "t1", key, 30), { ok: false });
    assert.ok(Date.now() - started < 2000);
  });
}

test("a hanging part does not hold back the others", async () => {
  const api = { ...ok, listModerationQueue: never } as never;
  const [moderation, budget] = await Promise.all([
    loadOptional(api, "t1", "moderation", 50),
    loadOptional(api, "t1", "budget", 50),
  ]);
  assert.equal(budget.ok, true);
  assert.equal(moderation.ok, false);
});

test("an answer that arrives after the timeout is ignored", async () => {
  let release: (v: string) => void = () => undefined;
  const late = new Promise<string>((resolve) => (release = resolve));
  const outcome = await settle(() => late, 20);
  release("stale");
  await late;
  assert.deepEqual(outcome, { ok: false });
  await assert.rejects(withTimeout(never(), 10), /timeout/);
});

test("analytics start-up: one report hanging marks missing without blocking the rest", async () => {
  const report = async () => ({ ok: true });
  const api = {
    listStreamEvents: report,
    getAnalyticsOverview: report,
    getAnalyticsTimeSeries: report,
    getAnalyticsUsage: report,
    getAnalyticsPlatforms: report,
    getAnalyticsViewers: never,
    getAnalyticsLatency: report,
    getAnalyticsCost: report,
    getAnalyticsWebTraffic: report,
  };
  const result = await loadAnalyticsStartup(api as never, "t1", "s1", 30);
  assert.equal(result.missing, true);
  assert.equal(result.viewers, null);
  assert.ok(result.overview && result.cost);
  const healthy = await loadAnalyticsStartup(
    { ...api, getAnalyticsViewers: report } as never,
    "t",
    "s",
    30,
  );
  assert.equal(healthy.missing, false);
});

test("overlapping attempts: only the latest one may write its result", () => {
  const gate = createRequestGate();
  const first = gate.begin("budget");
  const retry = gate.begin("budget");
  const other = gate.begin("moderation");
  assert.equal(first(), false, "older attempt arriving late must not overwrite");
  assert.equal(retry(), true);
  assert.equal(other(), true, "other keys are independent");
  gate.invalidate();
  assert.equal(retry(), false, "nothing writes after unmount");
  assert.equal(gate.begin("budget")(), true);
});

test("realtime notice: neutral unless the stream is live", () => {
  assert.match(
    realtimeLossNotice("reconnecting", "connected", true, true),
    /phiên phát vẫn đang chạy/i,
  );
  const neutral = realtimeLossNotice("error", "connected", true, false);
  assert.match(neutral, /Mất kết nối/);
  assert.doesNotMatch(neutral, /vẫn đang chạy/);
  assert.equal(realtimeLossNotice("connected", "connected", true, true), "");
  assert.equal(realtimeLossNotice("connecting", "connected", true, true), "");
  assert.equal(realtimeLossNotice("reconnecting", "mock", true, true), "");
  assert.equal(realtimeLossNotice("reconnecting", "connected", false, true), "");
});

test("console metadata is limited to area and error class", () => {
  const secret = new TypeError("SECRET token=abc at https://api.internal/x");
  const line = faultLogLine("Chi phí", secret);
  assert.equal(line, '[studio] lỗi hiển thị trong "Chi phí" (TypeError)');
  assert.equal(errorKind(new Error("x")), "Error");
  const odd = new Error("x");
  odd.name = "SECRET token=abc";
  assert.equal(errorKind(odd), "UnknownError");
  assert.equal(errorKind("a string with SECRET"), "UnknownError");
  assert.equal(STUDIO_START_ERROR.includes("500"), false);
});

test("analytics for a stream the person has left are dropped and re-read", async () => {
  // Stream-level reports for s1 answer late, after the person switched to s2.
  let release: (v: unknown) => void = () => undefined;
  const lateViewers = new Promise((resolve) => (release = resolve));
  const report = async () => ({ ok: true });
  const api = {
    listStreamEvents: report,
    getAnalyticsOverview: report,
    getAnalyticsTimeSeries: report,
    getAnalyticsUsage: report,
    getAnalyticsPlatforms: report,
    getAnalyticsViewers: () => lateViewers,
    getAnalyticsLatency: report,
    getAnalyticsCost: report,
    getAnalyticsWebTraffic: report,
  };
  const pending = loadAnalyticsStartup(api as never, "t1", "s1", 1000);
  release({ summary: { latest_viewers: 777 } });
  const result = await pending;
  const switched = partitionAnalyticsForStream(result, "s1", "s2");
  assert.equal(switched.refetch, true);
  assert.equal(switched.streamLevel, null, "s1 reports must not be written for s2");
  const unchanged = partitionAnalyticsForStream(result, "s1", "s1");
  assert.equal(unchanged.refetch, false);
  assert.deepEqual((unchanged.streamLevel?.viewers as { summary: unknown }).summary, {
    latest_viewers: 777,
  });
});

test("retry then stream switch: late results from the old stream or a superseded attempt never write", async () => {
  const gate = createRequestGate();
  // Start-up read failed for s1 (error card). The person presses "Thử lại" for s1 ...
  const startup = gate.begin("analytics");
  const retry = gate.begin("analytics");
  let selected = "s1";
  // ... and switches to s2 before the retry answers.
  selected = "s2";
  assert.equal(analyticsAnswerAction(startup(), "s1", selected), "drop", "superseded attempt");
  assert.equal(
    analyticsAnswerAction(retry(), "s1", selected),
    "refetch",
    "s1 retry must not write nor clear the error; re-read for s2",
  );
  // The re-read for s2 supersedes the retry, so the s1 answer arriving now is dropped as well.
  const reread = gate.begin("analytics");
  assert.equal(analyticsAnswerAction(retry(), "s1", selected), "drop");
  assert.equal(analyticsAnswerAction(reread(), "s2", selected), "apply");
  gate.invalidate();
  assert.equal(analyticsAnswerAction(reread(), "s2", selected), "drop", "nothing after unmount");
});
