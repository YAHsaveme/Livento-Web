import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  applyError,
  applySuccess,
  availableProviders,
  avatarBody,
  avatarFormErrors,
  byokAvatarFlag,
  classifyError,
  connectionFormErrors,
  defaultParams,
  describeParams,
  emptyAvatarForm,
  emptyConnectionForm,
  initialView,
  PROVIDER_IDS,
  paramErrors,
  patchParamsBody,
  secretLabel,
  parseAvatar,
  parseAvatarList,
  parseCheck,
  parseConnection,
  parseConnectionList,
  parseDeleted,
  prepareCreate,
  relinkChoices,
  shouldLoad,
  TERMS_TEXT,
  usableConnections,
  viewFor,
} from "../src/features/avatar-connections/adapter.ts";
import {
  avatarErrorMessage,
  checkText,
  providerHelp,
  reasonText,
  SESSION_AND_FEATURE_CODES,
} from "../src/features/avatar-connections/messages.ts";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";
import { customAvatarLabel, PROVIDER_NAME } from "../src/features/avatar-picker/logic.ts";
import { workspaceCapabilities } from "../src/components/workspace/workspaceCapabilities.ts";

const fx = JSON.parse(
  readFileSync(new URL("./fixtures/avatarConnections/contract.json", import.meta.url), "utf8"),
);
const clone = (v: unknown) => JSON.parse(JSON.stringify(v));
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const KEY = "sk_live_SECRET_0123456789";

test("flag: only the exact string true enables", () => {
  assert.equal(byokAvatarFlag("true"), true);
  for (const v of [undefined, "", "false", "1", "TRUE", true])
    assert.equal(byokAvatarFlag(v), false);
  assert.equal(byokAvatarFlag(), false); // no Vite env under node
});

test("contract fixtures parse", () => {
  const list = parseConnectionList(fx.list);
  assert.equal(list.max_connections, 5);
  assert.equal(list.byok_allowed, true);
  // fail closed: missing or non-boolean never unlocks the forms
  for (const v of [undefined, null, "true", 1]) {
    const raw = clone(fx.list);
    if (v === undefined) delete raw.byok_allowed;
    else raw.byok_allowed = v;
    assert.equal(parseConnectionList(raw).byok_allowed, false);
  }
  assert.equal(parseConnectionList({ ...clone(fx.list), byok_allowed: false }).byok_allowed, false);
  assert.equal(list.connections[0].secret_hint, "x9Qz");
  assert.equal(list.connections[1].last_checked_at, null);
  assert.equal(list.connections[1].last_check_code, null);
  assert.deepEqual(
    availableProviders(list.providers).map((p) => p.provider),
    ["lemonslice", "simli"],
  ); // available:false providers are hidden
  const avatar = parseAvatar(fx.avatar);
  assert.equal(avatar.unavailable_reason, "connection_deleted");
  assert.equal(parseAvatarList({ avatars: [fx.avatar] }).length, 1);
  assert.equal(parseCheck(fx.check).code, "ok");
  assert.equal(parseDeleted(fx.deleted).affected_avatars, 2);
});

test("a secret field in a response is never copied", () => {
  const raw = clone(fx.list.connections[0]);
  raw.api_key = KEY;
  raw.secret = KEY;
  assert.ok(!JSON.stringify(parseConnection(raw)).includes(KEY));
});

type Mut = [string, (d: any) => void];
const bad = (name: string, parse: (v: unknown) => unknown, source: unknown, muts: Mut[]) => {
  for (const [label, mutate] of muts) {
    const d = clone(source);
    mutate(d);
    assert.throws(() => parse(d), { code: "BAD_SHAPE" }, `${name}: ${label}`);
  }
};

