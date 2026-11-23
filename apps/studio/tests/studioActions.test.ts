import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../src/api";
import { isTrustedOAuthURL } from "../src/features/studio-actions/support";
import { createProjectsActions } from "../src/features/studio-actions/projects";
import { createRuntimeActions } from "../src/features/studio-actions/runtime";
import { createHostsActions } from "../src/features/studio-actions/hosts";
import { createBroadcastActions } from "../src/features/studio-actions/broadcast";
import { createRunAction } from "../src/features/studio-actions/runAction";
import { createAnalyticsActions } from "../src/features/studio-actions/analytics";
import { createRequestGate } from "../src/studio/startupData";
import { ApiError } from "../src/api";
import { typedErrorMessage } from "../src/api/helpers";
import { intakeErrorMessage } from "../src/features/product-intake/adapter";
import { aiConfigs, aiHosts, streams } from "../src/mockData";
import type { LiveKitEgress, MerchantPreparation, StreamSession } from "../src/types";

type Context = Parameters<typeof createProjectsActions>[0];
for (const superseded of [false, true]) {
  test(`analytics retry after switching sessions refetches only if current (superseded=${superseded})`, async (t) => {
    let session = "s1";
    let release!: (value: any) => void;
    let refetches = 0;
    const gate = createRequestGate();
    const noop = () => {};
    const forbiddenWrite = () => assert.fail("old session must not publish analytics");
    const runAction = createRunAction({
      getContext: () => `tenant|${session}`,
      setBusyAction: noop,
      setToast: noop,
      addActivity: noop,
      setConnection: noop,
    });
    for (const method of [
      "getAnalyticsOverview",
      "getAnalyticsTimeSeries",
      "getAnalyticsUsage",
      "getAnalyticsPlatforms",
      "getAnalyticsViewers",
      "getAnalyticsLatency",
      "getAnalyticsWebTraffic",
    ] as const)
      t.mock.method(api, method, async () => ({}) as any);
    t.mock.method(api, "getAnalyticsCost", () => new Promise<any>((r) => (release = r)));
    const actions = createAnalyticsActions({
      runAction,
      activeTenantID: "tenant",
      selectedStreamID: "s1",
      analyticsMetric: "engagements",
      setBudgetSummary: noop,
      setAnalyticsOverview: forbiddenWrite,
      setAnalyticsSeries: forbiddenWrite,
      setAnalyticsUsage: forbiddenWrite,
      setAnalyticsPlatforms: forbiddenWrite,
      setAnalyticsViewers: forbiddenWrite,
      setAnalyticsLatency: forbiddenWrite,
      setAnalyticsCost: forbiddenWrite,
      setAnalyticsWebTraffic: forbiddenWrite,
      setAnalyticsMetric: noop,
      markAnalyticsLoaded: forbiddenWrite,
      beginAnalytics: () => gate.begin("analytics"),
      currentStreamID: () => session,
      refetchForCurrentStream: () => {
        assert.equal(session, "s2");
        refetches++;
      },
    });
    const pending = actions.reloadAnalytics();
    session = "s2";
    if (superseded) gate.begin("analytics");
    release({});
    await pending;
    assert.equal(refetches, superseded ? 0 : 1);
  });
}

