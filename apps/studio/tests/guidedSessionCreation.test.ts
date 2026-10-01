import assert from "node:assert/strict";
import { test } from "node:test";
import {
  eligibleGuidedConnections,
  guidedIdentity,
  guidedCreateSignature,
  guidedErrorMessage,
  guidedErrorMessages,
  startGuidedPreparation,
  requireGuidedReady,
} from "../src/features/studio-actions/guidedSession.ts";
import type { PlatformOAuthConnection, StreamSession, StreamReadiness } from "../src/types.ts";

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
