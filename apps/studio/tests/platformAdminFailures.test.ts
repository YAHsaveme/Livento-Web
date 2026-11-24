import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  adminFailureOf,
  adminFailureSentence,
  adminFailureText,
  safeRequestId,
} from "../src/features/platform-admin/adminFailure.ts";
import { PlatformReadError, readAdminRevenue } from "../src/features/platform-admin/client.ts";
import { createAdminRequestCoordinator } from "../src/features/platform-admin/useAdminQuery.ts";
import type { AdminQueryState } from "../src/features/platform-admin/useAdminQuery.ts";
import { buildOverviewModel } from "../src/features/platform-admin/views/overviewModel.ts";

// "Tạm thời chưa thể xác minh doanh thu" used to be shown for every failure that was not a 401, 403
// or 404: a rejected request (400), a response the page could not read, a lost connection and a
// server error all looked the same. These tests keep the causes apart, show only what is safe
// (status, a sanitised request id) and never a raw response, token or address.

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function jwt() {
  return `header.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url")}.signature`;
}
const query = {
  from: "2026-10-05T00:00:00.000Z",
  to: "2026-10-06T00:00:00.000Z",
  bucket: "day" as const,
  limit: 25,
  offset: 0,
};

// Causes -----------------------------------------------------------------------------------------

test("a lost connection is a network failure", () => {
  assert.equal(adminFailureOf(new TypeError("Failed to fetch")).cause, "network");
});

test("a TypeError from reading an answer is not a lost connection", () => {
  assert.equal(
    adminFailureOf(new TypeError("Cannot read properties of undefined (reading 'items')")).cause,
    "schema",
  );
  for (const message of ["NetworkError when attempting to fetch resource.", "Load failed"])
    assert.equal(adminFailureOf(new TypeError(message)).cause, "network", message);
});

test("a 5xx answer is a server failure and keeps its status", () => {
  const failure = adminFailureOf(new PlatformReadError(503));
  assert.equal(failure.cause, "server");
  assert.equal(failure.status, 503);
});

test("a 400 or 422 answer is a rejected request, not an outage", () => {
  assert.equal(adminFailureOf(new PlatformReadError(400)).cause, "rejected");
  assert.equal(adminFailureOf(new PlatformReadError(422)).cause, "rejected");
});

test("a 429 answer is a busy server", () => {
  assert.equal(adminFailureOf(new PlatformReadError(429)).cause, "busy");
});

test("an answer the page cannot read is a schema failure", () => {
  assert.equal(adminFailureOf(new Error("MISMATCHED_RESPONSE_SCOPE")).cause, "schema");
  assert.equal(adminFailureOf(new SyntaxError("Unexpected token <")).cause, "schema");
  assert.equal(adminFailureOf(new Error("anything the parser says")).cause, "schema");
});

test("a request the page refused to build is an invalid request", () => {
  assert.equal(adminFailureOf(new Error("INVALID_QUERY")).cause, "invalid_request");
});

test("anything that is not an error is unknown", () => {
  assert.equal(adminFailureOf("boom").cause, "unknown");
  assert.equal(adminFailureOf(undefined).cause, "unknown");
});

// Request id -------------------------------------------------------------------------------------

test("a plain request id is kept and anything else is dropped", () => {
  assert.equal(safeRequestId("req-0a1b2c3d4e"), "req-0a1b2c3d4e");
  assert.equal(
    safeRequestId("8f14e45f-ceea-467a-9575-8b4d8e1f2c3a"),
    "8f14e45f-ceea-467a-9575-8b4d8e1f2c3a",
  );
  for (const unsafe of [
    "ab",
    "x".repeat(65),
    "has space 123456",
    "owner@example.com",
    "<script>alert(1)</script>",
    "Bearer abc.def.ghi",
    "",
    42,
    null,
  ])
    assert.equal(safeRequestId(unsafe), undefined, String(unsafe));
});

test("a failure carries the status and the safe request id of a refused read", () => {
  const failure = adminFailureOf(new PlatformReadError(500, "", "req-0a1b2c3d4e"));
  assert.deepEqual(failure, { cause: "server", status: 500, requestId: "req-0a1b2c3d4e" });
});

// Words ------------------------------------------------------------------------------------------

const causes = [
  "network",
  "busy",
  "server",
  "rejected",
  "schema",
  "invalid_request",
  "unknown",
] as const;

test("every cause has its own Vietnamese explanation that says it is not a zero", () => {
  const seen = new Set<string>();
  for (const cause of causes) {
    const { detail } = adminFailureText({ cause }, "doanh thu");
    assert.match(
      detail,
      /[ạảãàáâấầẩẫậăắằẳẵặẹẻẽèéêếềểễệỉĩịọỏõòóôốồổỗộơớờởỡợụủũùúưứừửữựỳỵỷỹđ]/i,
      cause,
    );
    assert.match(detail, /doanh thu/, cause);
    seen.add(detail);
  }
  assert.equal(seen.size, causes.length, "no two causes share a text");
});

test("the status and the request id are shown to the operator", () => {
  const { detail } = adminFailureText(
    { cause: "server", status: 502, requestId: "req-0a1b2c3d4e" },
    "doanh thu",
  );
  assert.match(detail, /HTTP 502/);
  assert.match(detail, /Mã yêu cầu: req-0a1b2c3d4e/);
});

test("without a status or request id none is invented", () => {
  const { detail } = adminFailureText({ cause: "network" }, "doanh thu");
  assert.doesNotMatch(detail, /HTTP|Mã yêu cầu/);
});