test("switching sessions resumes B's running script while an old A request is pending", async (t) => {
  let scope = "tenant|A";
  let finishA!: (value: any) => void;
  let startA!: () => void;
  const startedA = new Promise<void>((resolve) => {
    startA = resolve;
  });
  let progressB = 0;
  let readsB = 0;
  let restored: any;
  const noop = () => {};
  const runAction = createRunAction({
    getContext: () => scope,
    getGeneration: () => "",
    setBusyAction: noop,
    setToast: noop,
    addActivity: noop,
    setConnection: noop,
  });
  const originalWindow = globalThis.window;
  globalThis.window = {
    setTimeout: (callback: () => void) => {
      callback();
      return 0;
    },
  } as any;
  t.after(() => {
    globalThis.window = originalWindow;
  });
  t.mock.method(
    api,
    "startMerchantScriptGeneration",
    async () =>
      await new Promise<any>((resolve) => {
        finishA = resolve;
        startA();
      }),
  );
  t.mock.method(api, "getMerchantScriptGeneration", async (_tenant, session) => {
    if (session === "A") return { status: "idle", products: [] } as any;
    assert.equal(session, "B");
    return { status: ++readsB === 1 ? "running" : "succeeded", products: [] } as any;
  });
  t.mock.method(
    api,
    "getMerchantPreparation",
    async (_tenant, session) => ({ id: session }) as any,
  );
  const actionsA = createRuntimeActions(
    runtimeContext({
      runAction,
      selectedStream: { ...streams[0], id: "A" },
      setMerchantPreparation: () => {
        throw Error("A must not write into B");
      },
    }),
  );
  const generatingA = actionsA.generateMerchantScript(true, noop);
  await startedA;
  scope = "tenant|B";
  const actionsB = createRuntimeActions(
    runtimeContext({
      runAction,
      selectedStream: { ...streams[0], id: "B" },
      setMerchantPreparation: (value) => {
        restored = value;
      },
    }),
  );
  await actionsB.resumeMerchantScriptGeneration(() => {
    progressB++;
  });
  finishA({ status: "succeeded", products: [] });
  await generatingA;
  assert.equal(progressB, 2);
  assert.equal(readsB, 2);
  assert.equal(restored.id, "B");
  assert.equal(runAction.capture().current(), true);
});
test("late action using an older begin token does not strand recovery busy ownership", async () => {
  const noop = () => {};
  const runAction = createRunAction({
    getContext: () => "tenant|session",
    getGeneration: () => "",
    setBusyAction: noop,
    setToast: noop,
    addActivity: noop,
    setConnection: noop,
  });
  const oldToken = runAction.begin("old-discovery");
  await runAction("new-action", "New", async () => true);
  assert.equal(runAction.capture().current(), true);
  await runAction("old-action", "Old", async () => true, undefined, { busy: oldToken });
  assert.equal(runAction.capture().current(), true);
});
for (const gap of ["generation-read", "preparation-read", "running-read"] as const) {
  test(`script recovery across ${gap} cannot overwrite a newer user action`, async (t) => {
    let finishRead!: (value: any) => void;
    let finishStart!: (value: any) => void;
    let busy: string | null = null;
    let restored: unknown;
    let progress = 0;
    let generationReads = 0;
    let preparationStarted!: () => void;
    let generationStarted!: () => void;
    const enteredGeneration = new Promise<void>((resolve) => {
      generationStarted = resolve;
    });
    const enteredPreparation = new Promise<void>((resolve) => {
      preparationStarted = resolve;
    });
    t.mock.method(api, "getMerchantScriptGeneration", async () =>
      ++generationReads > 1
        ? ({ status: "idle", products: [] } as any)
        : gap === "preparation-read"
          ? ({ status: "succeeded", products: [] } as any)
          : await new Promise<any>((resolve) => {
              finishRead = resolve;
            }),
    );
    t.mock.method(api, "getMerchantPreparation", async () => {
      preparationStarted();
      return gap === "preparation-read"
        ? await new Promise<any>((resolve) => {
            finishRead = resolve;
          })
        : ({ id: "old-set" } as any);
    });
    t.mock.method(
      api,
      "startMerchantScriptGeneration",
      async () =>
        await new Promise<any>((resolve) => {
          finishStart = resolve;
          generationStarted();
        }),
    );
    const noop = () => {};
    const runAction = createRunAction({
      getContext: () => "tenant|session",
      getGeneration: () => "",
      setBusyAction: (value) => {
        busy = value;
      },
      setToast: noop,
      addActivity: noop,
      setConnection: noop,
    });
    const actions = createRuntimeActions(
      runtimeContext({
        runAction,
        setMerchantPreparation: (value) => {
          restored = value;
        },
      }),
    );
    const recovery = actions.resumeMerchantScriptGeneration(() => {
      progress++;
    });
    if (gap === "preparation-read") await enteredPreparation;
    const generation = actions.generateMerchantScript(true, noop);
    await enteredGeneration;
    assert.equal(busy, "merchant-script-generate");
    finishRead(
      gap === "preparation-read"
        ? { id: "old-set" }
        : {
            status: gap === "running-read" ? "running" : "succeeded",
            products: [],
          },
    );
    await recovery;
    assert.equal(busy, "merchant-script-generate");
    assert.equal(restored, undefined);
    assert.equal(progress, 0);
    finishStart({ status: "succeeded", products: [] });
    // Let the user action finish without creating another delayed fixture read.
    t.mock.method(api, "getMerchantPreparation", async () => ({ id: "new-set" }) as any);
    await generation;
    assert.equal(busy, null);
  });
}
function runtimeContext(overrides: Partial<Parameters<typeof createRuntimeActions>[0]> = {}) {
  const base = context();
  return {
    ...base,
    selectedAvatarID: "",
    liveAvatarHealth: null,
    setMerchantPreparation: () => {},
    setMerchantPreparationBinding: () => {},
    ...overrides,
  };
}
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

