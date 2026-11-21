import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONNECT_KEPT_NOTE,
  FACTS_CHANGED_MESSAGE,
  connectAvatar,
  connectViewAfter,
  ConnectAvatarError,
  IDLE_CONNECT_VIEW,
  type ConnectClient,
  type ConnectPhase,
} from "../src/features/studio-actions/connectAvatar.ts";
import { lemonSliceCreditMessage } from "../src/features/studio-actions/avatarCreditMessage.ts";

const FAST = { pollMs: 0, activeAttempts: 3, bindAttempts: 3, readyAttempts: 3 };
const noSleep = async () => {};
const preparation = {
  id: "set",
  product_ids: ["P"],
  items: {
    P: {
      state: "APPROVED",
      approved_version_id: "v1",
      current_version: { id: "v1", display_text: "x", spoken_text: "x" },
    },
  },
};
const runtime = (bound: boolean, status = "active") => ({
  id: "r",
  status,
  stream_session_id: "s",
  ai_session_id: "rt",
  last_error: "",
  metadata: {
    execution_generation: "g1",
    ...(bound
      ? {
          merchant_binding: {
            generation: "g1",
            runtime_session_id: "rt",
            script_set_id: "set",
            approved_versions: { P: "v1" },
          },
        }
      : {}),
  },
});

interface Fake {
  client: ConnectClient;
  calls: string[];
  stream: { status: string; platform: string; failure_reason?: string };
  runtime: () => unknown;
}

function fake(
  options: {
    status?: string;
    checks?: Array<{ id: string; ok: boolean; code?: string; message?: string }>;
    runtime?: () => unknown;
    transition?: (state: Fake["stream"]) => void;
    bind?: (state: { bound: boolean }) => void;
  } = {},
): Fake {
  const calls: string[] = [];
  const stream = { status: options.status ?? "draft", platform: "tiktok", failure_reason: "" };
  const state = { bound: true };
  const runtimeNow = options.runtime ?? (() => runtime(state.bound));
  const client = {
    getStream: async () => ({ ...stream, id: "s", tenant_id: "t" }),
    getAIRuntimePrepareCheck: async () => {
      calls.push("check");
      const checks = options.checks ?? [{ id: "stream_status", ok: true }];
      return { ok: checks.every((check) => check.ok), checks };
    },
    createFacebookLiveBinding: async () => {
      calls.push("binding");
    },
    transitionStream: async () => {
      calls.push("start");
      if (options.transition) options.transition(stream);
      else stream.status = "ready";
      return { ...stream, id: "s", tenant_id: "t" };
    },
    getAIRuntimeSession: async () => runtimeNow(),
    getMerchantPreparation: async () => preparation,
    bindMerchantPreparation: async () => {
      calls.push("bind");
      options.bind?.(state);
    },
    mintAIRuntimeMediaSources: async () => {
      calls.push("preview");
      return { sources: [{ id: "m" }] };
    },
  } as unknown as ConnectClient;
  return { client, calls, stream, runtime: runtimeNow };
}

const run = (client: ConnectClient, hooks = {}, _label = "") =>
  connectAvatar(client, "t", "s", { timing: FAST, sleep: noSleep, ...hooks });

test("a failing check stops the run and the stream is never started", async () => {
  const { client, calls } = fake({
    checks: [
      { id: "prepare_allowed", ok: false, code: "entitlement_exhausted", message: "Hết lượt" },
    ],
  });
  const outcome = await run(client, {}, "blocked-check");
  assert.deepEqual(calls, ["check"]);
  assert.equal(outcome.status, "blocked");
});

test("a failing check shows the Vietnamese message the server sent", async () => {
  const { client } = fake({
    checks: [
      { id: "prepare_allowed", ok: false, code: "entitlement_exhausted", message: "Hết lượt" },
    ],
  });
  const outcome = await run(client, {}, "blocked-message");
  assert.equal(outcome.status === "blocked" && outcome.message, "Hết lượt");
});

test("changed product facts send the owner back to the script step", async () => {
  const { client } = fake({
    checks: [
      { id: "merchant_facts", ok: false, code: "merchant_facts_changed", message: "api text" },
    ],
  });
  const outcome = await run(client, {}, "facts");
  assert.deepEqual(outcome.status === "blocked" && [outcome.reason, outcome.message], [
    "facts_changed",
    FACTS_CHANGED_MESSAGE,
  ]);
});

test("an unapproved script is also sent back to the script step", async () => {
  const { client } = fake({
    checks: [{ id: "script_approved", ok: false, code: "script_not_approved", message: "Còn 1" }],
  });
  const outcome = await run(client, {}, "script");
  assert.equal(outcome.status === "blocked" && outcome.reason, "script");
});

test("a passing run walks the phases in order and starts exactly once", async () => {
  const { client, calls } = fake();
  const phases: ConnectPhase[] = [];
  await run(client, { onPhase: (phase: ConnectPhase) => phases.push(phase) }, "happy");
  assert.deepEqual(phases, [
    "checking",
    "starting",
    "waiting_active",
    "binding",
    "ready",
    "preview",
  ]);
  assert.deepEqual(calls, ["check", "start", "preview"]);
});

