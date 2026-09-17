import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../src/api";
import { isTrustedOAuthURL } from "../src/features/studio-actions/support";
import { createProjectsActions } from "../src/features/studio-actions/projects";
import { aiConfigs, aiHosts, streams } from "../src/mockData";
import type { LiveKitEgress, StreamSession } from "../src/types";

type Context = Parameters<typeof createProjectsActions>[0];
function context(overrides: Partial<Context> = {}): Context {
  const noop = () => {};
  return {
    async runAction(_key, _label, action, onSuccess) {
      try {
        const result = await action();
        onSuccess?.(result);
        return result;
      } catch {
        return undefined;
      }
    },
    activeTenantID: "tenant-test",
    selectedStream: { ...streams[0], status: "draft" },
    activeHost: aiHosts[0],
    activeConfig: aiConfigs[0],
    configs: aiConfigs,
    streams,
    guidedCreateAttemptRef: { current: null },
    runtimeSession: null,
    liveAvatarSession: null,
    selectedVoiceProfileID: "",
    upsertStream: noop,
    setStreamEvents: noop,
    setStreams: noop,
    setToast: noop,
    setSelectedStreamID: noop,
    setRuntimeSession: noop,
    setRuntimeCatalog: noop,
    setRuntimeMediaSources: noop,
    setLiveAvatarSession: noop,
    setLiveAvatarMediaToken: noop,
    setLiveKitEgress: noop,
    refreshProfessionalStudio: async () => {},
    ...overrides,
  };
}

test("Studio rejects going live without a selected destination before any API write", async (t) => {
  const update = t.mock.method(api, "updateStream", async () => {
    throw Error("must not call");
  });
  assert.equal(await createProjectsActions(context()).launchGuidedStream([]), false);
  assert.equal(update.mock.callCount(), 0);
});

test("Studio stops a failed egress and never transitions the session to live", async (t) => {
  const ctx = context();
  const transitions: string[] = [];
  t.mock.method(api, "updateStream", async () => ctx.selectedStream);
  t.mock.method(api, "transitionStream", async (_tenant, _id, action) => {
    transitions.push(action);
    return {
      ...ctx.selectedStream,
      status: action === "start" ? "preparing" : "ready",
    } as StreamSession;
  });
  t.mock.method(
    api,
    "startLiveKitEgress",
    async () =>
      ({
        egress_id: "egress-failed",
        status: "EGRESS_FAILED",
        error: "provider failed",
      }) as LiveKitEgress,
  );
  const stop = t.mock.method(api, "stopLiveKitEgress", async () => ({}) as LiveKitEgress);
  assert.equal(await createProjectsActions(ctx).launchGuidedStream(["destination-1"]), false);
  assert.deepEqual(transitions, ["start", "ready"]);
  assert.deepEqual(stop.mock.calls[0].arguments, [
    "tenant-test",
    ctx.selectedStream.id,
    "egress-failed",
  ]);
});

test("Studio preserves its idempotency key across a failed create and clears it after success", async (t) => {
  const ctx = context({ configs: [{ ...aiConfigs[0], status: "active" }] });
  const keys: (string | undefined)[] = [];
  t.mock.method(api, "createStream", async (_tenant, body, key) => {
    keys.push(key);
    if (keys.length === 1) throw Error("temporary failure");
    return { ...ctx.selectedStream, ...body, id: "created-session" } as StreamSession;
  });
  const actions = createProjectsActions(ctx);
  const hosts = [ctx.configs[0].ai_host_id];
  assert.equal(await actions.createGuidedSession(hosts), null);
  assert.ok(ctx.guidedCreateAttemptRef.current);
  assert.equal(await actions.createGuidedSession(hosts), "created-session");
  assert.equal(keys[0], keys[1]);
  assert.match(keys[0]!, /^studio-create-/);
  assert.equal(ctx.guidedCreateAttemptRef.current, null);
});

test("Studio refuses to replace an active cast without calling the API", async (t) => {
  const ctx = context({ selectedStream: { ...streams[0], status: "live", cast: [] } });
  const replace = t.mock.method(api, "replaceStreamCast", async () => ctx.selectedStream);
  assert.equal(await createProjectsActions(ctx).saveStudioCast(["different-host"]), false);
  assert.equal(replace.mock.callCount(), 0);
});

test("TikTok Shop accepts official seller authorization domains and rejects lookalikes", () => {
  for (const domain of ["services.tiktokshop.com", "services.us.tiktokshop.com"]) {
    assert.equal(
      isTrustedOAuthURL(`https://${domain}/open/authorize?service_id=fixture`, "tiktok_shop"),
      true,
    );
  }
  for (const url of [
    "https://services.tiktokshop.com.attacker.example/open/authorize",
    "https://fake-tiktokshop.com/open/authorize",
    "http://services.tiktokshop.com/open/authorize",
    "https://user:password@services.tiktokshop.com/open/authorize",
    "https://services.tiktokshop.com:444/open/authorize",
  ]) {
    assert.equal(isTrustedOAuthURL(url, "tiktok_shop"), false);
  }
  assert.equal(
    isTrustedOAuthURL("https://services.tiktokshop.com/open/authorize", "tiktok"),
    false,
  );
});
