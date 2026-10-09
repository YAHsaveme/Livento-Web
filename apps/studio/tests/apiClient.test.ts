import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { LiventoApi, ApiError } from "../src/api";
import { defaultOperation, resolveSchema } from "../src/features/runtime-operations/contracts";
import { readProgress } from "../src/features/runtime-operations/client";
import {
  isMerchantPreparationReady,
  receiptForSession,
} from "../src/features/studio-actions/merchantPreparationReadiness";
import type { MerchantPreparation } from "../src/types";
import "./studioActions.test";
import "./tiktokPosting.test";
import "./oauthCallback.test";
import "./facebookConnection.test";
import "./executionOutcome.test";
import "./directInput.test";
import "./liveCredit.test";
import {
  displayVideoCount,
  safeTikTokURL,
  tikTokPermissionScopes,
} from "../src/features/tiktok/display-rules";

const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const token = `header.${Buffer.from(JSON.stringify({ sub: "user-test", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.signature`;
let client: LiventoApi;
let storageWrites = 0;
beforeEach(() => {
  const storage = {
    getItem: () => null,
    removeItem: () => {},
    setItem: () => {
      storageWrites++;
    },
  };
  globalThis.window = {
    atob: globalThis.atob,
    localStorage: storage,
    sessionStorage: storage,
    location: { origin: "http://web.test", pathname: "/studio", search: "", assign: () => {} },
  } as unknown as Window & typeof globalThis;
  storageWrites = 0;
  client = new LiventoApi("http://livento.test/api/v1");
  client.setTokens({ access_token: token, refresh_token: "must-not-persist", expires_in: 3600 });
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = originalWindow;
});

