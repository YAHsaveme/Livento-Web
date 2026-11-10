import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as client from "../src/features/platform-admin/client.ts";
import {
  AvatarApiError,
  avatarErrorMessage,
  avatarFieldErrorMessage,
  avatarOutcomeUncertain,
  avatarFormErrors,
  avatarStatusBody,
  avatarWriteBody,
  emptyAvatarForm,
  parseAvatar,
  parseAvatarDetail,
  parseAvatarEnvelope,
  parseAvatarList,
  safeThumbnailUrl,
  type AvatarForm,
} from "../src/features/platform-admin/avatarContracts.ts";
import { createAvatarWorkflow } from "../src/features/platform-admin/avatarWorkflow.ts";
import {
  createMockAvatarApi,
  mockAgentID,
  mockAvatarSeed,
  mockKnownOwner,
} from "../src/features/platform-admin/avatarMock.ts";
import {
  isGenericAgentName,
  parseLemonSliceAgent,
  quickAvatarForm,
  quickAvatarName,
  quickAvatarSlug,
} from "../src/features/platform-admin/avatarQuickAdd.ts";

const at = "2026-10-20T03:00:00.000Z";
const avatar = (patch: Record<string, unknown> = {}) => ({
  id: "a0000000-0000-4000-8000-000000000001",
  slug: "nhat-anh",
  display_name: "Nhật Anh",
  gender: "male",
  language: "vi",
  thumbnail_url: "https://assets.livento.test/a.png",
  kind: "lemonslice_agent",
  provider_ref: "agent_0123456789abcdef",
  suggested_voice_id: null,
  sample_line: "Xin chào",
  tier: "standard",
  status: "active",
  sort_order: 10,
  min_plan_code: null,
  owner_tenant_id: null,
  created_at: at,
  updated_at: at,
  ...patch,
});
const valid = (patch: Partial<AvatarForm> = {}): AvatarForm => ({
  ...emptyAvatarForm(),
  slug: "mai-linh",
  display_name: "Mai Linh",
  provider_ref: "agent_0123456789abcdef",
  sample_line: "Xin chào cả nhà",
  reason: "Thêm KOL mới",
  ...patch,
});
const token = () =>
  `h.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator",
      exp: Date.now() / 1000 + 600,
    }),
  ).toString("base64url")}.s`;
const source = (name: string) =>
  readFileSync(resolve(process.cwd(), "src/features/platform-admin", name), "utf8");

test("parser is strict and accepts only the real API shapes", () => {
  assert.equal(parseAvatar(avatar()).slug, "nhat-anh");
  assert.throws(() => parseAvatar(avatar({ extra: "x" })), /INVALID_AVATAR/);
  for (const patch of [
    { id: "not-a-uuid" },
    { slug: "Bad Slug" },
    { gender: "other" },
    { language: "fr" },
    { kind: "heygen" },
    { status: "deleted" },
    { tier: "gold" },
    { sort_order: 10000 },
    { sort_order: 1.5 },
    { provider_ref: "" },
    { updated_at: "yesterday" },
    { thumbnail_url: 5 },
  ])
    assert.throws(() => parseAvatar(avatar(patch)), /INVALID_AVATAR/, JSON.stringify(patch));
  assert.throws(() => parseAvatar(null));
  assert.throws(() => parseAvatarList({ avatars: [avatar(), avatar()] }), /INVALID_AVATAR_LIST/);
  assert.throws(() => parseAvatarList({ avatars: "x" }));
  assert.equal(parseAvatarList({ avatars: [avatar()] }).length, 1);
  assert.throws(() => parseAvatarEnvelope(avatar()));
  assert.equal(parseAvatarEnvelope({ avatar: avatar() }).id, avatar().id);
  assert.throws(() =>
    parseAvatarDetail({
      avatar: avatar(),
      history: [
        {
          id: 1,
          action: "drop",
          operator: "a",
          reason: "b",
          created_at: at,
          before: null,
          after: {},
        },
      ],
    }),
  );
});

