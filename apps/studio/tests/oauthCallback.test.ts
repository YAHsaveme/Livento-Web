import assert from "node:assert/strict";
import { test } from "node:test";
import { captureOAuthCallback, createOAuthExchangeOnce } from "../src/site/oauthCallback";
import { rememberTikTokOAuthTenant, readTikTokOAuthRequest } from "../src/site/tiktok/oauthStorage";
import {
  rememberPlatformOAuthRequest,
  readPlatformOAuthRequest,
} from "../src/site/platform/oauthStorage";

test("OAuth exchanges share failures and successes without replaying the provider", async () => {
  const once = createOAuthExchangeOnce<string>();
  let calls = 0;
  const fail = async () => {
    calls++;
    throw new Error("ambiguous provider outcome");
  };
  const first = once(["tenant", "tiktok", "state", "code"], fail);
  assert.equal(once(["tenant", "tiktok", "state", "code"], fail), first);
  await assert.rejects(first);
  await assert.rejects(once(["tenant", "tiktok", "state", "code"], fail));
  assert.equal(calls, 1);
  assert.equal(
    await once(["tenant", "tiktok", "new-state", "code"], async () => {
      calls++;
      return "connected";
    }),
    "connected",
  );
  assert.equal(calls, 2);
});
test("OAuth callback snapshot survives query cleanup and handles Shop auth_code", () => {
  const snapshot = captureOAuthCallback("?auth_code=shop-code&state=state");
  assert.deepEqual(captureOAuthCallback(""), {
    code: "",
    oauthState: "",
    oauthError: "",
    errorDescription: "",
  });
  assert.equal(snapshot.code, "shop-code");
  assert.equal(snapshot.oauthState, "state");
});
test("OAuth storage requires the initiating tab state and rejects expired or malformed requests", () => {
  const previous = globalThis.window;
  const data = new Map<string, string>();
  globalThis.window = {
    sessionStorage: {
      getItem: (key: string) => data.get(key) || null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    },
  } as unknown as Window & typeof globalThis;
  try {
    rememberTikTokOAuthTenant("tenant", "tiktok-state");
    rememberPlatformOAuthRequest("tenant", "tiktok_shop", "shop-state");
    assert.equal(readTikTokOAuthRequest()?.state, "tiktok-state");
    assert.equal(readPlatformOAuthRequest()?.state, "shop-state");
    for (const [key, value] of data)
      data.set(
        key,
        JSON.stringify({ ...JSON.parse(value), createdAt: Date.now() - 16 * 60 * 1000 }),
      );
    assert.equal(readTikTokOAuthRequest(), null);
    assert.equal(readPlatformOAuthRequest(), null);
    data.set(
      "livento.tiktok.oauth.request",
      JSON.stringify({ tenantID: "tenant", state: "state", createdAt: "bad" }),
    );
    assert.equal(readTikTokOAuthRequest(), null);
    assert.throws(() => rememberTikTokOAuthTenant("tenant", ""));
  } finally {
    globalThis.window = previous;
  }
});
