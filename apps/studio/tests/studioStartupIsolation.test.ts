import assert from "node:assert/strict";
import test from "node:test";
import {
  loadOptionalStartup,
  optionalLabels,
  realtimeLossNotice,
} from "../src/studio/startupData.ts";

const ok = {
  listModerationQueue: async () => ({ items: [] }),
  getBudgetSummary: async () => ({ policy: {} }),
  listPlatformIntegrations: async () => ({ items: [] }),
};
const fail500 = async () => {
  throw new Error("HTTP 500: internal detail that must not reach the screen");
};

test("all optional reads succeed", async () => {
  const result = await loadOptionalStartup(ok as never, "t1");
  assert.deepEqual(result.failed, []);
  assert.ok(result.queue && result.budget && result.integrations);
});

for (const [key, method] of [
  ["moderation", "listModerationQueue"],
  ["budget", "getBudgetSummary"],
  ["integrations", "listPlatformIntegrations"],
] as const) {
  test(`optional ${key} returning 500 does not reject and is reported alone`, async () => {
    const result = await loadOptionalStartup({ ...ok, [method]: fail500 } as never, "t1");
    assert.deepEqual(result.failed, [key]);
    assert.ok(optionalLabels[key].length > 0);
  });
}

test("all optional reads failing still resolves", async () => {
  const result = await loadOptionalStartup(
    {
      listModerationQueue: fail500,
      getBudgetSummary: fail500,
      listPlatformIntegrations: fail500,
    } as never,
    "t1",
  );
  assert.deepEqual(result.failed.sort(), ["budget", "integrations", "moderation"]);
});

test("retry reads only the requested key", async () => {
  const calls: string[] = [];
  const api = {
    listModerationQueue: async () => (calls.push("m"), { items: [] }),
    getBudgetSummary: async () => (calls.push("b"), {}),
    listPlatformIntegrations: async () => (calls.push("i"), { items: [] }),
  };
  const result = await loadOptionalStartup(api as never, "t1", ["budget"]);
  assert.deepEqual(calls, ["b"]);
  assert.deepEqual(result.failed, []);
  assert.equal(result.queue, undefined);
});

test("realtime notice only for a lost feed on a live workspace", () => {
  assert.match(realtimeLossNotice("reconnecting", "connected", true), /phiên phát vẫn đang chạy/i);
  assert.match(realtimeLossNotice("error", "connected", true), /Mất kết nối/);
  assert.equal(realtimeLossNotice("connected", "connected", true), "");
  assert.equal(realtimeLossNotice("connecting", "connected", true), "");
  assert.equal(realtimeLossNotice("reconnecting", "mock", true), "");
  assert.equal(realtimeLossNotice("reconnecting", "connected", false), "");
});