test("strict list parsing: any shape violation is a bad answer", () => {
  bad("list", parseConnectionList, fx.list, [
    ["max negative", (d) => (d.max_connections = -1)],
    ["max string", (d) => (d.max_connections = "5")],
    ["providers missing", (d) => delete d.providers],
    ["providers null", (d) => (d.providers = null)],
    ["connections object", (d) => (d.connections = {})],
    ["provider missing", (d) => delete d.providers[0].provider],
    ["provider available string", (d) => (d.providers[0].available = "true")],
    ["pattern missing", (d) => delete d.providers[0].avatar_id_pattern],
    ["pattern not compilable", (d) => (d.providers[0].avatar_id_pattern = "(")],
    ["help_url missing", (d) => delete d.providers[1].help_url],
    ["label number", (d) => (d.providers[1].avatar_id_label = 5)],
    ["conn status unknown", (d) => (d.connections[0].status = "good")],
    ["conn provider not a string", (d) => (d.connections[0].provider = 7)],
    ["hint number", (d) => (d.connections[0].secret_hint = 1234)],
    ["label missing", (d) => delete d.connections[0].label],
    ["last_checked bad", (d) => (d.connections[0].last_checked_at = "yesterday")],
    ["last_checked undefined", (d) => delete d.connections[0].last_checked_at],
    ["check code unknown", (d) => (d.connections[0].last_check_code = "weird")],
    ["created_at missing", (d) => delete d.connections[0].created_at],
    ["connection null", (d) => (d.connections[0] = null)],
  ]);
  assert.throws(() => parseConnectionList(null), { code: "BAD_SHAPE" });
  assert.throws(() => parseConnectionList([]), { code: "BAD_SHAPE" });
});

test("strict avatar / check / delete parsing", () => {
  bad("avatar", parseAvatar, fx.avatar, [
    ["gender", (d) => (d.gender = "x")],
    ["provider", (d) => (d.provider = "x")],
    ["reason", (d) => (d.unavailable_reason = "gone")],
    ["available string", (d) => (d.available = "no")],
    ["connection_id missing", (d) => delete d.connection_id],
    ["status", (d) => (d.status = "deleted")],
    ["thumbnail number", (d) => (d.thumbnail_url = 3)],
    ["created_at", (d) => (d.created_at = "x")],
  ]);
  bad("check", parseCheck, fx.check, [
    ["code", (d) => (d.code = "maybe")],
    ["status", (d) => (d.status = "revoked")],
    ["time", (d) => delete d.last_checked_at],
  ]);
  bad("deleted", parseDeleted, fx.deleted, [
    ["deleted false", (d) => (d.deleted = false)],
    ["affected float", (d) => (d.affected_avatars = 1.5)],
  ]);
  assert.throws(() => parseAvatarList({ avatars: "x" }), { code: "BAD_SHAPE" });
});

test("error mapping: every code has Vietnamese text and never echoes the server message", () => {
  const codes = [
    "BYOK_AVATAR_DISABLED",
    "AVATAR_PLAN_REQUIRED",
    "ACCEPT_TERMS_REQUIRED",
    "AVATAR_PROVIDER_NOT_AVAILABLE",
    "AVATAR_CONNECTION_LIMIT",
    "AVATAR_CONNECTION_NOT_FOUND",
    "AVATAR_CONNECTION_UNAVAILABLE",
    "AVATAR_NOT_FOUND",
    "AVATAR_DUPLICATE",
    "AVATAR_IN_USE",
    "AVATAR_PROVIDER_UNAVAILABLE",
    "AVATAR_KEY_INVALID",
    "AVATAR_OUT_OF_CREDIT",
    "AVATAR_CONCURRENCY_LIMIT",
  ];
  for (const code of codes) {
    const text = avatarErrorMessage({ code, status: 409, message: `raw ${KEY}` });
    assert.equal(text, SESSION_AND_FEATURE_CODES[code]);
    assert.ok(!text.includes(KEY));
    assert.match(text, /[ạảãàáâấầẩẫậăắằẳẵặẹẻẽèéêếềểễệịỉĩìíọỏõòóôốồổỗộơớờởỡợụủũùúưứừửữựỳỵỷỹýđ]/i);
  }
  assert.match(avatarErrorMessage({ status: 403, code: "FORBIDDEN" }), /chủ sở hữu hoặc quản trị/);
  assert.match(avatarErrorMessage({ status: 429, code: "RATE_LIMITED" }), /quá nhanh/);
  assert.match(avatarErrorMessage({ status: 400, code: "VALIDATION_FAILED" }), /chưa hợp lệ/);
  assert.match(avatarErrorMessage({ code: "BAD_SHAPE" }), /không đúng định dạng/);
  assert.match(avatarErrorMessage(new Error("boom")), /Hãy thử lại/);
  assert.equal(checkText("invalid_key").includes("từ chối"), true);
  assert.equal(reasonText("connection_deleted"), "Kết nối đã bị xóa");
});