test("resume restores a completed script without creating or generating it again", async (t) => {
  const preparation: any = {
    id: "saved-set",
    product_ids: ["P"],
    items: {
      P: {
        state: "APPROVED",
        current_version: { display_text: "Script đã tạo", spoken_text: "Script đã tạo" },
      },
    },
  };
  t.mock.method(
    api,
    "getMerchantScriptGeneration",
    async () => ({ status: "succeeded", products: [] }) as any,
  );
  t.mock.method(api, "getMerchantPreparation", async () => preparation);
  const create = t.mock.method(api, "createMerchantPreparation", async () => {
    throw new Error("must not recreate");
  });
  const generate = t.mock.method(api, "startMerchantScriptGeneration", async () => {
    throw new Error("must not regenerate");
  });
  let restored: unknown;
  const ctx = runtimeContext({
    setMerchantPreparation: (value) => {
      restored = value;
    },
    async runAction(_key, _label, action, onSuccess) {
      const fx = { current: () => true, toast: () => {} };
      const result = await action(fx);
      onSuccess?.(result, fx);
      return result;
    },
  });
  await createRuntimeActions(ctx).resumeMerchantScriptGeneration(() => {});
  assert.equal(restored, preparation);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(generate.mock.callCount(), 0);
});

test("a generate click follows the server's running job even before the screen has progress", async (t) => {
  const originalWindow = globalThis.window;
  globalThis.window = {
    setTimeout: (callback: () => void) => {
      callback();
      return 0;
    },
  } as any;
  t.after(() => {
    globalThis.window = originalWindow;
  });
  let reads = 0;
  t.mock.method(
    api,
    "getMerchantScriptGeneration",
    async () => ({ status: ++reads === 1 ? "running" : "succeeded", products: [] }) as any,
  );
  t.mock.method(api, "getMerchantPreparation", async () => ({ id: "existing-set" }) as any);
  const create = t.mock.method(api, "createMerchantPreparation", async () => {
    assert.fail("must reuse the existing preparation");
  });
  const generate = t.mock.method(api, "startMerchantScriptGeneration", async () => {
    assert.fail("must follow the running job");
  });
  const progress: string[] = [];
  const noop = () => {};
  const runtime = createRuntimeActions(
    runtimeContext({
      runAction: createRunAction({
        setBusyAction: noop,
        setToast: noop,
        addActivity: noop,
        setConnection: noop,
      }),
    }),
  );
  assert.equal(
    await runtime.generateMerchantScript(false, ({ status }) => {
      progress.push(status);
    }),
    true,
  );
  assert.deepEqual(progress, ["running", "succeeded"]);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(generate.mock.callCount(), 0);
});

test("quiet reload refreshes the current set and explicit review reload can replace it", async (t) => {
  const initial = { id: "current-set" } as any;
  const updated = { ...initial, facts_changed: true };
  const replacement = { id: "replacement-set" } as any;
  let current: MerchantPreparation | null = null;
  let fresh = updated;
  t.mock.method(api, "getMerchantPreparation", async () => fresh);
  const runtime = createRuntimeActions(
    runtimeContext({
      setMerchantPreparation: (preparation) => {
        current = typeof preparation === "function" ? preparation(current) : preparation;
      },
    }),
  );
  await runtime.reloadMerchantPreparation();
  assert.equal(current, null);
  current = initial;
  await runtime.reloadMerchantPreparation();
  assert.equal(current, updated);
  fresh = replacement;
  await runtime.reloadMerchantPreparation();
  assert.equal(current, updated);
  assert.equal(await runtime.reloadMerchantPreparation("review"), true);
  assert.equal(current, replacement);
});

