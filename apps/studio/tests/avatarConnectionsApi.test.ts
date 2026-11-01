// Bundled by tools/test-api-client.mjs (npm run test:api): covers the modules that import others.
import assert from "node:assert/strict";
import { test } from "node:test";
import fx from "./fixtures/avatarConnections/contract.json";
import { createAvatarConnectionsApi } from "../src/api/avatarConnections";
import { typedErrorMessage } from "../src/api/helpers";
import {
  avatarBody,
  emptyAvatarForm,
  parseConnectionList,
  prepareCreate,
} from "../src/features/avatar-connections/adapter";
import {
  avatarErrorMessage,
  SESSION_AND_FEATURE_CODES,
} from "../src/features/avatar-connections/messages";
import { avatarCreditMessage } from "../src/features/studio-actions/avatarCreditMessage";

const KEY = "sk_live_SECRET_0123456789";
const providers = parseConnectionList(fx.list).providers;
const goodForm = () => ({
  provider: "simli" as const,
  label: "  Simli của shop  ",
  apiKey: KEY,
  accepted: true,
});

test("session start: the AVATAR_* codes reach the user through the shared error table and notice", () => {
  for (const code of [
    "AVATAR_KEY_INVALID",
    "AVATAR_OUT_OF_CREDIT",
    "AVATAR_NOT_FOUND",
    "AVATAR_PROVIDER_UNAVAILABLE",
    "AVATAR_CONCURRENCY_LIMIT",
    "AVATAR_CONNECTION_UNAVAILABLE",
  ]) {
    assert.equal(typedErrorMessage(code), SESSION_AND_FEATURE_CODES[code]);
    assert.equal(
      avatarCreditMessage(`runtime start failed: ${code}`),
      SESSION_AND_FEATURE_CODES[code],
    );
  }
  assert.equal(avatarCreditMessage("AVATAR_SOMETHING_ELSE"), null);
  assert.match(avatarCreditMessage("LEMONSLICE_CREDIT_EXHAUSTED") ?? "", /LemonSlice/); // unchanged
});

test("flag off: every API method refuses before the transport (no network call)", async () => {
  const calls: unknown[] = [];
  const transport = { request: (...a: unknown[]) => (calls.push(a), Promise.resolve({})) };
  const api = createAvatarConnectionsApi(transport as never); // flag off: no Vite env in the bundle
  const attempts = [
    api.getAvatarConnections("t"),
    api.createAvatarConnection("t", {
      provider: "simli",
      label: "x",
      api_key: KEY,
      accept_terms: true,
    }),
    api.checkAvatarConnection("t", "c"),
    api.deleteAvatarConnection("t", "c"),
    api.getByokAvatars("t"),
    api.createByokAvatar("t", avatarBody({ ...emptyAvatarForm(), connectionID: "c" })),
    api.patchByokAvatar("t", "a", { connection_id: "c" }),
    api.deleteByokAvatar("t", "a"),
  ];
  for (const attempt of attempts)
    await assert.rejects(attempt, { code: "BYOK_AVATAR_DISABLED", status: 404 });
  assert.equal(calls.length, 0);
});

test("the key leaves state before the request and exists only in the single POST body", async () => {
  const prepared = prepareCreate(goodForm(), providers);
  assert.ok(prepared.ok);
  if (!prepared.ok) return;
  // state after submit (success or failure): the key is already gone
  assert.equal(prepared.rest.apiKey, "");
  assert.ok(!JSON.stringify(prepared.rest).includes(KEY));
  assert.equal(prepared.body.label, "Simli của shop");
  assert.equal(prepared.body.accept_terms, true);

  const calls: Array<{ path: string; options: Record<string, unknown> }> = [];
  let outcome: "ok" | "fail" = "ok";
  const transport = {
    request: (path: string, options: Record<string, unknown>) => {
      calls.push({ path, options });
      return outcome === "ok"
        ? Promise.resolve(fx.list.connections[0])
        : Promise.reject(
            Object.assign(new Error(`echo ${KEY}`), { status: 400, code: "VALIDATION_FAILED" }),
          );
    },
  };
  const api = createAvatarConnectionsApi(transport as never, () => true);
  await api.createAvatarConnection("t1", prepared.body);
  outcome = "fail";
  let shown = "";
  await api
    .createAvatarConnection("t1", prepared.body)
    .catch((e) => (shown = avatarErrorMessage(e)));
  assert.ok(shown && !shown.includes(KEY)); // the message shown to the user never carries it
  assert.equal(calls.length, 2);
  for (const c of calls) {
    assert.equal(c.path, "/workspaces/t1/ai-runtime/avatar-connections"); // not in the URL
    assert.equal(c.options.method, "POST");
    assert.equal(c.options.fallbackOnError, false); // no demo path that could log the body
    const { body, ...rest } = c.options as { body: Record<string, unknown> };
    assert.equal(body.api_key, KEY);
    assert.ok(!JSON.stringify(rest).includes(KEY));
  }
  // an invalid form never produces a body
  assert.equal(prepareCreate({ ...goodForm(), accepted: false }, providers).ok, false);
});

test("API routes follow the contract (paths, methods, parsed answers)", async () => {
  const seen: string[] = [];
  const answers: Record<string, unknown> = {
    "GET /workspaces/t%2F1/ai-runtime/avatar-connections": fx.list,
    "POST /workspaces/t%2F1/ai-runtime/avatar-connections/c%201/check": fx.check,
    "DELETE /workspaces/t%2F1/ai-runtime/avatar-connections/c%201": fx.deleted,
    "GET /workspaces/t%2F1/ai-runtime/byok-avatars": { avatars: [fx.avatar] },
    "PATCH /workspaces/t%2F1/ai-runtime/byok-avatars/a%201": fx.avatar,
    "DELETE /workspaces/t%2F1/ai-runtime/byok-avatars/a%201": { id: "a", retired: true },
  };
  const transport = {
    request: (path: string, o: { method?: string }) => {
      const k = `${o.method ?? "GET"} ${path}`;
      seen.push(k);
      return Promise.resolve(answers[k]);
    },
  };
  const api = createAvatarConnectionsApi(transport as never, () => true);
  assert.equal((await api.getAvatarConnections("t/1")).connections.length, 2);
  assert.equal((await api.checkAvatarConnection("t/1", "c 1")).status, "valid");
  assert.equal((await api.deleteAvatarConnection("t/1", "c 1")).deleted, true);
  assert.equal((await api.getByokAvatars("t/1")).length, 1);
  assert.equal((await api.patchByokAvatar("t/1", "a 1", { connection_id: "c" })).slug, "co-lan");
  assert.equal((await api.deleteByokAvatar("t/1", "a 1")).retired, true);
  assert.equal(seen.length, 6);
  // a malformed answer is an error, never fake data
  const broken = createAvatarConnectionsApi(
    { request: () => Promise.resolve({ nope: 1 }) } as never,
    () => true,
  );
  await assert.rejects(broken.getAvatarConnections("t"), { code: "BAD_SHAPE" });
});
