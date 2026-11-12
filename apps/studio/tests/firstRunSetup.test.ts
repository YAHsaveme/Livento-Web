import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultFirstRunHost,
  runFirstRunSetup,
  type FirstRunClient,
} from "../src/features/studio-actions/firstRun.ts";
import type { AIHost, AIHostConfig, StreamSession } from "../src/types.ts";
import { readFileSync } from "node:fs";

test("new-account and workspace forms consistently name the working space", () => {
  const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  for (const path of [
    "../src/components/WorkspaceOnboarding.tsx",
    "../src/components/FirstRunSetup.tsx",
    "../src/components/workspace/WorkspaceSummary.tsx",
    "../src/site/auth/RegisterPage.tsx",
    "../src/site/billing/CheckoutPage.tsx",
    "../src/site/home/WorkflowSection.tsx",
  ]) {
    const text = source(path);
    assert.doesNotMatch(text, /doanh nghiệp|Doanh nghiệp/);
    assert.match(text, /không gian làm việc/);
  }
  assert.match(
    source("../src/components/FirstRunSetup.tsx"),
    /Đang chuẩn bị không gian làm việc của bạn…/,
  );
  const register = source("../src/site/auth/RegisterPage.tsx");
  assert.match(register, /htmlFor="register-workspace"/);
  assert.match(register, /id="register-workspace"/);
  assert.match(register, /livento.pending_workspace_name/);
  assert.match(register, /Tên không gian làm việc/);
});

function server(
  initial: { host?: AIHost; config?: AIHostConfig; streams?: number } = {},
  createdConfigStatus: AIHostConfig["status"] = "draft",
) {
  const calls: string[] = [];
  const bodies: Partial<StreamSession>[] = [];
  const keys: (string | undefined)[] = [];
  const hosts = initial.host ? [initial.host] : [];
  const configs = initial.config ? [initial.config] : [];
  let streams = initial.streams ?? 0;
  const client: FirstRunClient = {
    async listAIHosts() {
      return hosts;
    },
    async listAIConfigs() {
      return configs;
    },
    async listStreams() {
      return Array.from({ length: streams }, () => ({}) as StreamSession);
    },
    async createAIHost(_t, name) {
      calls.push("host");
      const host = { id: "h1", name } as AIHost;
      hosts.push(host);
      return host;
    },
    async createAIConfig() {
      calls.push("config");
      const config = { id: "c1", ai_host_id: "h1", status: createdConfigStatus } as AIHostConfig;
      configs.push(config);
      return config;
    },
    async updateAIConfigStatus(_t, _h, configID, status) {
      calls.push(`status:${status}`);
      const config = configs.find((item) => item.id === configID);
      if (config) config.status = status;
    },
    async createStream(_t, body, key) {
      calls.push("stream");
      bodies.push(body);
      keys.push(key);
      streams += 1;
      return {} as StreamSession;
    },
  };
  return { client, calls, bodies, keys };
}

const now = () => new Date("2026-10-08T10:00:00Z");
const input = defaultFirstRunHost;

test("two concurrent clients with independent server snapshots share a tenant Web Lock", async (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "locks");
  t.after(() => {
    if (descriptor) Object.defineProperty(navigator, "locks", descriptor);
    else Reflect.deleteProperty(navigator, "locks");
  });
  for (const ready of [false, true]) {
    const s = server(
      ready
        ? {
            host: { id: "h1" } as AIHost,
            config: { id: "c1", status: "active" } as AIHostConfig,
          }
        : {},
    );
    const client = (): FirstRunClient => ({
      ...s.client,
      listAIHosts: async (tenant) => structuredClone(await s.client.listAIHosts(tenant)),
      listAIConfigs: async (tenant, host) =>
        structuredClone(await s.client.listAIConfigs(tenant, host)),
      listStreams: async (tenant) => structuredClone(await s.client.listStreams(tenant)),
    });
    let queue = Promise.resolve();
    let requests = 0;
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request(name: string, action: () => Promise<void>) {
          assert.equal(name, "livento-first-run:t1");
          requests++;
          const result = queue.then(action);
          queue = result.catch(() => {});
          return result;
        },
      },
    });
    await Promise.all([
      runFirstRunSetup(client(), "t1", input, now),
      runFirstRunSetup(client(), "t1", input, now),
    ]);
    assert.equal(requests, 2);
    assert.equal((await s.client.listAIHosts("t1")).length, 1);
    assert.equal((await s.client.listAIConfigs("t1", "h1")).length, 1);
    assert.equal((await s.client.listStreams("t1")).length, 1);
    assert.equal(s.calls.filter((call) => call === "stream").length, 1);
  }
});