test("product writes and intake explain the same PRODUCT_IN_USE lock", () => {
  const error = new ApiError("Product in use", "PRODUCT_IN_USE", 409);
  assert.equal(typedErrorMessage(error.code), intakeErrorMessage(error));
});

test("preparation shows the server's reason when the picked products are no longer sellable", async (t) => {
  const message = "Chỉ còn sản phẩm nháp trong danh sách.";
  t.mock.method(api, "createMerchantPreparation", async () => {
    throw new ApiError(message, "NO_SELLABLE_PRODUCTS", 400);
  });
  const noop = () => {};
  let toast = "";
  const runtime = createRuntimeActions(
    runtimeContext({
      runAction: createRunAction({
        setBusyAction: noop,
        setToast: (value) => {
          toast = value;
        },
        addActivity: noop,
        setConnection: noop,
      }),
    }),
  );
  await runtime.createMerchantPreparation();
  assert.ok(toast.endsWith(message));
});

test("Studio rejects going live without a selected destination before any API write", async (t) => {
  const update = t.mock.method(api, "updateStream", async () => {
    throw Error("must not call");
  });
  assert.equal(await createProjectsActions(context()).launchGuidedStream([]), false);
  assert.equal(update.mock.callCount(), 0);
});

test("Lost start response reconciles the stream, preserves the error, and retries without another start", async (t) => {
  let server = { ...streams[0], platform: "facebook", status: "draft" } as StreamSession;
  let shown = server;
  let failure = "";
  t.mock.method(api, "getStream", async () => server);
  const binding = t.mock.method(api, "createFacebookLiveBinding", async () => ({}) as any);
  const start = t.mock.method(api, "transitionStream", async () => {
    server = { ...server, status: "preparing" };
    throw new ApiError("response lost", "NETWORK_ERROR", 503);
  });
  const refresh = t.mock.fn(async () => {});
  const ctx = runtimeContext({
    selectedStream: shown,
    upsertStream: (stream) => {
      shown = stream;
    },
    refreshProfessionalStudio: refresh,
    async runAction(_key, _label, action, onSuccess) {
      try {
        const result = await action();
        onSuccess?.(result);
        return result;
      } catch (error) {
        failure = (error as Error).message;
        return undefined;
      }
    },
  });
  await createRuntimeActions(ctx).startAIRuntime();
  assert.equal(shown.status, "preparing");
  assert.equal(failure, "response lost");
  assert.equal(refresh.mock.callCount(), 0);
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ preparation_mode: "merchant_preparation_required" }) as any,
  );
  t.mock.method(
    api,
    "getAIRuntimeSession",
    async () => ({ status: "active", metadata: {} }) as any,
  );
  const manual = t.mock.method(api, "startAIRuntimeSession", async () => {
    throw Error("no manual start");
  });
  await createRuntimeActions({ ...ctx, selectedStream: shown }).startAIRuntime();
  assert.equal(start.mock.callCount(), 1);
  assert.equal(binding.mock.callCount(), 1);
  assert.equal(manual.mock.callCount(), 0);
  assert.equal(refresh.mock.callCount(), 1);
});

