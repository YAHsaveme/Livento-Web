import assert from "node:assert/strict";
import { test } from "node:test";
import {
  eligibleGuidedConnections,
  guidedIdentity,
  guidedCreateSignature,
  guidedErrorMessage,
  guidedErrorMessages,
  loadFacebookPreparationSnapshot,
  readinessMessage,
  startGuidedPreparation,
  requireFacebookMediaReady,
  requireGuidedReady,
  sendOpeningStart,
} from "../src/features/studio-actions/guidedSession.ts";
import type {
  FacebookLiveBinding,
  PlatformOAuthConnection,
  StreamSession,
  StreamReadiness,
} from "../src/types.ts";
import {
  avatarCreditMessage,
  lemonSliceCreditMessage,
  readySessionExpiredMessage,
  readySessionLikelyExpiredMessage,
} from "../src/features/studio-actions/avatarCreditMessage.ts";

test("LemonSlice credit marker survives wrapped preparation errors and stream failure_reason", () => {
  const reason =
    "start AI runtime for stream: AI runtime returned HTTP 502: LEMONSLICE_CREDIT_EXHAUSTED: LemonSlice hết credit";
  assert.equal(guidedErrorMessage(new Error(reason)), lemonSliceCreditMessage);
  const stream = JSON.parse(
    JSON.stringify({ status: "failed", failure_reason: reason }),
  ) as StreamSession;
  assert.equal(avatarCreditMessage(stream.failure_reason), lemonSliceCreditMessage);
});

test("old errors and unknown or partial credit markers preserve the previous fallback", () => {
  for (const message of [
    "execution_failed:media_failed",
    "provider unavailable",
    "LEMONSLICE_CREDIT_EXHAUSTED_EXTRA",
    "LEMONSLICE_CREDIT_EXHAUST",
    "",
  ]) {
    assert.equal(avatarCreditMessage(message), null);
    assert.equal(guidedErrorMessage(new Error(message)), message);
  }
  assert.equal(avatarCreditMessage(undefined), null);
  assert.equal(avatarCreditMessage({ code: "LEMONSLICE_CREDIT_EXHAUSTED" }), null);
  assert.equal(
    guidedErrorMessage({ code: "VALIDATION_ERROR" }),
    guidedErrorMessages.VALIDATION_ERROR,
  );
});

test("TTL upstream detail gets clear copy while generic runtime failures keep their fallback", () => {
  const detail =
    "AI runtime returned HTTP 404: RUNTIME_READY_TTL_EXPIRED: Phiên chuẩn bị đã hết thời gian chờ lên sóng.";
  assert.equal(guidedErrorMessage(new Error(detail)), readySessionExpiredMessage);
  assert.equal(avatarCreditMessage(detail), readySessionExpiredMessage);
  for (const message of [
    "execution_failed:runtime_error",
    "unknown_session",
    "RUNTIME_READY_TTL_EXPIRED_EXTRA",
  ]) {
    assert.equal(avatarCreditMessage(message), null);
    assert.equal(guidedErrorMessage(new Error(message)), message);
  }
});

const connection = {
  id: "connection",
  tenant_id: "tenant",
  platform: "facebook",
  external_account_id: "page",
  status: "active",
  token_expires_at: "2099-01-01T00:00:00Z",
  facebook_comment_access: { allowed: true, mode: "DEVELOPMENT_TEST" },
} as PlatformOAuthConnection;
const stream = {
  id: "session",
  tenant_id: "tenant",
  platform: "facebook",
  platform_connection_id: "connection",
  platform_account_id: "page",
  status: "draft",
} as StreamSession;
const readiness = {
  session_id: "session",
  status: "ready",
  dependency_ready: true,
  blockers: ["media_capability_unavailable"],
} as StreamReadiness;

test("guided Facebook identity is explicit and retries include connection/Page", () => {
  const identity = guidedIdentity(connection);
  assert.deepEqual(identity, {
    platform: "facebook",
    platform_connection_id: "connection",
    platform_account_id: "page",
  });
  assert.doesNotMatch(JSON.stringify(identity), /tiktok|pending-connection/);
  assert.equal(
    guidedCreateSignature("tenant", ["host"], identity),
    guidedCreateSignature("tenant", ["host"], identity),
  );
  assert.notEqual(
    guidedCreateSignature("tenant", ["host"], identity),
    guidedCreateSignature("tenant", ["host"], { ...identity, platform_account_id: "other-page" }),
  );
  const tiktok = guidedIdentity({ ...connection, platform: "tiktok" });
  assert.deepEqual(tiktok, { platform: "tiktok", platform_account_id: "page" });
});

test("guided selector excludes revoked, expired, wrong-tenant/platform and blocked connections", () => {
  const candidates = [
    connection,
    { ...connection, status: "disconnected" },
    { ...connection, token_expires_at: "2000-01-01" },
    { ...connection, tenant_id: "other" },
    { ...connection, platform: "youtube" },
    {
      ...connection,
      facebook_comment_access: { ...connection.facebook_comment_access, allowed: false },
    },
    { ...connection, facebook_comment_access: undefined },
  ];
  assert.deepEqual(eligibleGuidedConnections(candidates as PlatformOAuthConnection[], "tenant"), [
    connection,
  ]);
});

