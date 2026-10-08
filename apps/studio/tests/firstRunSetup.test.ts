import assert from "node:assert/strict";
import { test } from "node:test";
import { runFirstRunSetup, type FirstRunClient } from "../src/features/studio-actions/firstRun.ts";
import type { AIHost, AIHostConfig, StreamSession } from "../src/types.ts";

function recorder(configStatus: AIHostConfig["status"] = "draft") {
  const calls: string[] = [];
  const bodies: Partial<StreamSession>[] = [];
  const client: FirstRunClient = {
    async createAIHost(_t, name) {
      calls.push("host");
      return { id: "h1", name } as AIHost;
    },
    async createAIConfig() {
      calls.push("config");
      return { id: "c1", ai_host_id: "h1", status: configStatus } as AIHostConfig;
    },
    async updateAIConfigStatus(_t, _h, _c, status) {
      calls.push(`status:${status}`);
    },
    async createStream(_t, body, key) {
      calls.push(`stream:${key}`);
      bodies.push(body);
      return {} as StreamSession;
    },
  };
  return { client, calls, bodies };
}

const now = () => new Date("2026-10-08T10:00:00Z");

test("a brand-new workspace gets host, approved then active config and a draft Facebook session", async () => {
  const { client, calls, bodies } = recorder();
  await runFirstRunSetup(
    client,
    "t1",
    { name: "Trúc Ly", description: "d" },
    { configs: [], hasStream: false },
    now,
  );
  assert.deepEqual(calls, [
    "host",
    "config",
    "status:approved",
    "status:active",
    "stream:studio-first-run-t1",
  ]);
  assert.equal(bodies[0].platform, "facebook");
  assert.equal(bodies[0].platform_account_id, "pending-connection");
  assert.equal(bodies[0].auto_start, false);
  assert.equal(bodies[0].scheduled_start_at, "2026-10-08T10:30:00.000Z");
});

test("a repeat after a partial failure reuses what exists and creates only what is missing", async () => {
  const { client, calls } = recorder();
  const host = { id: "h1" } as AIHost;
  const config = { id: "c1", ai_host_id: "h1", status: "approved" } as AIHostConfig;
  await runFirstRunSetup(
    client,
    "t1",
    { name: "x", description: "" },
    { host, configs: [config], hasStream: false },
    now,
  );
  assert.deepEqual(calls, ["status:active", "stream:studio-first-run-t1"]);
  const second = recorder();
  const active = { ...config, status: "active" } as AIHostConfig;
  await runFirstRunSetup(
    second.client,
    "t1",
    { name: "x", description: "" },
    { host, configs: [active], hasStream: true },
    now,
  );
  assert.deepEqual(second.calls, []);
});

test("an archived config is never reused", async () => {
  const { client, calls } = recorder();
  const host = { id: "h1" } as AIHost;
  const archived = { id: "c0", ai_host_id: "h1", status: "archived" } as AIHostConfig;
  await runFirstRunSetup(
    client,
    "t1",
    { name: "x", description: "" },
    { host, configs: [archived], hasStream: true },
    now,
  );
  assert.deepEqual(calls, ["config", "status:approved", "status:active"]);
});