test("Authoritative legacy mode overrides writable P0 metadata for runtime actions", async (t) => {
  const ctx = runtimeContext({
    selectedStream: {
      ...streams[0],
      status: "preparing",
      metadata: { p0_execution_contract: "p0.execution.v1" },
    },
  });
  const session = { status: "active", metadata: {} } as any;
  t.mock.method(api, "getStream", async () => ctx.selectedStream);
  t.mock.method(api, "getStreamReadiness", async () => ({ preparation_mode: "legacy" }) as any);
  t.mock.method(api, "getAIRuntimeSession", async () => session);
  const manual = t.mock.method(api, "startAIRuntimeSession", async () => ({
    session,
    media_sources: [],
  }));
  const stop = t.mock.method(api, "stopAIRuntime", async () => session);
  const interrupt = t.mock.method(api, "interruptAIRuntime", async () => session);
  const command = t.mock.method(api, "requestAIRuntimeCommand", async () => {
    throw Error("legacy must not send P0 command");
  });
  const actions = createRuntimeActions(ctx);
  await actions.startAIRuntime();
  await actions.stopAIRuntime();
  await actions.interruptAIRuntime();
  assert.equal(manual.mock.callCount(), 1);
  assert.equal(manual.mock.calls[0].arguments[2].execution_contract, undefined);
  assert.equal(stop.mock.callCount(), 1);
  assert.equal(interrupt.mock.callCount(), 1);
  assert.equal(command.mock.callCount(), 0);
});

test("Lost start plus failed reconciliation recovers through the next save without repeating start", async (t) => {
  let server = { ...streams[0], platform: "facebook", status: "draft" } as StreamSession;
  let shown = server;
  let reads = 0;
  t.mock.method(api, "getStream", async () => {
    reads += 1;
    if (reads === 2) throw new ApiError("brief outage", "NETWORK_ERROR", 503);
    return server;
  });
  t.mock.method(api, "createFacebookLiveBinding", async () => ({}) as any);
  const start = t.mock.method(api, "transitionStream", async () => {
    server = { ...server, status: "preparing" };
    throw new ApiError("response lost", "NETWORK_ERROR", 503);
  });
  const upsertStream = (value: StreamSession) => {
    shown = value;
  };
  await createRuntimeActions(
    runtimeContext({ selectedStream: shown, upsertStream }),
  ).startAIRuntime();
  assert.equal(shown.status, "draft");
  t.mock.method(api, "updateStream", async () => {
    throw new ApiError("not editable", "INVALID_STATE", 409);
  });
  assert.equal(
    await createProjectsActions(context({ selectedStream: shown, upsertStream })).saveStudioProject(
      { title: "Title" },
    ),
    false,
  );
  assert.equal(shown.status, "preparing");
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ preparation_mode: "merchant_preparation_required" }) as any,
  );
  t.mock.method(
    api,
    "getAIRuntimeSession",
    async () => ({ status: "active", metadata: {} }) as any,
  );
  const manual = t.mock.method(api, "startAIRuntimeSession", async () => {
    throw Error("no manual start");
  });
  await createRuntimeActions(
    runtimeContext({ selectedStream: shown, upsertStream }),
  ).startAIRuntime();
  assert.equal(start.mock.callCount(), 1);
  assert.equal(manual.mock.callCount(), 0);
});

test("Failed save keeps editable inputs when server status has not changed", async (t) => {
  const upsert = t.mock.fn();
  const ctx = context({ upsertStream: upsert });
  t.mock.method(api, "updateStream", async () => {
    throw new ApiError("temporary failure", "NETWORK_ERROR", 503);
  });
  t.mock.method(api, "getStream", async () => ({ ...ctx.selectedStream, metadata: {} }));
  assert.equal(
    await createProjectsActions(ctx).saveStudioProject({
      title: "Unsaved title",
      script: "Unsaved script",
    }),
    false,
  );
  assert.equal(upsert.mock.callCount(), 0);
});

test("TikTok launch uses fresh READY then egress and go-live, with no preparation writes", async (t) => {
  const ctx = context();
  const ready = { ...ctx.selectedStream, platform: "tiktok", status: "ready" } as StreamSession;
  t.mock.method(api, "getStream", async () => ready);
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ dependency_ready: true, blockers: [] }) as any,
  );
  const update = t.mock.method(api, "updateStream", async () => {
    throw Error("no update at launch");
  });
  const egress = t.mock.method(
    api,
    "startLiveKitEgress",
    async () => ({ egress_id: "egress", status: "EGRESS_ACTIVE" }) as any,
  );
  const transition = t.mock.method(api, "transitionStream", async () => ({
    ...ready,
    status: "live",
  }));
  assert.equal(await createProjectsActions(ctx).launchGuidedStream(["destination"]), true);
  assert.equal(update.mock.callCount(), 0);
  assert.equal(egress.mock.callCount(), 1);
  assert.deepEqual(
    transition.mock.calls.map((call) => call.arguments[2]),
    ["go-live"],
  );
});

