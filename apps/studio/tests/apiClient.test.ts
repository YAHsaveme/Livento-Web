import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { LiventoApi, ApiError } from "../src/api";
import { defaultOperation, resolveSchema } from "../src/features/runtime-operations/contracts";
import { readProgress } from "../src/features/runtime-operations/client";
import "./studioActions.test";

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