test("feature clients preserve tenant routing and keep access tokens out of storage", async () => {
  let requested = "";
  globalThis.fetch = async (url, options) => {
    requested = String(url);
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}`);
    return Response.json({ success: true, data: { items: [{ id: "media-1" }] } });
  };
  assert.deepEqual(await client.listStudioMedia("tenant-a"), [{ id: "media-1" }]);
  assert.equal(
    requested,
    "http://livento.test/api/v1/workspaces/tenant-a/studio-media/library?limit=100",
  );
  assert.equal(storageWrites, 0);
});

test("Guided clients use the Phase C and 009 routes with explicit identity and no Live ID override", async () => {
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  globalThis.fetch = async (url, options) => {
    calls.push({
      url: String(url),
      method: options?.method || "GET",
      body: options?.body ? JSON.parse(String(options.body)) : null,
    });
    return Response.json({ success: true, data: { id: "session" } });
  };
  await client.getStream("tenant", "session");
  await client.getStreamReadiness("tenant", "session");
  await client.createFacebookLiveBinding("tenant", {
    id: "session",
    platform_connection_id: "connection",
    platform_account_id: "9007199254740993123",
    title: "Title",
    external_session_id: "must-not-override",
  } as any);
  await client.getFacebookLiveBinding("tenant", "session");
  const base = "http://livento.test/api/v1/workspaces/tenant";
  assert.deepEqual(calls, [
    { url: `${base}/streams/session/`, method: "GET", body: null },
    { url: `${base}/streams/session/readiness`, method: "GET", body: null },
    {
      url: `${base}/platforms/facebook/sessions/session/live/binding`,
      method: "POST",
      body: {
        platform_connection_id: "connection",
        page_id: "9007199254740993123",
        title: "Title",
        description: "",
      },
    },
    { url: `${base}/platforms/facebook/sessions/session/live/binding`, method: "GET", body: null },
  ]);
  assert.equal(storageWrites, 0);
});

test("merchant readiness requires an exact successful binding and recovers on retry", async () => {
  const preparation: MerchantPreparation = {
    id: "script-set-1",
    product_ids: ["P001"],
    items: {
      P001: {
        state: "APPROVED",
        approved_version_id: "version-1",
      },
    },
    merchant_scope: {
      tenant_id: "tenant-a",
      business_session_id: "session-a",
      fact_source: "approved-catalog",
      product_facts_version: "facts-1",
      promotion_version: "promotion-1",
    },
  };
  const exact = {
    ok: true,
    session_id: "session-a",
    binding: {
      script_set_id: "script-set-1",
      products: [
        { product_id: "P001", approved_version_id: "version-1", spoken_text: "Đã duyệt." },
      ],
    },
  };

  assert.equal(isMerchantPreparationReady(preparation, null, "session-a"), false);
  assert.equal(
    isMerchantPreparationReady(preparation, { ...exact, session_id: "other-session" }, "session-a"),
    false,
  );
  assert.equal(
    isMerchantPreparationReady(
      preparation,
      { ...exact, binding: { ...exact.binding, script_set_id: "stale-set" } },
      "session-a",
    ),
    false,
  );
  assert.equal(
    isMerchantPreparationReady(
      { ...preparation, items: { P001: { state: "GATE_FAILED" } } },
      exact,
      "session-a",
    ),
    false,
  );
  assert.equal(isMerchantPreparationReady(preparation, exact, "session-a"), true);
});

test("merchant binding client preserves the successful receipt", async () => {
  let requested = "";
  globalThis.fetch = async (url, options) => {
    requested = String(url);
    assert.equal(options?.method, "POST");
    return Response.json({
      success: true,
      data: {
        ok: true,
        session_id: "session-a",
        binding: { script_set_id: "script-set-1", products: [] },
      },
    });
  };
  const binding = await client.bindMerchantPreparation("tenant-a", "session-a");
  assert.equal(binding.binding.script_set_id, "script-set-1");
  assert.equal(
    requested,
    "http://livento.test/api/v1/workspaces/tenant-a/ai-runtime/sessions/session-a/merchant-preparation/bind",
  );
});

test("the owner's start command carries the exact execution identity the server pins", async () => {
  let body: Record<string, unknown> = {};
  let requested = "";
  globalThis.fetch = async (url, options) => {
    requested = String(url);
    body = JSON.parse(String(options?.body));
    return Response.json({
      success: true,
      data: { outcome: { status: "applied" }, replayed: false },
    });
  };
  await client.startAIRuntimeOpening("tenant-a", "session-a", {
    tenant_id: "tenant-a",
    business_session_id: "session-a",
    runtime_session_id: "rt_1",
    generation: "gen-1",
  });
  assert.equal(
    requested,
    "http://livento.test/api/v1/workspaces/tenant-a/ai-runtime/sessions/session-a/execution/commands",
  );
  assert.equal(body.command, "start");
  assert.equal(body.runtime_session_id, "rt_1");
  assert.equal(body.generation, "gen-1");
  assert.equal(body.business_session_id, "session-a");
  assert.equal(body.tenant_id, "tenant-a");
});

test("media upload signs, uploads without Livento credentials, completes, then reads its signed URL", async () => {
  const requests: string[] = [];
  globalThis.fetch = async (url, options) => {
    const address = String(url);
    requests.push(address);
    if (address.endsWith("/uploads"))
      return Response.json({
        artifact_id: "media-1",
        upload_url: "https://storage.test/upload",
        headers: { "Content-Type": "image/png" },
      });
    if (address === "https://storage.test/upload") {
      assert.equal(options?.method, "PUT");
      assert.equal(new Headers(options?.headers).get("Authorization"), null);
      assert.equal(options?.credentials, undefined);
      return new Response(null, { status: 200 });
    }
    if (address.endsWith("/complete")) return Response.json({ id: "media-1", url: "unresolved" });
    return Response.json({ items: [{ id: "media-1", url: "https://storage.test/signed" }] });
  };
  const media = await client.uploadStudioMedia(
    "tenant-a",
    new File(["bytes"], "avatar.png", { type: "image/png" }),
  );
  assert.equal(media.url, "https://storage.test/signed");
  assert.equal(requests.length, 4);
  assert.ok(requests[2].endsWith("/uploads/media-1/complete"));
});

test("HTTP authorization errors never silently become demo data", async () => {
  globalThis.fetch = async () =>
    Response.json(
      { success: false, error: { code: "FORBIDDEN", message: "No permission" } },
      { status: 403 },
    );
  await assert.rejects(
    client.listStudioMedia("tenant-b"),
    (error: unknown) => error instanceof ApiError && error.status === 403,
  );
  assert.notEqual(client.mode, "mock");
});

test("invalid media is rejected before requesting a signed upload", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json({});
  };
  await assert.rejects(
    client.uploadStudioMedia(
      "tenant-a",
      new File(["x"], "program.exe", { type: "application/octet-stream" }),
    ),
    /Chỉ hỗ trợ/,
  );
  assert.equal(calls, 0);
});

test("nullable schemas preserve defaults and cyclic references do not recurse forever", () => {
  const catalog = { operations: [], schemas: { loop: { $ref: "#/components/schemas/loop" } } };
  assert.equal(
    resolveSchema({ default: 42, anyOf: [{ type: "integer" }, { type: "null" }] }, catalog).default,
    42,
  );
  assert.deepEqual(resolveSchema({ $ref: "#/components/schemas/loop" }, catalog), {});
  const common = {
    path: "/api/v1/entities",
    summary: "",
    description: "",
    parameters: null,
    body_required: false,
  };
  assert.equal(
    defaultOperation([
      { ...common, id: "delete", method: "DELETE" },
      { ...common, id: "list", method: "GET" },
    ]),
    "list",
  );
});

test("streamed Vietnamese progress survives split UTF-8 chunks and bounded output", async () => {
  const bytes = new TextEncoder().encode("event: progress\ndata: Đã hoàn tất\n\n");
  const response = new Response(
    new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    }),
  );
  let result = "";
  await readProgress(response, new AbortController().signal, (value) => {
    result = value;
  });
  assert.match(result, /Đã hoàn tất/);
  const long = new Response(new TextEncoder().encode("x".repeat(100_000)));
  await readProgress(long, new AbortController().signal, (value) => {
    result = value;
  });
  assert.equal(result.length, 32_000);
});

test("TikTok content routes retain tenant/account boundaries and preserve post IDs as strings", async () => {
  const requests: { url: string; method: string; body: unknown }[] = [];
  globalThis.fetch = async (url, options) => {
    requests.push({
      url: String(url),
      method: options?.method || "GET",
      body: options?.body ? JSON.parse(String(options.body)) : null,
    });
    return Response.json({
      success: true,
      data: { status: "PUBLISH_COMPLETE", publicaly_available_post_id: ["7548876543210987654"] },
    });
  };
  await client.getTikTokReadiness("tenant-a", "connection-a");
  await client.getTikTokProfile("tenant-a", "connection-a");
  await client.getTikTokCreatorInfo("tenant-a", "connection-a");
  const status = await client.getTikTokPostStatus("tenant-a", "connection-a", "publish-a");
  assert.equal(status.publicaly_available_post_id?.[0], "7548876543210987654");
  assert.ok(
    requests.every((request) =>
      request.url.startsWith("http://livento.test/api/v1/workspaces/tenant-a/platforms/tiktok/"),
    ),
  );
  assert.ok(requests[0].url.endsWith("/readiness?connection_id=connection-a"));
  assert.ok(requests[1].url.endsWith("/connections/connection-a/profile"));
  assert.ok(requests[2].url.endsWith("/connections/connection-a/creator-info"));
  assert.equal(requests[3].method, "POST");
  assert.deepEqual(requests[3].body, { publish_id: "publish-a" });
  assert.equal(storageWrites, 0);
});

test("TikTok only requests posting scope when the user explicitly enables publishing", async () => {
  const bodies: { scopes: string[] }[] = [];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(String(options?.body)));
    return Response.json({ authorization_url: "https://www.tiktok.com/v2/auth/authorize/" });
  };
  await client.buildTikTokAuthorizationURL("tenant-a");
  await client.buildTikTokAuthorizationURL("tenant-a", undefined, [
    "user.info.basic",
    "video.publish",
  ]);
  assert.deepEqual(
    bodies.map((body) => body.scopes),
    [["user.info.basic"], ["user.info.basic", "video.publish"]],
  );
});

test("TikTok history paginates inside the account and forwards the durable request key", async () => {
  const requests: { url: string; body: unknown }[] = [];
  globalThis.fetch = async (url, options) => {
    requests.push({
      url: String(url),
      body: options?.body ? JSON.parse(String(options.body)) : null,
    });
    return Response.json({ success: true, data: { items: [], publish_id: "receipt" } });
  };
  await client.getTikTokPublications("tenant-a", "connection-a", "cursor/a");
  await client.createTikTokVideoPost("tenant-a", "connection-a", {
    request_id: "85715fa2-31b1-4eaf-9427-94421a2e669e",
    post_info: {
      title: "video",
      privacy_level: "SELF_ONLY",
      disable_comment: true,
      disable_duet: true,
      disable_stitch: true,
      brand_content_toggle: false,
      brand_organic_toggle: false,
      is_aigc: true,
    },
    source_info: { source: "PULL_FROM_URL", video_url: "https://media.example/video.mp4" },
  });
  assert.ok(requests[0].url.endsWith("/connections/connection-a/posts?cursor=cursor%2Fa"));
  assert.equal(
    (requests[1].body as { request_id: string }).request_id,
    "85715fa2-31b1-4eaf-9427-94421a2e669e",
  );
});

test("TikTok Display preserves cursor/IDs and reads within the selected workspace", async () => {
  const calls: { url: string; body: unknown }[] = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: options?.body ? JSON.parse(String(options.body)) : null });
    return Response.json({
      success: true,
      data: {
        videos: [{ id: "7548876543210987654", view_count: "9007199254740993" }],
        has_more: false,
      },
    });
  };
  const page = await client.listTikTokVideos("tenant-a", "connection-a", "9007199254740993");
  await client.queryTikTokVideos("tenant-a", "connection-a", [page.videos[0].id]);
  assert.equal(page.videos[0].view_count, "9007199254740993");
  assert.ok(
    calls[0].url.endsWith(
      "/workspaces/tenant-a/platforms/tiktok/connections/connection-a/videos?cursor=9007199254740993",
    ),
  );
  assert.deepEqual(calls[1].body, { video_ids: ["7548876543210987654"] });
  assert.equal(storageWrites, 0);
});
test("TikTok video display keeps unknown counters, checks URLs and preserves grants", () => {
  assert.equal(displayVideoCount(undefined), "Chưa có dữ liệu");
  assert.equal(displayVideoCount("0"), "0");
  assert.equal(displayVideoCount("9007199254740993"), "9.007.199.254.740.993");
  assert.equal(
    safeTikTokURL("https://www.tiktok.com/@shop/video/123", "share"),
    "https://www.tiktok.com/@shop/video/123",
  );
  for (const url of [
    "javascript:alert(1)",
    "https://www.tiktok.com.evil.example/a",
    "https://user:pass@www.tiktok.com/a",
    "http://www.tiktok.com/a",
  ])
    assert.equal(safeTikTokURL(url, "share"), undefined);
  assert.ok(safeTikTokURL("https://p16-sign.tiktokcdn-us.com/cover.jpg", "cover"));
  assert.deepEqual(tikTokPermissionScopes(["user.info.basic", "video.publish"], "video.list"), [
    "user.info.basic",
    "video.publish",
    "video.list",
  ]);
});

test("a runtime-named bind receipt becomes ready once stored under the session it was requested for", () => {
  const preparation = {
    id: "script-set-1",
    product_ids: ["P001"],
    items: { P001: { state: "APPROVED", approved_version_id: "version-1" } },
  } as unknown as MerchantPreparation;
  const receipt = {
    ok: true,
    session_id: "rt_runtime_own_id",
    binding: {
      script_set_id: "script-set-1",
      products: [
        { product_id: "P001", approved_version_id: "version-1", spoken_text: "Đã duyệt." },
      ],
    },
  };
  assert.equal(isMerchantPreparationReady(preparation, receipt, "session-a"), false);
  assert.equal(
    isMerchantPreparationReady(preparation, receiptForSession(receipt, "session-a"), "session-a"),
    true,
  );
});
