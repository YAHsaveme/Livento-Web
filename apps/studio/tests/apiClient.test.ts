import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { LiventoApi, ApiError } from "../src/api";
import { defaultOperation, resolveSchema } from "../src/features/runtime-operations/contracts";
import { readProgress } from "../src/features/runtime-operations/client";
import {
  isMerchantPreparationReady,
  receiptForSession,
  restoredPreparationBinding,
} from "../src/features/studio-actions/merchantPreparationReadiness";
import type { MerchantPreparation } from "../src/types";
import { saveScriptDrafts } from "../src/features/studio-actions/draftSave";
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

test("rename host PUT sends only name/description and preserves returned profile fields", async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(
      String(url),
      "http://livento.test/api/v1/workspaces/tenant-test/ai-hosts/host-test",
    );
    assert.equal(options?.method, "PUT");
    assert.deepEqual(JSON.parse(String(options?.body)), { name: "Trúc Mai", description: "" });
    return Response.json({
      id: "host-test",
      tenant_id: "tenant-test",
      name: "Trúc Mai",
      description: "",
      avatar_url: "avatar.png",
      status: "active",
    });
  };
  const result = await client.updateAIHost("tenant-test", "host-test", "Trúc Mai", "");
  assert.equal(result.name, "Trúc Mai");
  assert.equal((result as unknown as { avatar_url: string }).avatar_url, "avatar.png");
  assert.equal((result as unknown as { status: string }).status, "active");
});

test("rename host propagates 4xx and 5xx failures for inline feedback", async () => {
  for (const status of [400, 403, 500, 503]) {
    globalThis.fetch = async () => Response.json({ error: "private backend detail" }, { status });
    await assert.rejects(
      client.updateAIHost("tenant-test", "host-test", "Trúc Mai", "Mô tả"),
      (error: unknown) => error instanceof ApiError && error.status === status,
    );
  }
});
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

test("parallel expiring requests share one refresh even when a second rotation would return 401", async () => {
  const expiring = `header.${Buffer.from(JSON.stringify({ sub: "user-test", exp: Math.floor(Date.now() / 1000) + 5 })).toString("base64url")}.signature`;
  client.setTokens({ access_token: expiring, expires_in: 5 });
  let refreshes = 0;
  let redirects = 0;
  window.location.assign = () => {
    redirects++;
  };
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith("/auth/refresh")) {
      refreshes++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return refreshes === 1
        ? Response.json({ access_token: token, expires_in: 3600 })
        : new Response(null, { status: 401 });
    }
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}`);
    return Response.json({ ok: true });
  };
  const otherClient = new LiventoApi(client.baseURL);
  await Promise.all([client.request("/one", {}), otherClient.request("/two", {})]);
  assert.equal(refreshes, 1);
  assert.equal(redirects, 0);
});

test("a stale refresh 401 cannot clear tokens issued while it was in flight", async () => {
  let respond!: (response: Response) => void;
  globalThis.fetch = () =>
    new Promise((resolve) => {
      respond = resolve;
    });
  const refreshing = client.refreshSession();
  client.setTokens({ access_token: `${token}-new`, expires_in: 3600 });
  respond(new Response(null, { status: 401 }));
  assert.equal(await refreshing, true);
  assert.equal(client.token, `${token}-new`);
});

test("expiry keeps the open Studio session; explicit logout removes it", async () => {
  const removed: string[] = [];
  window.sessionStorage.removeItem = (key) => {
    removed.push(key);
  };
  globalThis.fetch = async () => new Response(null, { status: 401 });
  assert.equal(await client.refreshSession(), false);
  assert.equal(removed.includes("livento.studio.open-session"), false);
  client.clearTokens();
  assert.equal(removed.includes("livento.studio.open-session"), true);
});

test("logout fences an in-flight successful refresh", async () => {
  let respond!: (response: Response) => void;
  globalThis.fetch = () =>
    new Promise((resolve) => {
      respond = resolve;
    });
  const refreshing = client.refreshSession();
  client.clearTokens();
  respond(Response.json({ access_token: token, expires_in: 3600 }));
  assert.equal(await refreshing, false);
  assert.equal(client.token, "");
});

test("refresh network/5xx failures preserve credentials and do not force logout", async () => {
  let redirects = 0;
  window.location.assign = () => {
    redirects++;
  };
  for (const failure of [
    async () => {
      throw new Error("offline");
    },
    async () => new Response(null, { status: 503 }),
  ]) {
    globalThis.fetch = failure;
    await assert.rejects(
      client.refreshSession(),
      (error: ApiError) => error.code === "SESSION_REFRESH_UNAVAILABLE",
    );
    assert.equal(client.token, token);
  }
  assert.equal(redirects, 0);
});

test("a late protected-request 401 retries with the already refreshed token", async () => {
  let respond!: (response: Response) => void;
  let protectedCalls = 0;
  let refreshes = 0;
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith("/auth/refresh")) {
      refreshes++;
      return Response.json({ access_token: `${token}-new`, expires_in: 3600 });
    }
    protectedCalls++;
    if (protectedCalls === 1)
      return new Promise((resolve) => {
        respond = resolve;
      });
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${token}-new`);
    return Response.json({ ok: true });
  };
  const request = client.request("/delayed", {});
  assert.equal(await client.refreshSession(), true);
  respond(new Response(null, { status: 401 }));
  assert.deepEqual(await request, { ok: true });
  assert.equal(refreshes, 1);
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
  preparation.items.P001.current_version = {
    id: "version-1",
    display_text: "Đã duyệt.",
    spoken_text: "Đã duyệt.",
  };
  const runtime: any = {
    status: "active",
    stream_session_id: "session-a",
    ai_session_id: "rt-a",
    metadata: {
      execution_generation: "gen-a",
      merchant_binding: {
        generation: "gen-a",
        runtime_session_id: "rt-a",
        script_set_id: preparation.id,
        approved_versions: { P001: "version-1" },
      },
    },
  };
  assert.deepEqual(restoredPreparationBinding(runtime, preparation, "session-a"), exact);
  assert.equal(restoredPreparationBinding(runtime, preparation, "session-b"), null);
  assert.equal(
    restoredPreparationBinding({ ...runtime, ai_session_id: "rt-b" }, preparation, "session-a"),
    null,
  );
  assert.equal(
    restoredPreparationBinding(
      { ...runtime, metadata: { ...runtime.metadata, execution_generation: "gen-b" } },
      preparation,
      "session-a",
    ),
    null,
  );
  assert.equal(
    restoredPreparationBinding(runtime, { ...preparation, id: "other-set" }, "session-a"),
    null,
  );
  assert.equal(
    restoredPreparationBinding(
      runtime,
      { ...preparation, items: { P001: { ...preparation.items.P001, approved_version_id: "v2" } } },
      "session-a",
    ),
    null,
  );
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