test("Studio stops a failed egress and never transitions the session to live", async (t) => {
  const ctx = context({
    selectedStream: { ...streams[0], platform: "tiktok", status: "draft" },
  });
  const transitions: string[] = [];
  t.mock.method(api, "updateStream", async () => {
    throw Error("launch must not update");
  });
  t.mock.method(api, "getStream", async () => ({ ...ctx.selectedStream, status: "ready" }));
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ dependency_ready: true, blockers: [] }) as any,
  );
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
  assert.deepEqual(transitions, []);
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
  assert.equal(
    await actions.createGuidedSession(hosts, {
      platform: "tiktok",
      platform_account_id: "account-1",
    }),
    null,
  );
  assert.ok(ctx.guidedCreateAttemptRef.current);
  assert.equal(
    await actions.createGuidedSession(hosts, {
      platform: "tiktok",
      platform_account_id: "account-1",
    }),
    "created-session",
  );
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

test("Guided Facebook create sends selected connection/Page and changes retry identity with the Page", async (t) => {
  const ctx = context({ configs: [{ ...aiConfigs[0], status: "active" }] });
  const calls: Array<{ body: Partial<StreamSession>; key?: string }> = [];
  t.mock.method(api, "createStream", async (_tenant, body, key) => {
    calls.push({ body, key });
    throw Error("uncertain response");
  });
  const actions = createProjectsActions(ctx);
  const hosts = [ctx.configs[0].ai_host_id];
  const identity = {
    platform: "facebook",
    platform_connection_id: "connection-a",
    platform_account_id: "page-a",
  } as const;
  await actions.createGuidedSession(hosts, identity);
  await actions.createGuidedSession(hosts, identity);
  await actions.createGuidedSession(hosts, {
    ...identity,
    platform_connection_id: "connection-b",
    platform_account_id: "page-b",
  });
  assert.equal(calls[0].body.platform, "facebook");
  assert.equal(calls[0].body.platform_connection_id, "connection-a");
  assert.equal(calls[0].body.platform_account_id, "page-a");
  assert.equal(calls[0].body.auto_start, false);
  assert.equal(calls[0].key, calls[1].key);
  assert.notEqual(calls[0].key, calls[2].key);
});

test("Guided Facebook READY does not update, start egress or call go-live", async (t) => {
  const ctx = context({
    selectedStream: { ...streams[0], platform: "facebook", status: "preparing" },
  });
  t.mock.method(api, "getStream", async () => ({ ...ctx.selectedStream, status: "ready" }));
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ dependency_ready: true, blockers: ["media_capability_unavailable"] }) as any,
  );
  const writes = ["updateStream", "transitionStream", "startLiveKitEgress"] as const;
  const mocks = writes.map((name) =>
    t.mock.method(api, name, async () => {
      throw Error("must not write");
    }),
  );
  assert.equal(await createProjectsActions(ctx).launchGuidedStream([]), false);
  for (const mock of mocks) assert.equal(mock.mock.callCount(), 0);
});