test("thumbnail is only ever an https URL without credentials", () => {
  for (const slug of ["nhat-anh", "nu-mac-dinh"]) {
    const url = `https://studio.livento.id.vn/avatars/${slug}.jpg`;
    assert.equal(safeThumbnailUrl(url), url);
  }
  assert.equal(safeThumbnailUrl("https://x.test/a.png"), "https://x.test/a.png");
  for (const bad of [
    "http://cdn.example.test/a.png",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "//cdn.example.test/a.png",
    "https:/x.test/a.png",
    "https://user:pw@cdn.example.test/a.png",
    "https://@cdn.example.test/a.png",
    "https://cdn.example.test:443/a.png",
    "https://cdn.example.test/a.png#fragment",
    "https://" + "a".repeat(2100),
    "",
    null,
    42,
  ])
    assert.equal(safeThumbnailUrl(bad), null, String(bad));
});

test("form rules match the server rules", () => {
  assert.deepEqual(avatarFormErrors(valid(), "create"), {});
  const bad = (patch: Partial<AvatarForm>) => Object.keys(avatarFormErrors(valid(patch), "create"));
  for (const slug of ["", "A", "1abc", "a", "a_b", "x".repeat(81)])
    assert.deepEqual(bad({ slug }), ["slug"], slug);
  assert.deepEqual(bad({ slug: "ab" }), []);
  assert.deepEqual(bad({ slug: "x".repeat(80) }), []);
  assert.deepEqual(bad({ provider_ref: "agent_0123456789ABCDEF" }), ["provider_ref"]);
  assert.deepEqual(bad({ provider_ref: "agent_0123" }), ["provider_ref"]);
  assert.deepEqual(bad({ provider_ref: "agent_0123456789abcdeff" }), ["provider_ref"]);
  assert.deepEqual(bad({ kind: "lemonslice_image", provider_ref: "http://a.test/x.png" }), [
    "provider_ref",
  ]);
  assert.deepEqual(bad({ kind: "lemonslice_image", provider_ref: "https://a.test/x.png" }), []);
  assert.deepEqual(bad({ kind: "lemonslice_image", provider_ref: "https://a.test:443/x.png" }), [
    "provider_ref",
  ]);
  assert.deepEqual(bad({ thumbnail_url: "http://a.test/x.png" }), ["thumbnail_url"]);
  assert.deepEqual(bad({ thumbnail_url: "" }), []);
  assert.deepEqual(bad({ sample_line: "  " }), ["sample_line"]);
  assert.deepEqual(bad({ sample_line: "x".repeat(1001) }), ["sample_line"]);
  assert.deepEqual(bad({ sample_line: "bad\u0007line" }), ["sample_line"]);
  assert.deepEqual(bad({ sample_line: "bad\nline" }), ["sample_line"]);
  assert.deepEqual(bad({ suggested_voice_id: "v".repeat(129) }), ["suggested_voice_id"]);
  assert.deepEqual(bad({ gender: "x" }), ["gender"]);
  assert.deepEqual(bad({ language: "fr" }), ["language"]);
  assert.deepEqual(bad({ tier: "x" }), ["tier"]);
  assert.deepEqual(bad({ sort_order: "10000" }), ["sort_order"]);
  assert.deepEqual(bad({ sort_order: "-1" }), ["sort_order"]);
  assert.deepEqual(bad({ min_plan_code: "has space" }), ["min_plan_code"]);
  assert.deepEqual(bad({ min_plan_code: "A-plan" }), ["min_plan_code"]);
  assert.deepEqual(bad({ min_plan_code: "a" }), ["min_plan_code"]);
  assert.deepEqual(bad({ min_plan_code: "a" + "x".repeat(50) }), ["min_plan_code"]);
  assert.deepEqual(bad({ reason: "ab" }), ["reason"]);
  assert.deepEqual(bad({ reason: "x".repeat(65) }), ["reason"]);
  // The slug is locked after creation, so edit mode does not validate it.
  assert.deepEqual(Object.keys(avatarFormErrors(valid({ slug: "" }), "edit")), []);
});

