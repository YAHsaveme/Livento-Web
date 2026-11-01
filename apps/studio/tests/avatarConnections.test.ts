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
  emptyAvatarForm,
  emptyConnectionForm,
  initialView,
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
  reasonText,
  SESSION_AND_FEATURE_CODES,
} from "../src/features/avatar-connections/messages.ts";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";
import { customAvatarLabel } from "../src/features/avatar-picker/logic.ts";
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
  assert.equal(list.connections[0].secret_hint, "x9Qz");
  assert.equal(list.connections[1].last_checked_at, null);
  assert.equal(list.connections[1].last_check_code, null);
  assert.deepEqual(
    availableProviders(list.providers).map((p) => p.provider),
    ["lemonslice", "simli"],
  ); // bitHuman available:false is hidden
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
    ["provider unknown", (d) => (d.providers[0].provider = "heygen")],
    ["provider available string", (d) => (d.providers[0].available = "true")],
    ["pattern missing", (d) => delete d.providers[0].avatar_id_pattern],
    ["pattern not compilable", (d) => (d.providers[0].avatar_id_pattern = "(")],
    ["help_url missing", (d) => delete d.providers[1].help_url],
    ["label number", (d) => (d.providers[1].avatar_id_label = 5)],
    ["conn status unknown", (d) => (d.connections[0].status = "good")],
    ["conn provider unknown", (d) => (d.connections[0].provider = "x")],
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
  assert.deepEqual(err({ provider: "bithuman" }), ["provider"]); // not available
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

test("panel: key input is a password field, no autofill, never rendered back", () => {
  assert.match(
    panel,
    /<input\s+type="password"\s+autoComplete="off"[\s\S]{0,300}value=\{form\.apiKey\}/,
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
  assert.match(panel, /canWrite && \(\s*<AddConnectionForm/);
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
  assert.equal(customAvatarLabel(platform), null);
  assert.equal(customAvatarLabel(own), "Avatar riêng · Simli");
  assert.equal(customAvatarLabel(odd), null); // unknown provider: still listed, no badge
  assert.equal(
    parseAvatarCatalog({ avatars: [{ ...base, custom: false, provider: "simli" }] })[0].custom,
    undefined,
  );
});