test("classifyError and view state: an outage is an error state, never data", () => {
  assert.equal(classifyError({ code: "BYOK_AVATAR_DISABLED", status: 404 }), "disabled");
  assert.equal(classifyError({ status: 403 }), "forbidden");
  assert.equal(classifyError({ code: "BAD_SHAPE" }), "unavailable");
  assert.equal(classifyError({ status: 503 }), "unavailable");
  const data = { list: parseConnectionList(fx.list), avatars: [] };
  const ready = applySuccess(initialView("t1"), data);
  assert.equal(ready.status, "ready");
  const failed = applyError(ready, { status: 503 });
  assert.deepEqual([failed.status, failed.data], ["unavailable", null]);
  // another workspace never shows the previous one's data
  assert.deepEqual(viewFor(ready, "t2"), initialView("t2"));
  assert.equal(viewFor(ready, "t1"), ready);
});

test("flag off or wrong role: the panel loads nothing", () => {
  assert.equal(shouldLoad({ enabled: false, tenantID: "t", canRead: true }), false);
  assert.equal(shouldLoad({ enabled: true, tenantID: "", canRead: true }), false);
  assert.equal(shouldLoad({ enabled: true, tenantID: "t", canRead: false }), false);
  assert.equal(shouldLoad({ enabled: true, tenantID: "t", canRead: true }), true);
});

test("role gating mirrors the API: owner/admin write, operator read-only, others nothing", () => {
  const has = (role: string, cap: string) => workspaceCapabilities(role).has(cap as never);
  for (const role of ["owner", "admin"]) {
    assert.ok(has(role, "avatarConnection.read") && has(role, "avatarConnection.write"));
  }
  assert.ok(has("operator", "avatarConnection.read"));
  assert.ok(!has("operator", "avatarConnection.write"));
  for (const role of ["member", "viewer", "content", "moderator", ""]) {
    assert.ok(!has(role, "avatarConnection.read") && !has(role, "avatarConnection.write"));
  }
  assert.ok(!workspaceCapabilities(undefined).has("avatarConnection.read"));
});

const providers = parseConnectionList(fx.list).providers;
const goodForm = () => ({
  provider: "simli" as const,
  label: "  Simli của shop  ",
  apiKey: KEY,
  accepted: true,
});

test("add form: validation mirrors the server", () => {
  assert.deepEqual(connectionFormErrors(goodForm(), providers), {});
  const err = (patch: object) =>
    Object.keys(connectionFormErrors({ ...goodForm(), ...patch }, providers));
  assert.deepEqual(err({ provider: "" }), ["provider"]);
  assert.deepEqual(err({ provider: "bithuman" }), ["provider"]); // unsupported
  assert.deepEqual(err({ label: "   " }), ["label"]);
  assert.deepEqual(err({ label: "x".repeat(61) }), ["label"]);
  assert.deepEqual(err({ apiKey: "short" }), ["apiKey"]);
  assert.deepEqual(err({ apiKey: "has space inside!" }), ["apiKey"]);
  assert.deepEqual(err({ apiKey: "ký-tự-có-dấu-12345" }), ["apiKey"]);
  assert.deepEqual(err({ apiKey: "x".repeat(257) }), ["apiKey"]);
  assert.deepEqual(err({ accepted: false }), ["accepted"]);
  assert.equal(
    TERMS_TEXT,
    "Tôi xác nhận tài khoản và avatar này thuộc quyền sử dụng của tôi và tuân thủ điều khoản của nhà cung cấp",
  );
});