test("write bodies carry exactly the contract fields", () => {
  const create = avatarWriteBody(
    valid({ suggested_voice_id: " ", min_plan_code: " growth " }),
    "create",
  );
  assert.equal(create.slug, "mai-linh");
  assert.equal(create.suggested_voice_id, null);
  assert.equal(create.min_plan_code, "growth");
  assert.equal(create.thumbnail_url, null);
  assert.ok(!("expected_updated_at" in create));
  const edit = avatarWriteBody(valid(), "edit", at);
  assert.ok(!("slug" in edit));
  assert.equal(edit.expected_updated_at, at);
  assert.throws(() => avatarWriteBody(valid(), "edit"), /AVATAR_FORM_INVALID/);
  assert.throws(() => avatarWriteBody(valid({ reason: "" }), "create"), /AVATAR_FORM_INVALID/);
  assert.deepEqual(avatarStatusBody("retired", at, " Gỡ vì hết hợp đồng "), {
    status: "retired",
    expected_updated_at: at,
    reason: "Gỡ vì hết hợp đồng",
  });
  assert.throws(() => avatarStatusBody("deleted" as never, at, "reason"), /AVATAR_FORM_INVALID/);
  assert.throws(() => avatarStatusBody("hidden", at, "ab"), /AVATAR_FORM_INVALID/);
});

test("workflow keeps the Idempotency-Key only while the outcome is unknown", async () => {
  const seen: string[] = [];
  let next = 0;
  let outcome: "network" | "ok" | "reject" | "5xx" = "network";
  const saved = parseAvatar(avatar());
  const call = async (...args: unknown[]) => {
    seen.push(args[args.length - 2] as string);
    if (outcome === "network") throw new TypeError("network");
    if (outcome === "5xx") throw new AvatarApiError(503);
    if (outcome === "reject") throw new AvatarApiError(409, "AVATAR_SLUG_TAKEN");
    return saved;
  };
  const api = { create: call, update: call, setStatus: call } as never;
  const workflow = createAvatarWorkflow(
    api,
    () => {},
    () => `key-${++next}`,
  );
  const signal = new AbortController().signal;
  const op = { kind: "create" as const, body: avatarWriteBody(valid(), "create") };
  await assert.rejects(workflow.submit(op, signal));
  outcome = "5xx";
  await assert.rejects(workflow.submit(op, signal));
  outcome = "ok";
  await workflow.submit(op, signal);
  assert.deepEqual(seen, ["key-1", "key-1", "key-1"], "retry reuses the key");
  await workflow.submit(op, signal);
  assert.equal(seen[3], "key-2", "a new user action gets a new key");
  outcome = "reject";
  await assert.rejects(workflow.submit(op, signal));
  await assert.rejects(workflow.submit(op, signal));
  assert.equal(seen[4], "key-3");
  assert.equal(seen[5], "key-4", "a definite rejection ends the operation");
  // Changing the content is a new operation even after an uncertain failure.
  outcome = "network";
  await assert.rejects(workflow.submit(op, signal));
  const changed = {
    kind: "create" as const,
    body: avatarWriteBody(valid({ display_name: "Khác" }), "create"),
  };
  outcome = "ok";
  await workflow.submit(changed, signal);
  assert.notEqual(seen[6], seen[7]);
});

test("aborted and no-response avatar writes keep their Idempotency-Key", async () => {
  assert.equal(avatarOutcomeUncertain(new DOMException("aborted", "AbortError")), true);
  assert.equal(avatarOutcomeUncertain(new AvatarApiError(0)), true);
  const seen: string[] = [];
  let aborted = false;
  const api = {
    create: async (_body: unknown, key: string) => {
      seen.push(key);
      if (!aborted) {
        aborted = true;
        throw new DOMException("aborted", "AbortError");
      }
      return parseAvatar(avatar());
    },
  } as never;
  const workflow = createAvatarWorkflow(
    api,
    () => {},
    () => "same-key",
  );
  const op = { kind: "create" as const, body: avatarWriteBody(valid(), "create") };
  const signal = new AbortController().signal;
  await assert.rejects(workflow.submit(op, signal), { name: "AbortError" });
  await workflow.submit(op, signal);
  assert.deepEqual(seen, ["same-key", "same-key"]);
});