test("a failure with no details keeps the sentence the page always had", () => {
  assert.equal(
    adminFailureSentence(undefined, "doanh thu"),
    "Tạm thời chưa thể xác minh doanh thu.",
  );
});

// What the page reads from a refused answer ------------------------------------------------------

test("a refused read keeps the status and a request id from the header", async () => {
  globalThis.fetch = (async () =>
    new Response("{}", {
      status: 500,
      headers: { "X-Request-Id": "req-0a1b2c3d4e" },
    })) as typeof fetch;
  await assert.rejects(
    readAdminRevenue(jwt(), query, new AbortController().signal),
    (error: unknown) =>
      error instanceof PlatformReadError &&
      error.status === 500 &&
      error.requestId === "req-0a1b2c3d4e",
  );
});

test("a refused read takes the request id of the error envelope when there is no header", async () => {
  globalThis.fetch = (async () =>
    Response.json(
      {
        success: false,
        error: { code: "INTERNAL_ERROR", message: "secret internals" },
        request_id: "req-9f8e7d6c5b",
      },
      { status: 500 },
    )) as typeof fetch;
  await assert.rejects(
    readAdminRevenue(jwt(), query, new AbortController().signal),
    (error: unknown) =>
      error instanceof PlatformReadError &&
      error.requestId === "req-9f8e7d6c5b" &&
      !JSON.stringify(error).includes("secret internals"),
  );
});

test("an unsafe request id in a refused answer is dropped, not shown", async () => {
  globalThis.fetch = (async () =>
    new Response("{}", {
      status: 500,
      headers: { "X-Request-Id": "owner@example.com" },
    })) as typeof fetch;
  await assert.rejects(
    readAdminRevenue(jwt(), query, new AbortController().signal),
    (error: unknown) => error instanceof PlatformReadError && error.requestId === undefined,
  );
});

test("a body that is not JSON does not hide the status", async () => {
  globalThis.fetch = (async () =>
    new Response("<html>bad gateway</html>", { status: 502 })) as typeof fetch;
  await assert.rejects(
    readAdminRevenue(jwt(), query, new AbortController().signal),
    (error: unknown) => error instanceof PlatformReadError && error.status === 502,
  );
});

// The state the page keeps -----------------------------------------------------------------------

test("the request coordinator keeps the failure details in the unavailable state", async () => {
  const states: AdminQueryState<string>[] = [];
  const coordinator = createAdminRequestCoordinator<string>((state) => states.push(state));
  coordinator.run("k", async () => {
    throw new PlatformReadError(500, "", "req-0a1b2c3d4e");
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const last = states.at(-1);
  assert.equal(last?.kind, "unavailable");
  assert.deepEqual(last?.kind === "unavailable" ? last.failure : null, {
    cause: "server",
    status: 500,
    requestId: "req-0a1b2c3d4e",
  });
});

test("401, 403 and 404 keep their own states and carry no failure", async () => {
  for (const [status, kind] of [
    [401, "forbidden"],
    [403, "forbidden"],
    [404, "disabled"],
  ] as const) {
    const states: AdminQueryState<string>[] = [];
    const coordinator = createAdminRequestCoordinator<string>((state) => states.push(state));
    coordinator.run("k", async () => {
      throw new PlatformReadError(status);
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(states.at(-1)?.kind, kind, String(status));
    assert.equal("failure" in (states.at(-1) ?? {}), false);
  }
});

test("running the read again after a failure ends in data (the retry works)", async () => {
  const states: AdminQueryState<string>[] = [];
  const coordinator = createAdminRequestCoordinator<string>((state) => states.push(state));
  coordinator.run("k", async () => {
    throw new TypeError("Failed to fetch");
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(states.at(-1)?.kind, "unavailable");
  coordinator.run("k", async () => "data");
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(states.at(-1)?.kind, "ready");
});

// The overview says why ------------------------------------------------------------------------

function overviewWith(revenue: AdminQueryState<never>) {
  const loading = { key: "k", kind: "loading" } as const;
  return buildOverviewModel({
    revenue,
    overview: loading,
    web: loading,
    studio: loading,
    realtime: loading,
    feedback: loading,
    livestreamNow: { availability: "loading", value: null },
    operations: null,
  } as never);
}

test("the overview names the cause of a revenue failure and not only that it is unavailable", () => {
  const network = overviewWith({ key: "k", kind: "unavailable", failure: { cause: "network" } });
  const server = overviewWith({
    key: "k",
    kind: "unavailable",
    failure: { cause: "server", status: 500, requestId: "req-0a1b2c3d4e" },
  });
  const revenueNotice = (model: { notices: string[] }) =>
    model.notices.find((n) => /doanh thu/.test(n));
  assert.match(revenueNotice(network) ?? "", /mạng|kết nối/i);
  assert.match(revenueNotice(server) ?? "", /HTTP 500/);
  assert.match(revenueNotice(server) ?? "", /req-0a1b2c3d4e/);
  assert.notEqual(revenueNotice(network), revenueNotice(server));
});

test("without a failure the overview keeps its old sentence, and the card is not a zero", () => {
  const model = overviewWith({ key: "k", kind: "unavailable" });
  assert.ok(model.notices.includes("Tạm thời chưa thể xác minh doanh thu."));
  const card = model.cards.find((c) => c.id === "paid_revenue");
  assert.equal(card?.availability, "unavailable");
  assert.equal(card?.value, null);
});