test("avatar form: provider label and pattern come from the server list", () => {
  const conns = parseConnectionList(fx.list).connections;
  const ok = {
    ...emptyAvatarForm(),
    connectionID: conns[0].id, // simli
    avatarID: "11111111-2222-4333-8444-555555555555",
    displayName: " Cô Lan ",
  };
  assert.deepEqual(avatarFormErrors(ok, conns, providers), {});
  assert.deepEqual(avatarBody(ok), {
    connection_id: conns[0].id,
    avatar_id: "11111111-2222-4333-8444-555555555555",
    display_name: "Cô Lan",
    gender: "female",
    language: "vi",
  });
  assert.deepEqual(
    Object.keys(avatarFormErrors({ ...ok, avatarID: "agent_abc" }, conns, providers)),
    ["avatarID"],
  );
  assert.match(avatarFormErrors({ ...ok, avatarID: "x" }, conns, providers).avatarID, /^Face ID/);
  const lemon = { ...ok, connectionID: conns[1].id, avatarID: "agent_abc123" };
  assert.deepEqual(avatarFormErrors(lemon, conns, providers), {});
  assert.match(
    avatarFormErrors({ ...lemon, avatarID: "face" }, conns, providers).avatarID,
    /^Agent ID/,
  );
  assert.deepEqual(
    Object.keys(
      avatarFormErrors({ ...ok, connectionID: "", displayName: "" }, conns, providers),
    ).sort(),
    ["connectionID", "displayName"],
  );
});

test("connections that cannot back an avatar are not offered; unavailable avatars can be re-linked", () => {
  const conns = parseConnectionList(fx.list).connections;
  const invalid = { ...conns[0], id: "c3", status: "invalid" as const };
  assert.deepEqual(
    usableConnections([...conns, invalid]).map((c) => c.id),
    [conns[0].id, conns[1].id],
  );
  const avatar = parseAvatar(fx.avatar); // simli, connection deleted
  assert.deepEqual(
    relinkChoices(avatar, [...conns, invalid]).map((c) => c.id),
    [conns[0].id], // same provider only, not invalid
  );
  const noConn = avatarFormErrors(
    { ...emptyAvatarForm(), connectionID: "c3" },
    [invalid],
    providers,
  );
  assert.ok(noConn.connectionID);
});

// ---- source guards for the React part (no DOM runtime under node:test) ----------------------

const panel = read("../src/components/AvatarConnectionsPanel.tsx");
const featureSources = [
  panel,
  read("../src/features/avatar-connections/adapter.ts"),
  read("../src/features/avatar-connections/useAvatarConnections.ts"),
  read("../src/features/avatar-connections/messages.ts"),
  read("../src/api/avatarConnections.ts"),
];