test("structured script save sends one product with only version and parts", async () => {
  let seen: { url: string; method?: string; body: unknown } | undefined;
  globalThis.fetch = async (url, options) => {
    seen = { url: String(url), method: options?.method, body: JSON.parse(String(options?.body)) };
    return Response.json({ id: "prep" });
  };
  await client.saveMerchantPreparationParts("tenant-test", "session-1", "product-1", {
    expected_version_id: "version:abc",
    idempotency_key: "key-1",
    parts: [
      { display_text: "phần mới" },
      { part_id: "part:a", segment_id: "segment:a", display_text: "đã có" },
    ],
  });
  assert.match(seen!.url, /merchant-preparation\/drafts$/);
  assert.equal(seen!.method, "PUT");
  // Exactly one draft; no whole text, spoken text or revision.
  assert.deepEqual(seen!.body, {
    drafts: [
      {
        product_id: "product-1",
        expected_version_id: "version:abc",
        parts: [
          { display_text: "phần mới" },
          { part_id: "part:a", segment_id: "segment:a", display_text: "đã có" },
        ],
        idempotency_key: "key-1",
      },
    ],
  });
});

test("whole-text draft save never carries structured fields", async () => {
  let body: { drafts: unknown[] } | undefined;
  globalThis.fetch = async (_url, options) => {
    body = JSON.parse(String(options?.body));
    return Response.json({ id: "prep" });
  };
  await client.saveMerchantPreparationDrafts("tenant-test", "session-1", [
    {
      product_id: "p",
      display_text: "Văn bản",
      expected_version_id: "version:abc",
      parts: [{ display_text: "x" }],
    } as never,
  ]);
  assert.deepEqual(body, { drafts: [{ product_id: "p", display_text: "Văn bản" }] });
});