test("Facebook preparation uses 009 before start; TikTok uses start only; repeat does not restart", async () => {
  for (const platform of ["facebook", "tiktok"] as const) {
    const calls: string[] = [];
    let current = { ...stream, platform };
    const client = {
      getStream: async () => current,
      createFacebookLiveBinding: async () => {
        calls.push("binding");
        return {} as any;
      },
      transitionStream: async (_t: string, _s: string, action: string) => {
        calls.push(action);
        current = { ...current, status: "preparing" };
        return current;
      },
    };
    await startGuidedPreparation(client, "tenant", "session");
    await startGuidedPreparation(client, "tenant", "session");
    assert.deepEqual(calls, platform === "facebook" ? ["binding", "start"] : ["start"]);
  }
});

test("failed 009 binding never advances start", async () => {
  const client = {
    getStream: async () => stream,
    createFacebookLiveBinding: async () => {
      throw Error("denied");
    },
    transitionStream: async () => {
      assert.fail("start after denied binding");
    },
  };
  await assert.rejects(startGuidedPreparation(client, "tenant", "session"), /denied/);
});

test("launch requires server READY and Facebook never reaches media/go-live", async () => {
  const client = {
    getStream: async () => ({ ...stream, status: "ready" as const }),
    getStreamReadiness: async () => readiness,
  };
  await assert.rejects(requireGuidedReady(client, "tenant", "session"), {
    message: guidedErrorMessages.MEDIA_CAPABILITY_REQUIRED,
  });
  await assert.rejects(
    requireGuidedReady({ ...client, getStream: async () => stream }, "tenant", "session"),
  );
  const tiktok = { ...stream, platform: "tiktok" as const, status: "ready" as const };
  assert.equal(
    await requireGuidedReady({ ...client, getStream: async () => tiktok }, "tenant", "session"),
    tiktok,
  );
  await assert.rejects(
    requireGuidedReady(
      {
        ...client,
        getStream: async () => tiktok,
        getStreamReadiness: async () => ({ ...readiness, dependency_ready: false }),
      },
      "tenant",
      "session",
    ),
  );
});

test("all guided server error codes have an actionable message", () => {
  for (const [code, message] of Object.entries(guidedErrorMessages))
    assert.equal(guidedErrorMessage({ code }), message);
});

const binding: FacebookLiveBinding = {
  id: "binding",
  tenant_id: "tenant",
  session_id: "session",
  platform_connection_id: "connection",
  page_id: "page",
  external_session_id: "live",
  state: "bound",
};

for (const bindingFails of [false, true])
  for (const connectionsFail of [false, true])
    for (const liveBound of [false, true])
      test(`preparation preserves server readiness: bindingFails=${bindingFails}, connectionsFail=${connectionsFail}, liveBound=${liveBound}`, async () => {
        const serverReadiness = {
          ...readiness,
          dependency_ready: false,
          platform: { platform: "facebook", live_bound: liveBound },
          blockers: ["facebook_live_binding_required", "session_not_ready"],
        };
        const calls: unknown[][] = [];
        const snapshot = await loadFacebookPreparationSnapshot(
          {
            getFacebookLiveBinding: async (...args) => {
              calls.push(["binding", ...args]);
              if (bindingFails)
                throw { status: 409, code: "FACEBOOK_LIVE_RECONCILIATION_REQUIRED" };
              return binding;
            },
            getStreamReadiness: async (...args) => {
              calls.push(["readiness", ...args]);
              return serverReadiness;
            },
            listPlatformConnections: async (...args) => {
              calls.push(["connections", ...args]);
              if (connectionsFail) throw new Error("Connections unavailable");
              return [connection];
            },
          },
          stream,
        );
        assert.equal(snapshot.readiness, serverReadiness);
        assert.deepEqual(snapshot.readiness.blockers, [
          "facebook_live_binding_required",
          "session_not_ready",
        ]);
        assert.equal(snapshot.readiness.platform.live_bound, liveBound);
        assert.equal(snapshot.binding, bindingFails ? undefined : binding);
        assert.equal(
          snapshot.bindingError,
          bindingFails ? guidedErrorMessages.FACEBOOK_LIVE_RECONCILIATION_REQUIRED : undefined,
        );
        assert.equal(snapshot.development, connectionsFail ? null : true);
        assert.deepEqual(calls, [
          ["binding", "tenant", "session"],
          ["readiness", "tenant", "session"],
          ["connections", "tenant", "facebook"],
        ]);
      });

for (const ancillaryFails of [false, true])
  test(`readiness failure rejects the preparation snapshot: ancillaryFails=${ancillaryFails}`, async () => {
    const failure = new Error("Readiness unavailable");
    await assert.rejects(
      loadFacebookPreparationSnapshot(
        {
          getFacebookLiveBinding: async () => {
            if (ancillaryFails) throw new Error("Binding unavailable");
            return binding;
          },
          getStreamReadiness: async () => {
            throw failure;
          },
          listPlatformConnections: async () => {
            if (ancillaryFails) throw new Error("Connections unavailable");
            return [connection];
          },
        },
        stream,
      ),
      (error) => error === failure,
    );
  });