test("placeholder idempotency key is stable across clients and scoped to the tenant", async () => {
  const keys: (string | undefined)[] = [];
  for (const tenant of ["t1", "t1", "t2"]) {
    const s = server();
    await runFirstRunSetup(s.client, tenant, input, now);
    keys.push(s.keys[0]);
  }
  assert.deepEqual(keys, ["first-run-session:t1", "first-run-session:t1", "first-run-session:t2"]);
});

test("a brand-new workspace gets a host, an approved then active config and a placeholder draft session", async () => {
  const s = server();
  await runFirstRunSetup(s.client, "t1", input, now);
  assert.deepEqual(s.calls, ["host", "config", "status:approved", "status:active", "stream"]);
  assert.equal((await s.client.listAIHosts("t1"))[0].name, "Trúc Ly");
  const body = s.bodies[0];
  assert.equal(body.platform, "tiktok");
  assert.equal(body.platform_account_id, "pending-connection");
  assert.equal(body.status, "draft");
  assert.equal(body.auto_start, false);
  assert.equal(body.scheduled_start_at, "2026-10-08T10:30:00.000Z");
  assert.deepEqual(body.cast, [
    { ai_host_id: "h1", ai_host_config_id: "c1", role: "primary", position: 0 },
  ]);
  assert.equal(s.keys[0], "first-run-session:t1");
});

test("a retry reads what the server really has and only creates what is missing", async () => {
  const host = { id: "h1" } as AIHost;
  const approved = { id: "c1", ai_host_id: "h1", status: "approved" } as AIHostConfig;
  const s = server({ host, config: approved });
  await runFirstRunSetup(s.client, "t1", input, now);
  assert.deepEqual(s.calls, ["status:active", "stream"]);
  await runFirstRunSetup(s.client, "t1", input, now);
  assert.deepEqual(s.calls, ["status:active", "stream"], "second run changes nothing");
});

test("running twice creates exactly one host, one config and one session", async () => {
  const s = server();
  await runFirstRunSetup(s.client, "t1", input, now);
  await runFirstRunSetup(s.client, "t1", input, now);
  assert.equal(s.calls.filter((c) => c === "host").length, 1);
  assert.equal(s.calls.filter((c) => c === "config").length, 1);
  assert.equal(s.calls.filter((c) => c === "stream").length, 1);
});

test("an archived config is never reused", async () => {
  const host = { id: "h1" } as AIHost;
  const archived = { id: "c0", ai_host_id: "h1", status: "archived" } as AIHostConfig;
  const s = server({ host, config: archived, streams: 1 });
  await runFirstRunSetup(s.client, "t1", input, now);
  assert.deepEqual(s.calls, ["config", "status:approved", "status:active"]);
});

test("a failure after host creation keeps the host and a retry completes only missing parts", async () => {
  const s = server();
  const createConfig = s.client.createAIConfig;
  s.client.createAIConfig = async () => {
    throw new Error("temporary");
  };
  await assert.rejects(runFirstRunSetup(s.client, "t1", input), /temporary/);
  assert.deepEqual(s.calls, ["host"]);
  s.client.createAIConfig = createConfig;
  await runFirstRunSetup(s.client, "t1", input);
  assert.deepEqual(s.calls, ["host", "config", "status:approved", "status:active", "stream"]);
});

test("an existing ready workspace is unchanged, including its name", async () => {
  const s = server({
    host: { id: "h1", name: "Tên riêng" } as AIHost,
    config: { id: "c1", status: "active" } as AIHostConfig,
    streams: 1,
  });
  await runFirstRunSetup(s.client, "t1", input);
  assert.deepEqual(s.calls, []);
  assert.equal((await s.client.listAIHosts("t1"))[0].name, "Tên riêng");
});

test("a lost session response is recovered without creating another session", async () => {
  const s = server();
  const createStream = s.client.createStream;
  s.client.createStream = async (...args) => {
    await createStream(...args);
    throw new Error("response lost");
  };
  await assert.rejects(runFirstRunSetup(s.client, "t1", input), /response lost/);
  s.client.createStream = createStream;
  await runFirstRunSetup(s.client, "t1", input);
  assert.deepEqual(s.calls, ["host", "config", "status:approved", "status:active", "stream"]);
});

test("an active config is reused even if a draft comes first", async () => {
  const s = server({
    host: { id: "h1" } as AIHost,
    config: { id: "c1", status: "draft" } as AIHostConfig,
    streams: 1,
  });
  (await s.client.listAIConfigs("t1", "h1")).push({
    id: "active",
    status: "active",
  } as AIHostConfig);
  await runFirstRunSetup(s.client, "t1", input);
  assert.deepEqual(s.calls, []);
});