test("regenerate sends intent only when the owner chose one", async () => {
  const bodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(String(options?.body)));
    return Response.json({ workflow_id: "w" });
  };
  await client.regenerateMerchantPart("tenant-test", "s", "p", 3, "version:abc", "k1");
  await client.regenerateMerchantPart(
    "tenant-test",
    "s",
    "p",
    3,
    "version:abc",
    "k2",
    "recap",
    "part:a",
  );
  assert.equal("intent" in bodies[0], false);
  assert.equal("part_id" in bodies[0], false);
  assert.equal(bodies[1].intent, "recap");
  assert.equal(bodies[1].part_id, "part:a");
});

test("script save with the flag on sends one structured draft per product, flag off sends text", async () => {
  const bodies: Array<{ drafts: Array<Record<string, unknown>> }> = [];
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(String(options?.body)));
    return Response.json({ id: "prep" });
  };
  const drafts = [
    {
      product_id: "p1",
      display_text: "Cả bài",
      expected_version_id: "script_version:aa11bb22",
      parts: [{ part_id: "part:aa11bb22", segment_id: "segment:aa11bb22", display_text: "A" }],
    },
    {
      product_id: "p2",
      display_text: "Cả bài 2",
      expected_version_id: "script_version:cc33dd44",
      parts: [{ display_text: "B mới" }],
    },
  ];
  let n = 0;
  await saveScriptDrafts(client, "tenant-test", "s", drafts, true, () => `key-${++n}`);
  assert.equal(bodies.length, 2, "one request per product");
  assert.deepEqual(bodies[0], {
    drafts: [
      {
        product_id: "p1",
        expected_version_id: "script_version:aa11bb22",
        parts: [{ part_id: "part:aa11bb22", segment_id: "segment:aa11bb22", display_text: "A" }],
        idempotency_key: "key-1",
      },
    ],
  });
  for (const body of bodies) {
    assert.equal(body.drafts.length, 1);
    for (const field of ["display_text", "spoken_text", "revision"])
      assert.equal(field in body.drafts[0], false, field + " is never mixed in");
  }
  bodies.length = 0;
  await saveScriptDrafts(client, "tenant-test", "s", drafts, false);
  assert.equal(bodies.length, 1);
  assert.deepEqual(
    bodies[0].drafts.map((draft) => [draft.product_id, draft.display_text, "parts" in draft]),
    [
      ["p1", "Cả bài", false],
      ["p2", "Cả bài 2", false],
    ],
  );
  // Flag on, but a draft has no parts: the whole-text save is used for everything.
  bodies.length = 0;
  await saveScriptDrafts(
    client,
    "tenant-test",
    "s",
    [drafts[0], { ...drafts[1], parts: [] }],
    true,
  );
  assert.equal(bodies.length, 1);
  assert.equal("parts" in bodies[0].drafts[0], false);
});

test("saving several products applies each one that landed and names the one that failed", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls === 1
      ? Response.json({ id: "prep-after-A" })
      : Response.json({ code: "SCRIPT_STALE_REVISION", error: "stale_revision" }, { status: 409 });
  };
  const draft = (id: string, name: string) => ({
    product_id: id,
    product_name: name,
    display_text: "x",
    expected_version_id: "script_version:aa11bb22",
    parts: [{ display_text: "x" }],
  });
  const applied: string[] = [];
  await assert.rejects(
    saveScriptDrafts(
      client,
      "tenant-test",
      "s",
      [draft("a", "Áo denim"), draft("b", "Quần kaki")],
      true,
      undefined,
      (preparation) => applied.push(preparation.id),
    ),
    (error: unknown) =>
      error instanceof Error && error.message === "Đã lưu Áo denim; Quần kaki chưa lưu được.",
  );
  assert.deepEqual(applied, ["prep-after-A"], "A is applied before B fails");
  // When the first product itself fails nothing was saved: the original error is kept.
  calls = 1;
  await assert.rejects(
    saveScriptDrafts(client, "tenant-test", "s", [draft("a", "Áo denim")], true),
    (error: unknown) => error instanceof ApiError && error.status === 409,
  );
});

test("a part with only a segment id is sent without a part id", async () => {
  let body: { drafts: Array<{ parts: unknown[] }> } | undefined;
  globalThis.fetch = async (_url, options) => {
    body = JSON.parse(String(options?.body));
    return Response.json({ id: "prep" });
  };
  await client.saveMerchantPreparationParts("tenant-test", "s", "p", {
    expected_version_id: "script_version:aa11bb22",
    idempotency_key: "k",
    parts: [{ segment_id: "segment:aa11bb22", display_text: "Cũ" }],
  });
  assert.deepEqual(body!.drafts[0].parts, [{ segment_id: "segment:aa11bb22", display_text: "Cũ" }]);
});