test("Guided preparation uses 009 then business start and adopts the consumer Runtime without manual start", async (t) => {
  const { createRuntimeActions } = await import("../src/features/studio-actions/runtime");
  const stream = {
    ...streams[0],
    platform: "facebook",
    platform_connection_id: "connection",
    platform_account_id: "page",
    status: "draft",
  } as StreamSession;
  const calls: string[] = [];
  t.mock.method(api, "getStream", async () => stream);
  t.mock.method(api, "createFacebookLiveBinding", async () => {
    calls.push("binding");
    return {} as any;
  });
  t.mock.method(api, "transitionStream", async (_tenant, _id, action) => {
    calls.push(action);
    return { ...stream, status: "preparing" };
  });
  t.mock.method(
    api,
    "getStreamReadiness",
    async () => ({ preparation_mode: "merchant_preparation_required" }) as any,
  );
  t.mock.method(api, "getAIRuntimeSession", async () => {
    calls.push("runtime-read");
    return { status: "active", metadata: {} } as any;
  });
  const manual = t.mock.method(api, "startAIRuntimeSession", async () => {
    throw Error("FIND-1 owns P0 start");
  });
  let installed = false;
  const noop = () => {};
  await createRuntimeActions({
    runAction: context().runAction,
    activeTenantID: "tenant-test",
    selectedStream: stream,
    selectedAvatarID: "",
    upsertStream: noop,
    refreshProfessionalStudio: async () => {
      calls.push("refresh");
    },
    setRuntimeSession: () => {
      installed = true;
    },
    setRuntimeCatalog: noop,
    setRuntimeMediaSources: noop,
    setMerchantPreparation: noop,
    setMerchantPreparationBinding: noop,
    liveAvatarHealth: null,
    setLiveAvatarSession: noop,
    setLiveAvatarMediaToken: noop,
  }).startAIRuntime();
  assert.deepEqual(calls, ["binding", "start", "runtime-read", "refresh"]);
  assert.equal(manual.mock.callCount(), 0);
  assert.equal(installed, true);
});

test("saving an empty description clears old text when the host response omits it", async (t) => {
  const host = { ...aiHosts[0], description: "Old description" };
  let hosts = [host];
  t.mock.method(api, "updateAIHost", async () => ({
    id: host.id,
    tenant_id: host.tenant_id,
    name: "Updated name",
  }));
  const actions = createHostsActions({
    activeTenantID: host.tenant_id,
    activeHost: host,
    setHosts: (update) => {
      hosts = typeof update === "function" ? update(hosts) : update;
    },
  } as Parameters<typeof createHostsActions>[0]);
  await actions.updateAIHost("Updated name", "");
  assert.equal(hosts[0].name, "Updated name");
  assert.equal(hosts[0].description, "");
});

function toastHarness(scope = () => "tenant|A") {
  const shown: Array<{ message: string; error: boolean }> = [];
  let error = false;
  const runAction = createRunAction({
    getContext: scope,
    getGeneration: () => "",
    setBusyAction: () => {},
    setToast: (message) => shown.push({ message, error }),
    setToastError: (value) => {
      error = value;
    },
    addActivity: () => {},
    setConnection: () => {},
  });
  return { runAction, shown };
}

test("an older success never replaces a newer unclosed error (A, B fails, A finishes)", async () => {
  const { runAction, shown } = toastHarness();
  let finishA!: (v: string) => void;
  const a = runAction("a", "Lưu A", () => new Promise<string>((r) => (finishA = r)));
  await runAction("b", "Lưu B", async () => {
    throw new Error("hỏng");
  });
  finishA("ok");
  await a;
  const last = shown[shown.length - 1];
  assert.match(last.message, /Lưu B thất bại/);
  assert.equal(last.error, true);
});

test("an older failure does not replace a newer success notice", async () => {
  const { runAction, shown } = toastHarness();
  let failA!: (e: Error) => void;
  const a = runAction("a", "Lưu A", () => new Promise<string>((_, rej) => (failA = rej)));
  await runAction("b", "Lưu B", async () => "ok");
  failA(new Error("muộn"));
  await a;
  assert.doesNotMatch(shown[shown.length - 1].message, /Lưu A thất bại/);
});

test("OBS source created for session A is neither copied nor shown after switching to B", async (t) => {
  let scope = "tenant|A";
  const { runAction, shown } = toastHarness(() => scope);
  const written: string[] = [];
  let finish!: (v: unknown) => void;
  t.mock.method(api, "createOBSBrowserSource", () => new Promise((r) => (finish = r)));
  const prompts: string[] = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard: { writeText: async (v: string) => written.push(v) } },
  });
  (globalThis as any).window = { prompt: (_m: string, v: string) => prompts.push(v) };
  const toasts: string[] = [];
  const actions = createBroadcastActions({
    runAction: runAction as any,
    getScope: () => scope,
    activeTenantID: "tenant",
    selectedStream: { id: "A" } as any,
    setBroadcastDestinations: () => {},
    setLiveKitEgress: () => {},
    setStudioMedia: () => {},
    setToast: ((m: string) => toasts.push(m)) as any,
    setCommentRelayGrants: () => {},
  });
  const pending = actions.copyOBSBrowserSource();
  scope = "tenant|B";
  finish({ url: "https://obs.example/secret-A", width: 1920, height: 1080 });
  await pending;
  assert.deepEqual(written, []);
  assert.deepEqual(prompts, []);
  assert.deepEqual(toasts, []);
  assert.equal(
    shown.some((item) => item.message.includes("secret-A")),
    false,
  );
});