test("preparation development disclosure follows only the selected connection", async () => {
  for (const connections of [
    [{ ...connection, facebook_comment_access: { allowed: true, mode: "PRODUCTION" } }],
    [{ ...connection, id: "another-connection" }],
  ]) {
    const snapshot = await loadFacebookPreparationSnapshot(
      {
        getFacebookLiveBinding: async () => binding,
        getStreamReadiness: async () => readiness,
        listPlatformConnections: async () => connections as PlatformOAuthConnection[],
      },
      stream,
    );
    assert.equal(snapshot.development, false);
    assert.equal(snapshot.readiness, readiness);
    assert.equal(snapshot.binding, binding);
  }
});

test("binding 404 rejection preserves server readiness and maps bindingError", async () => {
  const snapshot = await loadFacebookPreparationSnapshot(
    {
      getFacebookLiveBinding: async () => {
        throw Object.assign(new Error("not found"), { status: 404 });
      },
      getStreamReadiness: async () => readiness,
      listPlatformConnections: async () => [connection],
    },
    stream,
  );
  assert.equal(snapshot.readiness, readiness);
  assert.deepEqual(snapshot.readiness.blockers, ["media_capability_unavailable"]);
  assert.equal(snapshot.binding, undefined);
  // A plain 404 has no code, so the mapped message is the error's own message.
  assert.equal(snapshot.bindingError, "not found");
  assert.equal(snapshot.development, true);
});

test("Facebook go-live needs the server's ready session and verified media, nothing the client claims", async () => {
  const ready = { ...stream, status: "ready" as const };
  const ok = { ...readiness, dependency_ready: true, media_ready: true };
  const client = { getStream: async () => ready, getStreamReadiness: async () => ok };
  assert.equal(await requireFacebookMediaReady(client, "tenant", "session"), ready);
  await assert.rejects(
    requireFacebookMediaReady(
      { ...client, getStreamReadiness: async () => ({ ...ok, media_ready: false }) },
      "tenant",
      "session",
    ),
    /hình ảnh/,
  );
  await assert.rejects(
    requireFacebookMediaReady(
      { ...client, getStreamReadiness: async () => ({ ...ok, dependency_ready: false }) },
      "tenant",
      "session",
    ),
  );
  await assert.rejects(
    requireFacebookMediaReady({ ...client, getStream: async () => stream }, "tenant", "session"),
  );
  const tiktok = { ...ready, platform: "tiktok" as const };
  await assert.rejects(
    requireFacebookMediaReady({ ...client, getStream: async () => tiktok }, "tenant", "session"),
    /Facebook/,
  );
});

test("the opening start is pinned to the execution identity just read and surfaces a rejection", async () => {
  let sent: unknown = null;
  const identity = {
    tenant_id: "tenant",
    business_session_id: "session",
    runtime_session_id: "rt_1",
    generation: "gen-7",
  };
  const client = (status: "applied" | "rejected") => ({
    getAIRuntimeExecution: async () => ({ state: { ...identity, phase: "ready" } }) as never,
    startAIRuntimeOpening: async (_t: string, _s: string, id: unknown) => {
      sent = id;
      return { outcome: { status, reason_code: "stale_generation" } } as never;
    },
  });
  assert.equal(await sendOpeningStart(client("applied"), "tenant", "session"), "applied");
  assert.deepEqual(sent, identity);
  await assert.rejects(
    sendOpeningStart(client("rejected"), "tenant", "session"),
    /stale_generation/,
  );
});

test("readinessMessage tells the owner when Facebook cannot see the stream", () => {
  const message = readinessMessage({
    blockers: ["session_not_ready", "facebook_ingest_not_received"],
  } as StreamReadiness);
  assert.match(message, /Facebook chưa nhận được hình/);
});

test("readinessMessage uses the live script binding wording", () => {
  assert.equal(
    readinessMessage({ blockers: ["merchant_binding_required"] } as StreamReadiness),
    "Nội dung đã duyệt chưa được đưa vào phiên live",
  );
});

test("execution_failed:runtime_error reads as ready expiry only for a session that never broadcast", () => {
  const reason = "execution_failed:runtime_error";
  assert.equal(avatarCreditMessage(reason, true), readySessionLikelyExpiredMessage);
  assert.equal(avatarCreditMessage(reason, false), null);
  assert.equal(avatarCreditMessage(reason), null);
  assert.equal(avatarCreditMessage("other_failure:runtime_error", true), null);
});

test("ready expiry wording: definite for the exact code, uncertain for the runtime_error fallback", () => {
  assert.match(readySessionExpiredMessage, /đã hết hạn sau 10 phút/);
  assert.match(readySessionLikelyExpiredMessage, /có thể do quá 10 phút/);
  assert.doesNotMatch(readySessionLikelyExpiredMessage, /đã hết hạn/);
  assert.equal(avatarCreditMessage("RUNTIME_READY_TTL_EXPIRED", true), readySessionExpiredMessage);
});