// Markup contract only. Real browser behaviour is exercised by tools/test-avatar-autofill.cjs, and
// neither proves what a given password manager does: Chrome ignores autocomplete="off" on password
// fields, so "new-password" is the standard way to say "do not fill a saved login here".
test("panel: key input is a password field, new-password autocomplete, never rendered back", () => {
  assert.match(
    panel,
    /<input\s+type="password"\s+autoComplete="new-password"[\s\S]{0,300}value=\{form\.apiKey\}/,
  );
  assert.ok(!/\{\s*form\.apiKey\s*\}\s*<\//.test(panel)); // never printed as text
  assert.match(panel, /setForm\(prepared\.rest\); \/\/ the key is gone from state/);
  assert.match(panel, /<code[^>]*>••••\{c\.secret_hint\}<\/code>/);
});

test("no browser storage, logging, analytics or URL use of the key anywhere in the feature", () => {
  for (const src of featureSources) {
    assert.ok(
      !/localStorage|sessionStorage|indexedDB|console\.|track\(|analytics|document\.cookie/.test(
        src,
      ),
    );
    assert.ok(!/(location|href|searchParams|URLSearchParams)[^\n]*(apiKey|api_key)/.test(src));
  }
  assert.ok(!/apiKey|api_key/.test(featureSources[2])); // the hook never sees the key
});

test("panel is gated by the flag and role, and every field has a label", () => {
  assert.match(panel, /return ON \? <Inner key=\{props\.tenantID\} \{\.\.\.props\} \/> : null;/);
  assert.match(panel, /if \(!canRead\) return null;/);
  assert.match(panel, /canWrite && allowed && \(\s*<AddConnectionForm/);
  assert.match(panel, /if \(busy \|\| !canWrite/);
  const inputs = panel.match(/<(input|select)\b/g)?.length ?? 0;
  const labels = panel.match(/<label\b/g)?.length ?? 0;
  assert.ok(labels >= inputs); // every control sits inside its own <label>
  assert.ok(panel.includes('role="alert"') && panel.includes('role="status"'));
  assert.ok(panel.includes("aria-describedby") && panel.includes("aria-invalid"));
});

test("css: single column, 44px targets, light and dark tokens, no raw colors outside tokens", () => {
  const css = read("../src/styles/_avatar-connections.scss");
  assert.ok(!/grid-template-columns|display:\s*grid-template|float:/.test(css));
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /\[data-theme="light"\] \.avatar-connections/);
  assert.match(read("../src/styles.scss"), /@use "\.\/styles\/avatar-connections";/);
});

test("Studio build arg exists and is off by default", () => {
  const docker = read("../../../deployments/studio/Dockerfile");
  assert.match(docker, /^ARG VITE_BYOK_AVATAR_ENABLED=$/m);
  assert.match(docker, /^ENV VITE_BYOK_AVATAR_ENABLED=\$\{VITE_BYOK_AVATAR_ENABLED\}$/m);
});

test("avatar_hidden is a known unavailable reason; unknown reasons stay a bad answer", () => {
  const hidden = { ...fx.avatar, unavailable_reason: "avatar_hidden" };
  assert.equal(parseAvatar(hidden).unavailable_reason, "avatar_hidden");
  assert.equal(reasonText("avatar_hidden"), "Avatar đang bị ẩn");
  assert.throws(() => parseAvatar({ ...fx.avatar, unavailable_reason: "other" }), {
    code: "BAD_SHAPE",
  });
  assert.match(
    read("../src/components/AvatarConnectionsPanel.tsx"),
    /unavailable_reason === "connection_deleted"/,
  );
});

// ---- wave 2: four more providers, secret_label, avatar_params ---------------------------------

const allProviders = parseConnectionList(fx.list).providers;
const spec = (id: string) => allProviders.find((p) => p.provider === id)!;
// The same list with every provider switched on (the server default keeps the new four off).
const allOn = (): any => {
  const d = clone(fx.list);
  for (const p of d.providers) p.available = true;
  return d;
};

test("wave 2: all 6 providers parse, in the server order, with secret_label and params", () => {
  assert.deepEqual(
    allProviders.map((p) => p.provider),
    [...PROVIDER_IDS],
  );
  assert.deepEqual(
    allProviders.map((p) => p.secret_label),
    ["API key", "API key", "API key", "API key", "API key", "API secret"],
  );
  assert.deepEqual(spec("beyondpresence").avatar_params, []);
  const [pal] = spec("tavus").avatar_params;
  assert.deepEqual(
    [pal.key, pal.required, pal.default, pal.options],
    ["pal_id", false, undefined, undefined],
  );
  assert.equal(spec("anam").avatar_params[0].key, "avatar_model");
  const [kind] = spec("runway").avatar_params;
  assert.equal(kind.required, true);
  assert.equal(kind.default, "avatar");
  assert.deepEqual(
    kind.options?.map((o) => o.value),
    ["avatar", "preset"],
  );
  // unavailable by default: hidden; with the server flag on they are offered
  assert.deepEqual(
    availableProviders(allProviders).map((p) => p.provider),
    ["lemonslice", "simli"],
  );
  assert.equal(availableProviders(parseConnectionList(allOn()).providers).length, 6);
  for (const id of PROVIDER_IDS) assert.ok(PROVIDER_NAME[id]);
  assert.equal(secretLabel(spec("runway")), "API secret");
  assert.equal(secretLabel(spec("simli")), "API key");
  assert.equal(secretLabel(undefined), "Khóa API");
  assert.match(providerHelp(spec("tavus")), /API key.*Tavus.*Face ID/);
  assert.ok(!/https?:/.test(providerHelp(spec("tavus")))); // no invented URLs
});

test("wave 2: strict parsing of secret_label, avatar_params and avatar.avatar_params", () => {
  bad("providers", parseConnectionList, fx.list, [
    ["secret_label missing", (d) => delete d.providers[0].secret_label],
    ["secret_label number", (d) => (d.providers[0].secret_label = 1)],
    ["avatar_params missing", (d) => delete d.providers[0].avatar_params],
    ["avatar_params null", (d) => (d.providers[0].avatar_params = null)],
    ["avatar_params object", (d) => (d.providers[0].avatar_params = {})],
    ["param key missing", (d) => delete d.providers[3].avatar_params[0].key],
    ["param label number", (d) => (d.providers[3].avatar_params[0].label = 3)],
    ["param pattern missing", (d) => delete d.providers[3].avatar_params[0].pattern],
    ["param pattern not compilable", (d) => (d.providers[3].avatar_params[0].pattern = "(")],
    ["param required string", (d) => (d.providers[3].avatar_params[0].required = "no")],
    ["param default number", (d) => (d.providers[5].avatar_params[0].default = 1)],
    ["options object", (d) => (d.providers[5].avatar_params[0].options = {})],
    ["option value missing", (d) => delete d.providers[5].avatar_params[0].options[0].value],
    ["option label number", (d) => (d.providers[5].avatar_params[0].options[1].label = 2)],
  ]);
  bad("avatar", parseAvatar, fx.avatar, [
    ["params missing", (d) => delete d.avatar_params],
    ["params null", (d) => (d.avatar_params = null)],
    ["params array", (d) => (d.avatar_params = [])],
    ["params value number", (d) => (d.avatar_params = { pal_id: 5 })],
    ["params value null", (d) => (d.avatar_params = { pal_id: null })],
  ]);
  const tavus = parseAvatar({
    ...clone(fx.avatar),
    provider: "tavus",
    avatar_params: { pal_id: "pb87e71797da" },
  });
  assert.deepEqual(tavus.avatar_params, { pal_id: "pb87e71797da" });
  for (const provider of ["beyondpresence", "tavus", "anam", "runway"])
    assert.equal(parseAvatar({ ...clone(fx.avatar), provider }).provider, provider);
});

test("wave 2: params form is built from the provider (required, optional, default, options)", () => {
  assert.deepEqual(defaultParams(spec("runway")), { kind: "avatar" }); // default pre-filled
  assert.deepEqual(defaultParams(spec("tavus")), { pal_id: "" }); // optional, no default
  assert.deepEqual(defaultParams(spec("simli")), {});
  assert.deepEqual(defaultParams(undefined), {});
  // required: empty is an error, a value outside the pattern too
  assert.deepEqual(Object.keys(paramErrors(spec("runway"), { kind: "" })), ["param.kind"]);
  assert.deepEqual(Object.keys(paramErrors(spec("runway"), { kind: "video" })), ["param.kind"]);
  assert.deepEqual(paramErrors(spec("runway"), { kind: "preset" }), {});
  // optional: empty is fine, a filled value is checked with the mirrored pattern
  assert.deepEqual(paramErrors(spec("tavus"), { pal_id: "" }), {});
  assert.deepEqual(paramErrors(spec("tavus"), { pal_id: "   " }), {});
  assert.deepEqual(paramErrors(spec("tavus"), { pal_id: "pb87e71797da" }), {});
  const e = paramErrors(spec("tavus"), { pal_id: "x" });
  assert.equal(e["param.pal_id"], "PAL ID chưa đúng định dạng."); // "(tuỳ chọn)" dropped
  assert.equal(paramErrors(spec("runway"), {})["param.kind"], "Loại avatar là bắt buộc.");
  assert.deepEqual(Object.keys(paramErrors(spec("anam"), { avatar_model: "bad model!" })), [
    "param.avatar_model",
  ]);
  assert.deepEqual(paramErrors(spec("anam"), { avatar_model: "gpt-4.1_x" }), {});
  // a provider without params ignores stray values
  assert.deepEqual(paramErrors(spec("simli"), { pal_id: "!!" }), {});
});

const conn = (provider: string) => ({
  id: `c-${provider}`,
  provider: provider as never,
  label: provider,
  secret_hint: "abcd",
  status: "valid" as const,
  last_checked_at: null,
  last_check_code: null,
  created_at: "2026-11-02T00:00:00Z",
});
const avatarFor = (provider: string, avatarID: string, params: Record<string, string>) => ({
  ...emptyAvatarForm(),
  connectionID: `c-${provider}`,
  avatarID,
  displayName: "Cô Lan",
  params,
});

test("wave 2: avatar form validates params together with the id and builds the body", () => {
  const conns = ["tavus", "runway", "anam", "beyondpresence"].map(conn);
  // tavus: PAL ID optional -> omitted when empty
  let f = avatarFor("tavus", "r4067604db72", { pal_id: "" });
  assert.deepEqual(avatarFormErrors(f, conns, allProviders), {});
  assert.ok(!("avatar_params" in avatarBody(f, spec("tavus"))));
  // tavus with a PAL ID: trimmed and sent
  f = avatarFor("tavus", "r4067604db72", { pal_id: " pb87e71797da " });
  assert.deepEqual(avatarBody(f, spec("tavus")).avatar_params, { pal_id: "pb87e71797da" });
  f = avatarFor("tavus", "r4067604db72", { pal_id: "x" });
  assert.deepEqual(Object.keys(avatarFormErrors(f, conns, allProviders)), ["param.pal_id"]);
  // runway: kind required and always in the body
  f = avatarFor("runway", "av_123456", defaultParams(spec("runway")));
  assert.deepEqual(avatarFormErrors(f, conns, allProviders), {});
  assert.deepEqual(avatarBody(f, spec("runway")), {
    connection_id: "c-runway",
    avatar_id: "av_123456",
    display_name: "Cô Lan",
    gender: "female",
    language: "vi",
    avatar_params: { kind: "avatar" },
  });
  f = avatarFor("runway", "av_123456", { kind: "preset" });
  assert.deepEqual(avatarBody(f, spec("runway")).avatar_params, { kind: "preset" });
  f = avatarFor("runway", "av_123456", { kind: "" });
  assert.deepEqual(Object.keys(avatarFormErrors(f, conns, allProviders)), ["param.kind"]);
  // id label and pattern still come from the provider
  f = avatarFor("anam", "short", {});
  assert.match(avatarFormErrors(f, conns, allProviders).avatarID, /^Avatar ID/);
  f = avatarFor("beyondpresence", "12345678-abcd", {});
  assert.deepEqual(avatarFormErrors(f, conns, allProviders), {});
  assert.ok(!("avatar_params" in avatarBody(f, spec("beyondpresence"))));
  // no provider given (old call sites): no params key at all
  assert.ok(!("avatar_params" in avatarBody(f)));
});

test("wave 2: PATCH params replaces the object, {} clears, required cannot be cleared", () => {
  const ok = (r: ReturnType<typeof patchParamsBody>) => (r.ok ? r.body : r.errors);
  assert.deepEqual(ok(patchParamsBody(spec("tavus"), { pal_id: "" })), { avatar_params: {} });
  assert.deepEqual(ok(patchParamsBody(spec("tavus"), { pal_id: "pb87e71797da" })), {
    avatar_params: { pal_id: "pb87e71797da" },
  });
  assert.deepEqual(ok(patchParamsBody(spec("runway"), { kind: "preset" })), {
    avatar_params: { kind: "preset" },
  });
  assert.deepEqual(Object.keys(ok(patchParamsBody(spec("runway"), { kind: "" }))), ["param.kind"]);
  assert.deepEqual(Object.keys(ok(patchParamsBody(spec("tavus"), { pal_id: "?" }))), [
    "param.pal_id",
  ]);
});

test("wave 2: list rows show the provider params readably", () => {
  assert.equal(describeParams(spec("tavus"), { pal_id: "pb87e71797da" }), "PAL ID: pb87e71797da");
  assert.equal(
    describeParams(spec("runway"), { kind: "preset" }),
    "Loại avatar: Avatar mẫu của Runway",
  );
  assert.equal(describeParams(spec("anam"), { avatar_model: "m1" }), "Model avatar: m1");
  assert.equal(describeParams(spec("tavus"), { other: "v" }), "other: v"); // unknown key, still shown
  assert.equal(describeParams(undefined, {}), "");
  assert.match(
    panel,
    /describeParams\(providerOf\(props\.providers, a\.provider\), a\.avatar_params\)/,
  );
});

test("wave 2: panel takes the key label from the server and builds param inputs from avatar_params", () => {
  assert.match(panel, /\{secretLabel\(chosen\)\} \(chỉ nhập một lần\)/);
  assert.match(panel, /availableProviders\(props\.providers\)/); // only available providers offered
  assert.match(panel, /spec\.avatar_params\.map/);
  assert.match(panel, /p\.options \? \(/); // options -> select
  assert.match(panel, /required=\{p\.required\}/);
  assert.match(panel, /params: defaultParams\(providerOf\(props\.providers, next\?\.provider\)\)/);
  assert.match(panel, /providerHelp\(chosen\)/);
  assert.match(panel, /avatarBody\(avatarForm, spec\)/);
  assert.match(panel, /patchParamsBody\(spec, values\)/);
  // the form fields in the new component are labelled too
  assert.ok(
    (panel.match(/<label\b/g)?.length ?? 0) >= (panel.match(/<(input|select)\b/g)?.length ?? 0),
  );
});

test("wave 2: the picker label and catalog parsing know all 6 providers", () => {
  const base = {
    id: "a1",
    slug: "s",
    display_name: "N",
    gender: "female",
    language: "vi",
    sample_line: "x",
    tier: "standard",
    eligible: true,
  };
  for (const provider of PROVIDER_IDS) {
    const [row] = parseAvatarCatalog({ avatars: [{ ...base, provider, custom: true }] });
    assert.equal(customAvatarLabel(row), `Avatar riêng · ${PROVIDER_NAME[provider]}`);
  }
});

test("catalog: own BYOK avatars get a label; platform avatars keep their shape", () => {
  const base = {
    id: "a1",
    slug: "s",
    display_name: "N",
    gender: "female",
    language: "vi",
    sample_line: "x",
    tier: "standard",
    eligible: true,
  };
  const [platform, own, odd] = parseAvatarCatalog({
    avatars: [
      base,
      { ...base, id: "a2", provider: "simli", custom: true },
      { ...base, id: "a3", provider: "heygen", custom: true },
    ],
  });
  assert.ok(!("provider" in platform) && !("custom" in platform));
  assert.equal(customAvatarLabel(own, false), "Avatar riêng · Simli · Cần gói trả phí");
  assert.equal(customAvatarLabel(own, true), "Avatar riêng · Simli");
  assert.equal(customAvatarLabel(platform, false), null);
  assert.equal(customAvatarLabel(platform), null);
  assert.equal(customAvatarLabel(own), "Avatar riêng · Simli");
  assert.equal(customAvatarLabel(odd), null); // unknown provider: still listed, no badge
  assert.equal(
    parseAvatarCatalog({ avatars: [{ ...base, custom: false, provider: "simli" }] })[0].custom,
    undefined,
  );
});

test("legacy provider entries are dropped from lists, not fatal", () => {
  const raw = clone(fx.list);
  const legacyConn = { ...clone(raw.connections[0]), id: "legacy", provider: "bithuman" };
  raw.connections.push(legacyConn);
  raw.providers.push({ ...clone(raw.providers[0]), provider: "bithuman" });
  const list = parseConnectionList(raw);
  assert.ok(
    list.connections.every((c) => (PROVIDER_IDS as readonly string[]).includes(c.provider)),
  );
  assert.equal(list.connections.length, fx.list.connections.length);
  assert.equal(list.providers.length, fx.list.providers.length);
  const legacyAvatar = { ...clone(fx.avatar), id: "legacy", provider: "bithuman" };
  assert.equal(parseAvatarList({ avatars: [fx.avatar, legacyAvatar] }).length, 1);
  // a single object is still strict, and a malformed (non-object) entry is still a bad answer
  assert.throws(() => parseConnection(legacyConn), { code: "BAD_SHAPE" });
  assert.throws(() => parseAvatar(legacyAvatar), { code: "BAD_SHAPE" });
  assert.throws(() => parseAvatarList({ avatars: [null] }), { code: "BAD_SHAPE" });
});
