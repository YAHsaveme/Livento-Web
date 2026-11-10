import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  costDayWindow,
  parseAdminSessionCosts,
} from "../src/features/platform-admin/sessionCostContracts.ts";
import {
  avatarUpperBoundNote,
  usdState,
} from "../src/features/platform-admin/sessionCostFormat.ts";
import {
  readAdminSessionCosts,
  readAdminTenantCosts,
} from "../src/features/platform-admin/client.ts";
import { parseAdminTenantCosts } from "../src/features/platform-admin/tenantCostContracts.ts";
import {
  avatarMarginText,
  avatarUsdText,
  avatarVndText,
  minutesText,
  reasonLabel,
  vndText,
} from "../src/features/platform-admin/tenantCostFormat.ts";
import {
  createSessionCostsQueryState,
  resolveSessionCostsQuery,
  sessionCostsQueryReducer,
  sessionCostsQueryKey,
  sessionCostsWindowKey,
} from "../src/features/platform-admin/sessionCostsQuery.ts";

const originalFetch = globalThis.fetch;
const from = "2026-10-01T00:00:00.000Z";
const to = "2026-10-08T00:00:00.000Z";
const unknown = (reason: string) => ({ availability: "unknown", reason, value: null });
const qty = (over = {}) => ({
  events: 0,
  input_tokens: null,
  output_tokens: null,
  characters: null,
  audio_ms: null,
  seconds: null,
  ...over,
});
const kind = (m: object, q = {}) => ({ ...m, quantities: qty(q), usage_source: null });
const row = () => ({
  tenant_id: "82000000-0000-4000-8000-000000000001",
  stream_session_id: "83000000-0000-4000-8000-000000000001",
  started_at: "2026-10-06T11:20:00.000Z",
  live_seconds: { availability: "available", reason: "recorded_source_value", value: 600 },
  kinds: {
    LLM: kind(
      { availability: "available", reason: "recorded_source_value", value: 0.5 },
      { events: 3, input_tokens: 1000, output_tokens: 200 },
    ),
    TTS: kind(unknown("rate_not_configured"), { events: 2, characters: 500 }),
    AVATAR: kind(unknown("no_cost_evidence")),
    LIVEKIT: kind(unknown("livekit_usd_not_measured")),
  },
  total_usd: { availability: "partial", reason: "kinds_missing", value: null },
  known_usd: 0.5,
  per_live_minute_usd: unknown("total_cost_incomplete"),
  missing_kinds: ["TTS", "AVATAR", "LIVEKIT"],
});
const response = () => ({
  window: { from, to },
  rates_version: null,
  currency: "USD",
  summary: {
    sessions: 1,
    total_usd: unknown("sessions_incomplete"),
    known_usd: 0.5,
    per_live_minute_usd: unknown("page_incomplete"),
    by_kind: {
      LLM: unknown("page_incomplete"),
      TTS: unknown("page_incomplete"),
      AVATAR: unknown("page_incomplete"),
      LIVEKIT: unknown("livekit_usd_not_measured"),
    },
    margin: unknown("plan_price_basis_not_configured"),
  },
  sessions: [row()],
  total: 1,
  limit: 25,
  offset: 0,
  next_offset: null,
  observed_at: to,
});
function jwt() {
  return `h.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "operator-a",
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
  ).toString("base64url")}.s`;
}
const bad = (mutate: (r: any) => void) => {
  const r: any = response();
  mutate(r);
  assert.throws(() => parseAdminSessionCosts(r), /INVALID_RESPONSE/);
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("session costs parser keeps unknown and partial as null, never 0", () => {
  const parsed = parseAdminSessionCosts(response());
  const s = parsed.sessions[0];
  assert.equal(s.kinds.TTS.value, null);
  assert.equal(s.kinds.AVATAR.quantities.seconds, null);
  assert.equal(s.total_usd.value, null);
  assert.equal(s.total_usd.availability, "partial");
  assert.equal(s.kinds.LLM.value, 0.5);
  assert.equal(parsed.rates_version, null);
});

test("session costs parser is strict about fields, types and states", () => {
  bad((r) => (r.extra = 1));
  bad((r) => (r.sessions[0].customer_email = "a@b.c"));
  bad((r) => (r.sessions[0].kinds.LLM.provider_payload = {}));
  bad((r) => delete r.sessions[0].kinds.LIVEKIT);
  bad((r) => (r.sessions[0].kinds.TTS.value = 0)); // unknown must carry null
  bad((r) => (r.sessions[0].total_usd.value = 1)); // partial must carry null
  bad((r) => (r.sessions[0].total_usd = { availability: "available", reason: "x", value: null }));
  bad((r) => (r.sessions[0].total_usd.availability = "known"));
  bad((r) => (r.sessions[0].kinds.LLM.quantities.input_tokens = "1000"));
  bad((r) => (r.sessions[0].kinds.LLM.quantities.input_tokens = -1));
  bad((r) => (r.sessions[0].kinds.AVATAR.quantities.seconds = Number.NaN));
  bad((r) => (r.sessions[0].known_usd = -0.1));
  bad((r) => (r.sessions[0].tenant_id = "tenant-1"));
  bad((r) => (r.sessions[0].missing_kinds = ["LLM", "LLM"]));
  bad((r) => (r.sessions[0].missing_kinds = ["CDN"]));
  bad((r) => (r.currency = "VND"));
  bad((r) => (r.next_offset = "25"));
  bad((r) => (r.limit = 101));
  bad((r) => (r.summary.sessions = 2));
  bad((r) => (r.summary.margin = { availability: "available", reason: "x", value: -1 }));
  bad((r) => (r.rates_version = 7));
  assert.throws(() => parseAdminSessionCosts(null), /INVALID_RESPONSE/);
  assert.throws(() => parseAdminSessionCosts([]), /INVALID_RESPONSE/);
});

test("session costs client sends only from/to/limit/offset and checks echoed scope", async () => {
  const seen: string[] = [];
  globalThis.fetch = async (url, init) => {
    seen.push(String(url));
    assert.equal(init?.method, "GET");
    assert.equal(init?.credentials, "omit");
    return Response.json(response());
  };
  await readAdminSessionCosts(
    jwt(),
    { from, to, limit: 25, offset: 0 },
    new AbortController().signal,
  );
  assert.deepEqual(seen, [
    `/api/v1/platform-admin/costs/sessions?${new URLSearchParams({ from, to, limit: "25", offset: "0" })}`,
  ]);
  // Window over 31 days is refused before any request.
  await assert.rejects(
    () =>
      readAdminSessionCosts(
        jwt(),
        { from: "2026-08-01T00:00:00.000Z", to, limit: 25, offset: 0 },
        new AbortController().signal,
      ),
    /INVALID_QUERY/,
  );
  assert.equal(seen.length, 1);
  // Echoed page that differs from the request is rejected.
  await assert.rejects(
    () =>
      readAdminSessionCosts(
        jwt(),
        { from, to, limit: 25, offset: 25 },
        new AbortController().signal,
      ),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  await assert.rejects(
    () =>
      readAdminSessionCosts(
        jwt(),
        { from, to: "2026-10-07T00:00:00.000Z", limit: 25, offset: 0 },
        new AbortController().signal,
      ),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  globalThis.fetch = async () => new Response("{}", { status: 503 });
  await assert.rejects(
    () =>
      readAdminSessionCosts(
        jwt(),
        { from, to, limit: 25, offset: 0 },
        new AbortController().signal,
      ),
    { status: 503 },
  );
});

test("session costs parser rejects rows started outside [from, to)", () => {
  bad((r) => (r.sessions[0].started_at = to)); // to is exclusive
  bad((r) => (r.sessions[0].started_at = "2026-09-30T23:59:59.999Z"));
  const ok: any = response();
  ok.sessions[0].started_at = from; // from is inclusive
  assert.equal(parseAdminSessionCosts(ok).sessions.length, 1);
});

test("usdState never shows a number for unknown or partial values", () => {
  assert.match(
    usdState({ availability: "available", reason: "r", value: 1.5 }),
    /1,50 USD \(ước tính\)/,
  );
  assert.equal(
    usdState({ availability: "available", reason: "r", value: 0 }).includes("0,00 USD"),
    true,
  );
  const u = usdState(unknown("rate_not_configured") as never);
  assert.match(u, /^Chưa có dữ liệu · chưa cấu hình đơn giá$/);
  assert.doesNotMatch(u, /\d/);
  const p = usdState({ availability: "partial", reason: "kinds_missing", value: null }, 0.5);
  assert.match(p, /^Một phần · đã biết 0,50 USD/);
  assert.match(usdState({ availability: "partial", reason: "zzz", value: null }), /^Một phần$/);
});

test("avatar upper-bound note requires a rate card and a positive available avatar cost", () => {
  const paid = { availability: "available" as const, reason: "rate_applied", value: 1.9 };
  const before = structuredClone(paid);
  assert.equal(
    avatarUpperBoundNote("2026-10-22.1-lemonslice-overage", paid),
    "Avatar tính theo giá vượt gói $0.19/phút cho mọi phút (cận trên), không phải hóa đơn tháng; phần lớn phút nằm trong gói đã trả",
  );
  assert.equal(avatarUpperBoundNote(null, paid), null);
  assert.equal(avatarUpperBoundNote("", paid), null);
  assert.equal(avatarUpperBoundNote("card", { ...paid, value: 0 }), null);
  assert.equal(avatarUpperBoundNote("card", { ...paid, value: null }), null);
  assert.equal(
    avatarUpperBoundNote("card", { ...paid, availability: "unknown", value: null }),
    null,
  );
  assert.equal(
    avatarUpperBoundNote("card", { ...paid, availability: "partial", value: null }),
    null,
  );
  assert.deepEqual(paid, before);
  assert.equal(usdState(paid), "1,90 USD (ước tính)");
});

test("day filter maps Vietnam days to a bounded UTC window", () => {
  const now = Date.parse("2026-10-21T10:00:00Z");
  assert.deepEqual(costDayWindow("2026-10-01", "2026-10-02", now), {
    from: "2026-09-30T17:00:00.000Z",
    to: "2026-10-02T17:00:00.000Z",
  });
  // Today: end is clamped to now, never the future.
  assert.equal(costDayWindow("2026-10-21", "2026-10-21", now)?.to, "2026-10-21T10:00:00.000Z");
  assert.equal(costDayWindow("2026-10-02", "2026-10-01", now), null);
  assert.equal(costDayWindow("2026-09-01", "2026-10-21", now), null); // > 31 days
  assert.equal(costDayWindow("2026-10-25", "2026-10-26", now), null); // all in the future
  assert.equal(costDayWindow("", "2026-10-01", now), null);
  assert.equal(costDayWindow("2026-13-01", "2026-13-02", now), null);
  assert.equal(costDayWindow("2026-02-30", "2026-03-01", now), null); // would roll into March
  assert.equal(costDayWindow("2026-10-01", "2026-04-31", now), null);
  assert.equal(costDayWindow("2025-02-29", "2025-03-01", now), null); // 2025 is not a leap year
  assert.notEqual(
    costDayWindow("2024-02-29", "2024-02-29", Date.parse("2024-03-05T00:00:00Z")),
    null,
  );
});

test("day filter window is stable with a captured reference time", () => {
  const capturedNow = Date.parse("2026-10-21T10:00:00Z");
  const first = costDayWindow("2026-10-21", "2026-10-21", capturedNow);

  assert.deepEqual(costDayWindow("2026-10-21", "2026-10-21", capturedNow), first);
});

test("retry keeps the active custom session-cost query and captured reference time", () => {
  const capturedNow = Date.parse("2026-10-21T10:00:00Z");
  const globalWindow = {
    from: "2026-10-20T17:00:00.000Z",
    to: "2026-10-21T10:00:00.000Z",
  };
  const filtered = sessionCostsQueryReducer(createSessionCostsQueryState(capturedNow), {
    type: "daysChanged",
    from: "2026-10-20",
    to: "2026-10-21",
    now: capturedNow,
  });
  const paged = sessionCostsQueryReducer(filtered, {
    type: "pageChanged",
    offset: 25,
    windowKey: sessionCostsWindowKey(globalWindow),
  });
  const beforeRetry = resolveSessionCostsQuery(paged, globalWindow);
  const retried = sessionCostsQueryReducer(paged, { type: "retry" });
  const refreshedGlobalWindow = {
    from: "2026-10-21T09:00:00.000Z",
    to: "2026-10-21T10:00:00.000Z",
  };

  assert.deepEqual(resolveSessionCostsQuery(retried, globalWindow), beforeRetry);
  assert.deepEqual(resolveSessionCostsQuery(retried, refreshedGlobalWindow), beforeRetry);
  assert.equal(retried.filterNow, capturedNow);
  assert.notEqual(
    sessionCostsQueryKey(beforeRetry, 7, paged.retry),
    sessionCostsQueryKey(beforeRetry, 7, retried.retry),
  );
});

test("the page offset resets when the shared default window moves on (no custom filter)", () => {
  const now = Date.parse("2026-10-21T10:00:00Z");
  const oldWindow = { from: "2026-10-20T10:00:00.000Z", to: "2026-10-21T10:00:00.000Z" };
  const newWindow = { from: "2026-10-20T11:00:00.000Z", to: "2026-10-21T11:00:00.000Z" };
  const paged = sessionCostsQueryReducer(createSessionCostsQueryState(now), {
    type: "pageChanged",
    offset: 25,
    windowKey: sessionCostsWindowKey(oldWindow),
  });

  assert.equal(resolveSessionCostsQuery(paged, oldWindow).offset, 25);
  assert.equal(resolveSessionCostsQuery(paged, newWindow).offset, 0);
  // the same default window keeps the page across re-renders and after a retry
  const retried = sessionCostsQueryReducer(paged, { type: "retry" });
  assert.equal(resolveSessionCostsQuery(retried, oldWindow).offset, 25);
});

test("a custom window keeps its page offset even when the shared window moves on", () => {
  const now = Date.parse("2026-10-21T10:00:00Z");
  const oldWindow = { from: "2026-10-20T10:00:00.000Z", to: "2026-10-21T10:00:00.000Z" };
  const newWindow = { from: "2026-10-20T11:00:00.000Z", to: "2026-10-21T11:00:00.000Z" };
  const filtered = sessionCostsQueryReducer(createSessionCostsQueryState(now), {
    type: "daysChanged",
    from: "2026-10-01",
    to: "2026-10-05",
    now,
  });
  const paged = sessionCostsQueryReducer(filtered, {
    type: "pageChanged",
    offset: 50,
    windowKey: sessionCostsWindowKey(oldWindow),
  });

  assert.equal(resolveSessionCostsQuery(paged, newWindow).offset, 50);
});

test("session costs UI uses the shared fault cards and renders no raw zero fallback", () => {
  const read = (p: string) =>
    readFileSync(new URL(`../src/features/platform-admin/${p}`, import.meta.url), "utf8");
  const panel = read("views/SessionCostsPanel.tsx");
  const section = read("views/SessionCostsSection.tsx");
  assert.match(panel, /OptionalDataCard/);
  assert.match(panel, /OptionalLoadingCard/);
  assert.match(section, /ErrorBoundary/);
  assert.match(panel, /Cần nhập cả hai ngày/);
  // Three separate truths per cost cell: measured, estimated from the rate card, not counted.
  assert.match(panel, /Đã đo[\s\S]*Ước tính[\s\S]*Chưa tính/);
  assert.match(panel, /không phải hóa đơn nhà cung cấp/);
  assert.match(panel, /Chi phí đã tính được/);
  assert.doesNotMatch(panel, /Lợi nhuận ước tính/);
  assert.match(panel, /Chưa có dữ liệu/);
  assert.doesNotMatch(panel, /\|\| 0|\?\? 0/);
  assert.doesNotMatch(panel, /dangerouslySetInnerHTML/);
});

// ---- costs/tenants (plan item 3.7) -------------------------------------------------------------------

const ok = (value: number, reason = "recorded_source_value") => ({
  availability: "available",
  reason,
  value,
});
const avatarBlock = (over: Record<string, unknown> = {}) => ({
  minutes: 31,
  usd: ok(5.89),
  known_usd: 5.89,
  vnd: ok(161975),
  revenue_vnd: 399000,
  margin_pct: ok(59.4),
  ...over,
});
const tenantRow = (avatar?: object) => ({
  tenant_id: "82000000-0000-4000-8000-000000000101",
  plan_code: "pro",
  sessions: 4,
  live_seconds: ok(3600),
  kinds: {
    LLM: kind(unknown("rate_not_configured")),
    TTS: kind(unknown("rate_not_configured")),
    AVATAR: kind(ok(5.89), { events: 1, seconds: 1860 }),
    LIVEKIT: kind(unknown("livekit_usd_not_measured")),
  },
  total_usd: { availability: "partial", reason: "kinds_missing", value: null },
  known_usd: 5.89,
  per_live_minute_usd: unknown("total_cost_incomplete"),
  missing_kinds: ["LLM", "TTS", "LIVEKIT"],
  ...(avatar ? { avatar } : {}),
});
const planRow = (avatar?: object) => ({
  plan_code: "pro",
  tenants: 1,
  sessions: 4,
  total_usd: { availability: "partial", reason: "kinds_missing", value: null },
  known_usd: 5.89,
  ...(avatar ? { avatar } : {}),
});
/** `withAvatar` false = the API before PR #168: no fx, no avatar anywhere. */
const tenantResponse = (withAvatar = true, avatar: object = avatarBlock()) => ({
  window: { from, to },
  rates_version: "mau-2026-10",
  currency: "USD",
  plan_source: "latest_paid_plan_order_before_window_end",
  ...(withAvatar ? { fx: { usd_vnd: 27500, status: "configured" } } : {}),
  summary: response().summary,
  by_plan: [planRow(withAvatar ? avatar : undefined)],
  tenants: [tenantRow(withAvatar ? avatar : undefined)],
  total: 1,
  truncated: false,
  limit: 25,
  offset: 0,
  next_offset: null,
  observed_at: to,
});
const tenantBad = (mutate: (r: any) => void, withAvatar = true) => {
  const r: any = tenantResponse(withAvatar);
  mutate(r);
  assert.throws(() => parseAdminTenantCosts(r), /INVALID_RESPONSE/);
};

test("tenant costs: the API before #168 (no fx, no avatar) still parses and shows nothing extra", () => {
  const data = parseAdminTenantCosts(tenantResponse(false));
  assert.equal(data.fx, undefined);
  assert.equal(data.tenants[0].avatar, undefined);
  assert.equal(data.by_plan[0].avatar, undefined);
  // Half-upgraded responses are refused: fx without avatar, or avatar without fx.
  tenantBad((r) => (r.fx = { usd_vnd: 27500, status: "configured" }), false);
  tenantBad((r) => (r.tenants[0].avatar = avatarBlock()), false);
  tenantBad((r) => delete r.by_plan[0].avatar);
});

test("tenant costs: the new shape parses strictly (fx + avatar on every plan and tenant)", () => {
  const data = parseAdminTenantCosts(tenantResponse());
  assert.equal(data.fx?.status, "configured");
  assert.equal(data.tenants[0].avatar?.vnd.value, 161975);
  assert.equal(data.by_plan[0].avatar?.minutes, 31);
  // Old strictness is kept: an unknown extra key at any level fails.
  tenantBad((r) => (r.extra = 1));
  tenantBad((r) => (r.fx.extra = 1));
  tenantBad((r) => (r.tenants[0].extra = 1));
  tenantBad((r) => (r.tenants[0].avatar.extra = 1));
  tenantBad((r) => (r.by_plan[0].extra = 1));
  tenantBad((r) => delete r.plan_source);
  tenantBad((r) => delete r.tenants[0].avatar.margin_pct);
  // Finite, known semantics.
  tenantBad((r) => (r.fx.usd_vnd = Number.NaN));
  tenantBad((r) => (r.fx.usd_vnd = 0));
  tenantBad((r) => (r.fx.status = "maybe"));
  tenantBad((r) => (r.tenants[0].avatar.revenue_vnd = -1));
  tenantBad((r) => (r.tenants[0].avatar.revenue_vnd = null));
  tenantBad((r) => (r.tenants[0].avatar.minutes = Number.POSITIVE_INFINITY));
  tenantBad((r) => (r.tenants[0].avatar.usd = ok(-1)));
  tenantBad((r) => (r.tenants[0].avatar.vnd = { availability: "unknown", reason: "x", value: 0 }));
  tenantBad((r) => (r.tenants[0].avatar.vnd.reason = "Bad Reason"));
  tenantBad((r) => (r.tenants[0].avatar.margin_pct.value = Number.NaN));
  tenantBad((r) => (r.tenants[0].tenant_id = "not-a-uuid"));
  tenantBad((r) => (r.currency = "VND"));
  tenantBad((r) => (r.limit = 101));
});

test("tenant costs: unknown values stay unknown (never 0), minutes may be null, margin may be negative", () => {
  const unknownAvatar = avatarBlock({
    minutes: null,
    usd: unknown("no_cost_evidence"),
    known_usd: null,
    vnd: unknown("avatar_usd_unknown"),
    revenue_vnd: 0,
    margin_pct: unknown("avatar_vnd_unknown"),
  });
  const data = parseAdminTenantCosts(tenantResponse(true, unknownAvatar));
  assert.equal(data.tenants[0].avatar?.minutes, null);
  assert.equal(data.tenants[0].avatar?.vnd.value, null);
  // A negative margin (avatar cost above revenue) is legitimate.
  const negative = avatarBlock({ margin_pct: ok(-57.14), revenue_vnd: 399000 });
  assert.equal(
    parseAdminTenantCosts(tenantResponse(true, negative)).tenants[0].avatar?.margin_pct.value,
    -57.14,
  );
  // ...but other money stays non-negative, and a margin cannot appear without revenue or a VND cost.
  tenantBad((r) => (r.tenants[0].avatar.usd = ok(-5)));
  tenantBad((r) => (r.tenants[0].avatar.revenue_vnd = 0));
  tenantBad((r) => (r.tenants[0].avatar.vnd = unknown("fx_rate_not_configured")));
  // The session-cost parser keeps refusing a negative margin.
  const session = response();
  session.summary.margin = { availability: "available", reason: "x", value: -1 };
  assert.throws(() => parseAdminSessionCosts(session), /INVALID_RESPONSE/);
});

test("tenant costs: fx not_configured allows no VND value", () => {
  const noFx = (r: any) => {
    r.fx = { usd_vnd: null, status: "not_configured" };
    const a = avatarBlock({
      vnd: unknown("fx_rate_not_configured"),
      margin_pct: unknown("avatar_vnd_unknown"),
    });
    r.tenants[0].avatar = a;
    r.by_plan[0].avatar = a;
  };
  const r: any = tenantResponse();
  noFx(r);
  const data = parseAdminTenantCosts(r);
  assert.equal(data.fx?.status, "not_configured");
  assert.equal(data.fx?.usd_vnd, null);
  // not_configured with a rate, or configured without one, or a VND figure under not_configured: all refused.
  tenantBad((x) => {
    noFx(x);
    x.fx.usd_vnd = 27500;
  });
  tenantBad((x) => (x.fx.usd_vnd = null));
  tenantBad((x) => {
    noFx(x);
    x.tenants[0].avatar.vnd = ok(1000);
  });
});

test("tenant costs: client path, query, echoed scope and the 31-day limit", async () => {
  const seen: string[] = [];
  globalThis.fetch = async (url, init) => {
    seen.push(String(url));
    assert.equal(init?.method, "GET");
    return Response.json(tenantResponse());
  };
  await readAdminTenantCosts(
    jwt(),
    { from, to, limit: 25, offset: 0 },
    new AbortController().signal,
  );
  assert.deepEqual(seen, [
    `/api/v1/platform-admin/costs/tenants?${new URLSearchParams({ from, to, limit: "25", offset: "0" })}`,
  ]);
  await assert.rejects(
    () =>
      readAdminTenantCosts(
        jwt(),
        { from: "2026-08-01T00:00:00.000Z", to, limit: 25, offset: 0 },
        new AbortController().signal,
      ),
    /INVALID_QUERY/,
  );
  await assert.rejects(
    () =>
      readAdminTenantCosts(
        jwt(),
        { from, to, limit: 25, offset: 25 },
        new AbortController().signal,
      ),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
});

test("tenant costs: formatting never turns unknown into 0 and labels the reasons", () => {
  const unknownAvatar = avatarBlock({
    minutes: null,
    usd: unknown("no_cost_evidence"),
    known_usd: null,
    vnd: unknown("fx_rate_not_configured"),
    revenue_vnd: 0,
    margin_pct: unknown("no_paid_revenue_in_window"),
  }) as any;
  assert.equal(minutesText(null), "Không rõ");
  assert.equal(minutesText(31), "31 phút");
  assert.match(avatarVndText(unknownAvatar), /^Không rõ \(chưa cấu hình tỷ giá\)$/);
  assert.match(avatarMarginText(unknownAvatar), /^Không rõ \(chưa có doanh thu trong kỳ\)$/);
  assert.match(avatarUsdText(unknownAvatar), /^Không rõ/);
  assert.equal(avatarMarginText(avatarBlock({ margin_pct: ok(-57.14) }) as any), "-57,14%");
  assert.equal(avatarMarginText(avatarBlock({ margin_pct: ok(0) }) as any), "0%");
  assert.match(vndText(161975), /^161\.975 VND$/);
  assert.match(
    avatarUsdText(
      avatarBlock({
        usd: { availability: "partial", reason: "tenants_incomplete", value: null },
        known_usd: 2.5,
      }) as any,
    ),
    /Không rõ \(có khách chưa đủ dữ liệu, đã biết 2,50 USD\)/,
  );
  // An unrecognised reason falls back to a generic label instead of leaking the raw code.
  assert.equal(reasonLabel("something_new"), "chưa có dữ liệu");
  assert.match(
    avatarUsdText(avatarBlock({ usd: unknown("avatar_usd_unknown") }) as any),
    /chưa tính được/,
  );
});

test("tenant costs UI: wired into the navigation, honest copy, no legacy word, accessible tables", () => {
  const read = (p: string) =>
    readFileSync(new URL(`../src/features/platform-admin/${p}`, import.meta.url), "utf8");
  const panel = read("views/TenantCostsPanel.tsx");
  const format = read("tenantCostFormat.ts");
  assert.match(read("AdminNavigation.tsx"), /\["cost-tenants", "Chi phí theo gói & khách"\]/);
  assert.match(read("PlatformAdminDashboard.tsx"), /activeView === "cost-tenants"/);
  assert.match(format, /Biên lợi nhuận chỉ trừ chi phí avatar \(cận trên\)/);
  assert.match(format, /Chưa cấu hình tỷ giá: chi phí VND không rõ/);
  for (const label of ["Phút avatar", "Chi phí avatar", "Doanh thu (VND)", "Biên lợi nhuận (%)"])
    assert.ok(panel.includes(label), label);
  for (const source of [panel, format, read("tenantCostContracts.ts")])
    assert.doesNotMatch(source, /credit/i);
  assert.match(panel, /<DataTable/);
  assert.match(panel, /caption=/);
  assert.doesNotMatch(panel, /dangerouslySetInnerHTML|\|\| 0|\?\? 0/);
});