test("workflow refuses a second write while one is in flight and re-checks the session", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const api = {
    create: async () => {
      await gate;
      return parseAvatar(avatar());
    },
  } as never;
  let allowed = true;
  const workflow = createAvatarWorkflow(api, () => {
    if (!allowed) throw new Error("AVATAR_SESSION_CHANGED");
  });
  const signal = new AbortController().signal;
  const op = { kind: "create" as const, body: avatarWriteBody(valid(), "create") };
  const first = workflow.submit(op, signal);
  await assert.rejects(workflow.submit(op, signal), /AVATAR_BUSY/);
  release();
  await first;
  allowed = false;
  await assert.rejects(workflow.submit(op, signal), /AVATAR_SESSION_CHANGED/);
});

test("client sends Idempotency-Key on every write, never DELETE, and never echoes provider_ref", async () => {
  assert.ok(!Object.keys(client).some((name) => /delete/i.test(name) && /avatar/i.test(name)));
  const original = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  let reply: () => Response = () => Response.json({ avatar: avatar() });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return reply();
  }) as typeof fetch;
  const signal = new AbortController().signal;
  const key = "11111111-1111-4111-8111-111111111111";
  const id = avatar().id;
  try {
    reply = () => Response.json({ avatars: [avatar()] });
    assert.equal((await client.readAvatars(token(), signal)).length, 1);
    assert.equal(calls[0].init.method, "GET");
    assert.ok(calls[0].url.endsWith("/platform-admin/avatars"));
    await client.readAvatars(token(), signal, "retired");
    assert.ok(calls[1].url.endsWith("/platform-admin/avatars?status=retired"));
    reply = () => Response.json({ avatar: avatar(), history: [] });
    await client.readAvatar(token(), id, signal);
    reply = () => Response.json({ avatar: avatar({ slug: "mai-linh" }) });
    await client.createAvatar(token(), avatarWriteBody(valid(), "create"), key, signal);
    reply = () => Response.json({ avatar: avatar() });
    await client.updateAvatar(token(), id, avatarWriteBody(valid(), "edit", at), key, signal);
    reply = () => Response.json({ avatar: avatar({ status: "hidden" }) });
    await client.setAvatarStatus(
      token(),
      id,
      avatarStatusBody("hidden", at, "Ẩn thử"),
      key,
      signal,
    );
    const writes = calls.slice(3);
    assert.deepEqual(
      writes.map((c) => c.init.method),
      ["POST", "PUT", "POST"],
    );
    for (const write of writes) {
      const headers = write.init.headers as Record<string, string>;
      assert.equal(headers["Idempotency-Key"], key);
      assert.equal(write.init.credentials, "omit");
      assert.equal(write.init.redirect, "error");
    }
    assert.ok(writes[2].url.endsWith(`/avatars/${id}/status`));
    // Mismatched scope is rejected rather than shown.
    reply = () => Response.json({ avatar: avatar({ slug: "other" }) });
    await assert.rejects(
      client.createAvatar(token(), avatarWriteBody(valid(), "create"), key, signal),
      /MISMATCHED_RESPONSE_SCOPE/,
    );
    // Error bodies retain only safe, allowlisted field codes; messages never survive.
    reply = () =>
      Response.json(
        {
          error: {
            code: "AVATAR_INVALID",
            message: "agent_0123456789abcdef leaked",
            fields: { thumbnail_url: "AVATAR_THUMBNAIL_REQUIRED_TO_ACTIVATE" },
          },
        },
        { status: 400 },
      );
    const error = await client
      .updateAvatar(token(), id, avatarWriteBody(valid(), "edit", at), key, signal)
      .catch((e: unknown) => e);
    assert.ok(error instanceof AvatarApiError);
    assert.equal(error.status, 400);
    assert.equal(error.code, "AVATAR_INVALID");
    assert.equal(error.fields.thumbnail_url, "AVATAR_THUMBNAIL_REQUIRED_TO_ACTIVATE");
    assert.ok(!JSON.stringify(error).includes("agent_"));
    assert.ok(!avatarErrorMessage(error).includes("agent_"));
    await assert.rejects(client.readAvatars("bad-token", signal), /AVATAR_REQUEST_FAILED/);
    await assert.rejects(
      async () => client.readAvatar(token(), "../x", signal),
      /INVALID_AVATAR_ID/,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("server errors map to specific Vietnamese messages", () => {
  const msg = (status: number, code = "") => avatarErrorMessage(new AvatarApiError(status, code));
  assert.match(msg(409, "AVATAR_CHANGED"), /Tải lại trước khi lưu/);
  assert.match(msg(409, "AVATAR_REFERENCED_IMMUTABLE"), /Nhân bản/);
  assert.match(msg(409, "AVATAR_LAST_ACTIVE"), /cuối cùng/);
  assert.match(msg(409, "AVATAR_SLUG_TAKEN"), /đã có/);
  assert.match(msg(400, "AVATAR_PLAN_UNKNOWN"), /Mã gói không tồn tại/);
  assert.match(msg(409, "IDEMPOTENCY_CONFLICT"), /mã thao tác/);
  assert.match(msg(404, "AVATAR_ADMIN_UNAVAILABLE"), /chưa được bật/);
  assert.match(msg(403), /không có quyền/);
  assert.match(msg(429), /giới hạn/);
  assert.match(msg(503), /không tạo trùng/);
  assert.match(avatarErrorMessage(new TypeError("net")), /không tạo trùng/);
  assert.equal(new AvatarApiError(500, "<script>").code, "");
  assert.match(avatarFieldErrorMessage("AVATAR_THUMBNAIL_REQUIRED_TO_ACTIVATE"), /ảnh đại diện/);
});

test("mock enforces the same rules as the server", async () => {
  const api = createMockAvatarApi(mockAvatarSeed());
  const signal = new AbortController().signal;
  const list = await api.list(signal);
  const referenced = list.find((a) => a.status === "active")!;
  const body = (patch: Record<string, unknown>, updated = referenced.updated_at) => ({
    ...avatarWriteBody(
      {
        ...valid({ display_name: referenced.display_name }),
        provider_ref: referenced.provider_ref,
        ...(patch as Partial<AvatarForm>),
      },
      "edit",
      updated,
    ),
  });
  await assert.rejects(
    api.update(referenced.id, body({ provider_ref: "agent_ffffffffffffffff" }), "k", signal),
    (e: unknown) => e instanceof AvatarApiError && e.code === "AVATAR_REFERENCED_IMMUTABLE",
  );
  await assert.rejects(
    api.update(referenced.id, body({}, "2020-01-01T00:00:00Z"), "k", signal),
    (e: unknown) => e instanceof AvatarApiError && e.code === "AVATAR_CHANGED",
  );
  await assert.rejects(
    api.update(referenced.id, body({ min_plan_code: "nope" }), "k", signal),
    (e: unknown) => e instanceof AvatarApiError && e.code === "AVATAR_PLAN_UNKNOWN",
  );
  const fresh = valid({ slug: "kol-moi" });
  const created = await api.create(avatarWriteBody(fresh, "create"), "k", signal);
  assert.equal(created.status, "hidden");
  await assert.rejects(
    api.create(avatarWriteBody(fresh, "create"), "k", signal),
    (e: unknown) => e instanceof AvatarApiError && e.code === "AVATAR_SLUG_TAKEN",
  );
  // Retire every active avatar but one: the last one is protected.
  for (const a of (await api.list(signal)).filter((x) => x.status === "active").slice(1)) {
    await api.setStatus(a.id, avatarStatusBody("hidden", a.updated_at, "Ẩn thử"), "k", signal);
  }
  const last = (await api.list(signal)).find((x) => x.status === "active")!;
  await assert.rejects(
    api.setStatus(last.id, avatarStatusBody("retired", last.updated_at, "Gỡ thử"), "k", signal),
    (e: unknown) => e instanceof AvatarApiError && e.code === "AVATAR_LAST_ACTIVE",
  );
});

test("the screen is wired for every admin, hides provider_ref outside the form, and fails closed", () => {
  const nav = source("AdminNavigation.tsx");
  assert.ok(
    nav.includes(
      `pick(
      "avatars",
      "account",
      "authoring-settings",
      "data-quality",
      "audit-security",
      "audit-rows",
    )`,
    ),
  );
  assert.ok(nav.indexOf('"avatars"') < nav.indexOf('"audit-security"'));
  const dashboard = source("PlatformAdminDashboard.tsx");
  assert.match(dashboard, /activeView === "avatars"/);
  assert.match(dashboard, /<ErrorBoundary label="Avatar">/);
  for (const file of [
    "views/AvatarsView.tsx",
    "views/AvatarStatusPanel.tsx",
    "components/AvatarThumbnail.tsx",
    "avatarWorkflow.ts",
    "avatarMock.ts",
    "avatarApi.ts",
  ]) {
    const text = source(file);
    if (file !== "avatarMock.ts") assert.doesNotMatch(text, /provider_ref/, file);
    assert.doesNotMatch(text, /console\./, file);
  }
  const editor = source("views/AvatarEditorPanel.tsx");
  assert.doesNotMatch(editor, /console\./);
  assert.doesNotMatch(editor, /dangerouslySetInnerHTML/);
  const thumb = source("components/AvatarThumbnail.tsx");
  assert.match(thumb, /referrerPolicy="no-referrer"/);
  assert.match(thumb, /onError=/);
  assert.match(thumb, /safeThumbnailUrl/);
  const avatarsView = source("views/AvatarsView.tsx");
  assert.match(avatarsView, /panelTrigger/);
  assert.match(avatarsView, /panelTrigger\.current\?\.focus\(\)/);
});

test("private avatar: owner is optional in replies, only sent on create, and the mock refuses unknown workspaces", async () => {
  const { owner_tenant_id: _drop, ...legacy } = avatar();
  assert.equal(parseAvatar(legacy).owner_tenant_id, null);
  const owner = "2734AE9B-656B-4F77-85CC-9839124FC161";
  assert.equal(
    parseAvatar(avatar({ owner_tenant_id: owner })).owner_tenant_id,
    owner.toLowerCase(),
  );
  assert.throws(() => parseAvatar(avatar({ owner_tenant_id: "nope" })), /INVALID_AVATAR/);
  assert.deepEqual(avatarFormErrors(valid({ owner_tenant_id: "nope" }), "create"), {
    owner_tenant_id:
      "Mã không gian làm việc phải là UUID (để trống nếu avatar dùng chung cho mọi user).",
  });
  assert.equal(avatarWriteBody(valid(), "create").owner_tenant_id, undefined);
  assert.equal(
    avatarWriteBody(valid({ owner_tenant_id: ` ${owner} ` }), "create").owner_tenant_id,
    owner.toLowerCase(),
  );
  assert.equal(
    avatarWriteBody(valid({ owner_tenant_id: owner }), "edit", at).owner_tenant_id,
    undefined,
  );
  assert.equal(
    avatarFieldErrorMessage("AVATAR_OWNER_UNKNOWN"),
    "Không có không gian làm việc nào có mã này.",
  );
  const api = createMockAvatarApi(mockAvatarSeed());
  const signal = new AbortController().signal;
  const body = avatarWriteBody(
    valid({ slug: "rieng-minh-thy", owner_tenant_id: mockKnownOwner }),
    "create",
  );
  assert.equal((await api.create(body, "k1", signal)).owner_tenant_id, mockKnownOwner);
  await assert.rejects(
    api.create(
      { ...body, slug: "khac", owner_tenant_id: "00000000-0000-4000-8000-000000000000" },
      "k2",
      signal,
    ),
    (error) =>
      error instanceof AvatarApiError && error.fields.owner_tenant_id === "AVATAR_OWNER_UNKNOWN",
  );
});

test("quick add: name, slug and a valid create body come from the agent and the workspace only", async () => {
  assert.equal(isGenericAgentName("New avatar"), true);
  assert.equal(isGenericAgentName(" new-avatar 2 "), true);
  assert.equal(isGenericAgentName("Cô Mai"), false);
  assert.equal(
    quickAvatarName("New avatar", "Cửa hàng Đào", mockKnownOwner),
    "Avatar Cửa hàng Đào",
  );
  assert.equal(quickAvatarName("", null, mockKnownOwner), "Avatar 2734ae9b");
  assert.equal(quickAvatarName("Cô Mai", "ROMAN", mockKnownOwner), "Cô Mai");

  // The slug depends only on workspace + agent: same pair always collides, different workspaces never do.
  assert.equal(
    quickAvatarSlug(mockKnownOwner, mockAgentID),
    "rieng-2734ae9b656b4f7785cc9839124fc161-0123456789abcdef",
  );
  // Full ids: workspaces sharing their first 8 hex, or agents sharing their last 8 hex, still get different slugs.
  assert.notEqual(
    quickAvatarSlug("2734ae9b-0000-4000-8000-000000000001", mockAgentID),
    quickAvatarSlug("2734ae9b-0000-4000-8000-000000000002", mockAgentID),
  );
  assert.notEqual(
    quickAvatarSlug(mockKnownOwner, "agent_0123456789abcdef"),
    quickAvatarSlug(mockKnownOwner, "agent_ffffffff89abcdef"),
  );
  assert.throws(() => quickAvatarSlug("not-a-uuid", mockAgentID), /INVALID_SLUG_INPUT/);
  assert.match(quickAvatarSlug(mockKnownOwner, mockAgentID), /^[a-z][a-z0-9-]{1,79}$/);

  const api = createMockAvatarApi(mockAvatarSeed());
  const signal = new AbortController().signal;
  const agent = parseLemonSliceAgent(await api.lookupAgent(mockAgentID, signal));
  const form = quickAvatarForm({
    agent,
    displayName: "Avatar ROMAN",
    gender: "female",
    workspaceId: mockKnownOwner,
  });
  assert.deepEqual(avatarFormErrors(form, "create"), {});
  const body = avatarWriteBody(form, "create");
  assert.equal(body.owner_tenant_id, mockKnownOwner);
  assert.equal(body.provider_ref, mockAgentID);
  assert.equal(body.thumbnail_url, agent.image_url);
  const created = await api.create(body, "quick-1", signal);
  const active = await api.setStatus(
    created.id,
    avatarStatusBody("active", created.updated_at, "Bật avatar riêng"),
    "quick-2",
    signal,
  );
  assert.equal(active.status, "active");
  assert.equal(active.owner_tenant_id, mockKnownOwner);

  // Registering the same agent for the same workspace again (even under another name) hits the unique slug: a duplicate is refused.
  const renamed = avatarWriteBody(
    quickAvatarForm({
      agent,
      displayName: "Tên khác",
      gender: "male",
      workspaceId: mockKnownOwner,
    }),
    "create",
  );
  await assert.rejects(
    api.create(renamed, "quick-3", signal),
    (error) => error instanceof AvatarApiError && error.code === "AVATAR_SLUG_TAKEN",
  );
});

test("quick add: the agent reply parser is strict and an unknown agent is a 404 code", async () => {
  const ok = {
    agent_id: mockAgentID,
    name: "x",
    image_url: "https://assets.livento.test/a.png",
    image_host_allowed: true,
  };
  assert.deepEqual(parseLemonSliceAgent(ok), ok);
  assert.throws(() => parseLemonSliceAgent({ ...ok, extra: 1 }), /INVALID_AGENT/);
  assert.throws(() => parseLemonSliceAgent({ ...ok, agent_id: "agent_zz" }), /INVALID_AGENT/);
  assert.throws(() => parseLemonSliceAgent({ ...ok, image_host_allowed: "yes" }), /INVALID_AGENT/);
  const api = createMockAvatarApi(mockAvatarSeed());
  await assert.rejects(
    api.lookupAgent("agent_ffffffffffffffff", new AbortController().signal),
    (error) => error instanceof AvatarApiError && error.code === "AVATAR_AGENT_NOT_FOUND",
  );
  assert.match(
    avatarErrorMessage(new AvatarApiError(404, "AVATAR_AGENT_NOT_FOUND")),
    /Không tìm thấy agent/,
  );
  assert.match(
    avatarErrorMessage(new AvatarApiError(404, "AVATAR_LOOKUP_UNAVAILABLE")),
    /Chưa tra cứu được LemonSlice/,
  );
});

test("private avatar: admin picks the workspace from a searchable list instead of typing an id", async () => {
  const api = createMockAvatarApi(mockAvatarSeed());
  const signal = new AbortController().signal;
  assert.deepEqual(
    (await api.workspaces(signal)).map((w) => w.id),
    [mockKnownOwner],
  );
  assert.equal((await api.workspaces(signal, "roman")).length, 1);
  assert.equal((await api.workspaces(signal, "khong-co")).length, 0);
});