test("an action issued for another scope takes no toast sequence and cannot hide a newer error", async () => {
  let scope = "tenant|B";
  const { runAction, shown } = toastHarness(() => scope);
  let failB!: (e: Error) => void;
  const b = runAction("stop-b", "Dừng B", () => new Promise<string>((_, rej) => (failB = rej)));
  // Session A's flow (it awaited discovery first) reaches runAction with its old scope.
  const a = runAction("stop-a", "Dừng A", async () => "ok", undefined, { scope: "tenant|A" });
  failB(new Error("hỏng"));
  await Promise.all([a, b]);
  const last = shown[shown.length - 1];
  assert.match(last.message, /Dừng B thất bại/);
  assert.equal(last.error, true);
  scope = "tenant|B";
});

test("OBS follow-up toast cannot overwrite a newer unclosed error", async (t) => {
  const { runAction, shown } = toastHarness(() => "tenant|A");
  let finishClipboard!: () => void;
  t.mock.method(api, "createOBSBrowserSource", async () => ({
    url: "https://obs.example/x",
    width: 1920,
    height: 1080,
  }));
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: { writeText: () => new Promise<void>((r) => (finishClipboard = r)) },
    },
  });
  const toasts: string[] = [];
  const actions = createBroadcastActions({
    runAction: runAction as any,
    toastTicket: runAction.ticket,
    showToast: runAction.show,
    getScope: () => "tenant|A",
    activeTenantID: "tenant",
    selectedStream: { id: "A" } as any,
    setBroadcastDestinations: () => {},
    setLiveKitEgress: () => {},
    setStudioMedia: () => {},
    setToast: ((m: string) => toasts.push(m)) as any,
    setCommentRelayGrants: () => {},
  });
  const pending = actions.copyOBSBrowserSource();
  while (!finishClipboard) await new Promise((r) => setTimeout(r, 0));
  await runAction("other", "Lưu khác", async () => {
    throw new Error("hỏng");
  });
  finishClipboard();
  await pending;
  assert.deepEqual(toasts, []);
  const last = shown[shown.length - 1];
  assert.match(last.message, /Lưu khác thất bại/);
  assert.equal(last.error, true);
});

test("an old command cannot take the toast back after the operator returns to its session", async () => {
  let scope = "tenant|A";
  const { runAction, shown } = toastHarness(() => scope);
  const ticketA = runAction.ticket();
  // Stop A was clicked, then the operator moved to B while discovery ran.
  scope = "tenant|B";
  let finishOldA!: (v: string) => void;
  const oldA = runAction(
    "stop-a",
    "Dừng A",
    () => new Promise<string>((r) => (finishOldA = r)),
    undefined,
    {
      scope: "tenant|A",
      ticket: ticketA,
    },
  );
  // Back on A, a newer command fails and its error is still open.
  scope = "tenant|A";
  await runAction("stop-a2", "Dừng A lần hai", async () => {
    throw new Error("hỏng");
  });
  finishOldA("ok");
  await oldA;
  const last = shown[shown.length - 1];
  assert.match(last.message, /Dừng A lần hai thất bại/);
  assert.equal(last.error, true);
});

test("an action issued for another scope takes a toast only if nothing newer appeared meanwhile", async () => {
  let scope = "tenant|B";
  const { runAction, shown } = toastHarness(() => scope);
  const a = runAction("stop-a", "Dừng A", async () => "ok", undefined, { scope: "tenant|A" });
  scope = "tenant|A";
  await runAction("x", "Việc mới", async () => {
    throw new Error("hỏng");
  });
  await a;
  assert.match(shown[shown.length - 1].message, /Việc mới thất bại/);
});