test("a ready run returns the receipt and the viewing sources", async () => {
  const { client } = fake();
  const outcome = await run(client, {}, "happy-result");
  assert.equal(outcome.status === "ready" && outcome.mediaSources.length, 1);
});

test("a double click joins the run in flight instead of starting twice", async () => {
  const { client, calls } = fake();
  await Promise.all([run(client, {}, "double"), run(client, {}, "double")]);
  assert.equal(calls.filter((call) => call === "start").length, 1);
});

test("a lost start answer is reconciled with the stream and never started again", async () => {
  const { client, calls } = fake({
    transition: (state) => {
      state.status = "preparing";
      throw Object.assign(new Error("lost"), { code: "NETWORK_ERROR", status: 503 });
    },
    runtime: () => runtime(true),
  });
  const outcome = await run(client, {}, "ambiguous").catch((error: unknown) => error);
  // The stream is "preparing" (not "ready") so the run times out waiting, but it did not start twice.
  assert.deepEqual(
    [
      calls.filter((call) => call === "start").length,
      outcome instanceof ConnectAvatarError && outcome.phase,
    ],
    [1, "ready"],
  );
});

test("a start that never reached the server is reported and can be retried", async () => {
  const { client } = fake({
    transition: () => {
      throw Object.assign(new Error("refused"), { code: "NETWORK_ERROR", status: 503 });
    },
  });
  const error = await run(client, {}, "not-started").catch((cause: unknown) => cause);
  assert.equal(error instanceof ConnectAvatarError && error.phase, "starting");
});

test("a stream already preparing skips the check and the start", async () => {
  const { client, calls } = fake({ status: "ready" });
  await run(client, {}, "resume");
  assert.deepEqual(calls, ["preview"]);
});

test("the avatar taking too long keeps the script and says so", async () => {
  const { client } = fake({ runtime: () => runtime(false, "starting") });
  const error = await run(client, {}, "slow").catch((cause: unknown) => cause);
  assert.match((error as Error).message, new RegExp(CONNECT_KEPT_NOTE));
});

test("a failed avatar for lack of credit shows the credit message", async () => {
  const failed = {
    ...(runtime(false, "failed") as object),
    last_error: "LEMONSLICE_CREDIT_EXHAUSTED",
  };
  const { client } = fake({ runtime: () => failed });
  const error = await run(client, {}, "credit").catch((cause: unknown) => cause);
  assert.equal((error as Error).message, lemonSliceCreditMessage);
});

test("a server that does not bind in time hands over to the manual bind", async () => {
  const { client } = fake({ runtime: () => runtime(false) });
  const outcome = await run(client, {}, "bind-slow");
  assert.equal(outcome.status, "bind_pending");
});

test("the manual bind asks the server to bind and then finishes the run", async () => {
  const { client, calls } = fake({
    status: "ready",
    runtime: () => runtime(calls.includes("bind")),
  });
  const outcome = await run(client, { bindByHand: true }, "bind-hand");
  assert.deepEqual([outcome.status, calls.includes("bind")], ["ready", true]);
});

test("a bind refused because the facts changed sends the owner back to the script step", async () => {
  const { client } = fake({ status: "ready", runtime: () => runtime(false) });
  client.bindMerchantPreparation = async () => {
    throw Object.assign(new Error("409"), { code: "MERCHANT_FACTS_CHANGED", status: 409 });
  };
  const outcome = await run(client, { bindByHand: true }, "bind-facts");
  assert.equal(outcome.status === "blocked" && outcome.reason, "facts_changed");
});

test("a stream that never becomes ready is an error with a retry hint", async () => {
  const { client } = fake({ status: "preparing" });
  const error = await run(client, {}, "never-ready").catch((cause: unknown) => cause);
  assert.equal(error instanceof ConnectAvatarError && error.phase, "ready");
});

test("a run for a session the person left stops quietly", async () => {
  const { client, calls } = fake();
  const outcome = await run(client, { isCurrent: () => false }, "left");
  assert.deepEqual([outcome.status, calls], ["cancelled", []]);
});

test("a preview that cannot be minted does not fail a ready session", async () => {
  const { client } = fake({ status: "ready" });
  client.mintAIRuntimeMediaSources = async () => {
    throw new Error("503");
  };
  const outcome = await run(client, {}, "preview-fail");
  assert.deepEqual(
    outcome.status === "ready" && [outcome.mediaSources.length, outcome.previewError],
    [0, "503"],
  );
});

test("the screen view keeps the reason a run was blocked", () => {
  const view = connectViewAfter({
    status: "blocked",
    reason: "facts_changed",
    message: "m",
    checks: [],
  });
  assert.equal(view.blocked?.reason, "facts_changed");
});

test("the screen view is clean after a cancelled run", () => {
  assert.deepEqual(connectViewAfter({ status: "cancelled" }), IDLE_CONNECT_VIEW);
});