function pendingStore() {
  const map = new Map<string, { fingerprint: string; key: string }>();
  return {
    get: (name: string) => map.get(name),
    set: (name: string, value: { fingerprint: string; key: string }) => void map.set(name, value),
    delete: (name: string) => void map.delete(name),
    size: () => map.size,
  };
}

// A Runtime that replays a key it already committed (idempotent) and refuses an old version.
function fakeRuntime(dropAfterCommit: Set<string>) {
  const versions = new Map<string, string>();
  const receipts = new Map<string, string>();
  const requests: Array<{ product: string; key: string; version: string }> = [];
  globalThis.fetch = async (_url, options) => {
    const draft = JSON.parse(String(options?.body)).drafts[0];
    requests.push({
      product: draft.product_id,
      key: draft.idempotency_key,
      version: draft.expected_version_id,
    });
    const replay = receipts.get(draft.idempotency_key);
    if (replay) return Response.json({ id: replay, idempotent: true });
    const current = versions.get(draft.product_id) ?? "script_version:aa11bb22";
    if (draft.expected_version_id !== current)
      return Response.json({ code: "SCRIPT_STALE_REVISION" }, { status: 409 });
    const next = `script_version:${draft.product_id}${requests.length}`;
    versions.set(draft.product_id, next);
    receipts.set(draft.idempotency_key, `prep-${draft.product_id}`);
    if (dropAfterCommit.delete(draft.product_id)) throw new TypeError("network lost");
    return Response.json({ id: `prep-${draft.product_id}` });
  };
  return requests;
}

const pendingDraft = (id: string, text = "x") => ({
  product_id: id,
  product_name: id,
  display_text: text,
  expected_version_id: "script_version:aa11bb22",
  parts: [{ display_text: text }],
});

test("a save whose answer was lost is retried with the same key and replays", async () => {
  const requests = fakeRuntime(new Set(["a"]));
  const store = pendingStore();
  let counter = 0;
  const key = () => `key-${++counter}`;
  const drafts = [pendingDraft("a")];
  await assert.rejects(saveScriptDrafts(client, "t", "s", drafts, true, key, undefined, store));
  const result = await saveScriptDrafts(client, "t", "s", drafts, true, key, undefined, store);
  assert.equal(result.id, "prep-a", "replayed, not a stale 409");
  assert.equal(requests[1].key, requests[0].key, "same key");
  assert.equal(requests[1].version, requests[0].version, "same version");
  assert.equal(store.size(), 0, "cleared once confirmed");
  // After a confirmed save the next one is a new request with a new key.
  await assert.rejects(
    saveScriptDrafts(client, "t", "s", drafts, true, key, undefined, store),
    (error: unknown) => error instanceof ApiError && error.status === 409,
  );
  assert.notEqual(requests[2].key, requests[0].key);
});

test("several products: a lost answer on one never blocks the next on retry", async () => {
  const requests = fakeRuntime(new Set(["a"]));
  const store = pendingStore();
  let counter = 0;
  const key = () => `key-${++counter}`;
  const drafts = [pendingDraft("a"), pendingDraft("b")];
  await assert.rejects(saveScriptDrafts(client, "t", "s", drafts, true, key, undefined, store));
  const applied: string[] = [];
  await saveScriptDrafts(client, "t", "s", drafts, true, key, (p) => applied.push(p.id), store);
  assert.deepEqual(applied, ["prep-a", "prep-b"]);
  assert.equal(requests[1].key, requests[0].key, "A is replayed with its own key");
  assert.deepEqual(
    requests.map((request) => request.product),
    ["a", "a", "b"],
  );
});

test("a changed request or a clear refusal gets a new key", async () => {
  const requests = fakeRuntime(new Set(["a"]));
  const store = pendingStore();
  let counter = 0;
  const key = () => `key-${++counter}`;
  await assert.rejects(
    saveScriptDrafts(client, "t", "s", [pendingDraft("a", "một")], true, key, undefined, store),
  );
  // The owner kept editing: not the same request any more.
  await assert.rejects(
    saveScriptDrafts(client, "t", "s", [pendingDraft("a", "hai")], true, key, undefined, store),
  );
  assert.notEqual(requests[1].key, requests[0].key);
  // 409 is a clear answer: nothing stays pending.
  assert.equal(store.size(), 0);
});
