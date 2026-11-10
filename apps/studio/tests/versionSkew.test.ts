// Plan 6.5: Web and API are deployed one after the other, so either can be one release ahead.
// "newer API" = extra optional fields / extra enum values; "older API" = optional fields missing.
// Tolerant parsers are pinned tolerant. Strict-by-design parsers are pinned strict, so loosening or
// tightening them is a deliberate change (see 023-prep/BUSINESS_MODEL_2026-11/VERSION_SKEW_POLICY.md).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseWallet } from "../src/api/wallet.ts";
import { parseTTSVoices } from "../src/api/ttsVoices.ts";
import { parseAvatarCatalog } from "../src/api/avatarCatalog.ts";
import {
  parseConfig,
  parseOrder,
  parseBalances,
  statusLabel,
} from "../src/features/media-orders/model.ts";
import {
  parseConnection,
  parseConnectionList,
  parseCheck,
} from "../src/features/avatar-connections/adapter.ts";
import { parseTracking, parseSettings } from "../src/features/order-tracking/adapter.ts";
import {
  describeOrder,
  checkoutOrderDiffers,
  creditMinutes,
  checkoutErrorText,
} from "../src/customer/billingText.ts";
import { ApiError } from "../src/api/errors.ts";
import { parseAdminRevenueOrders } from "../src/features/platform-admin/contracts.ts";
import { parseAdminSessionCosts } from "../src/features/platform-admin/sessionCostContracts.ts";
import { parsePlan, parsePlanList } from "../src/features/platform-admin/planAdminContracts.ts";
import { parseAuditRows } from "../src/features/platform-admin/auditRowsContracts.ts";
import {
  parseCancelResult,
  parseRefundResult,
} from "../src/features/platform-admin/orderCommandsContracts.ts";
import {
  parseTeamOrder,
  parseNoteList,
} from "../src/features/platform-admin/mediaOrderContracts.ts";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const fixture = (p: string) =>
  JSON.parse(readFileSync(new URL(`./fixtures/${p}`, import.meta.url), "utf8"));
const extra = { new_optional_field: "x", nested_new: { a: 1 } };

// ---- customer-facing: tolerant of a NEWER API ----------------------------------------------

test("wallet: extra fields ignored; older API without lots/expiry still parses", () => {
  const bal = {
    remaining: 5,
    nearest_expires_at: null,
    lots: [{ id: "a", remaining: 5, expires_at: null, ...extra }],
    ...extra,
  };
  const w = parseWallet({ live_minutes: bal, photo_units: bal, video_units: bal, ...extra });
  assert.equal(w.photo_units.remaining, 5);
  assert.deepEqual(Object.keys(w), ["live_minutes", "photo_units", "video_units"]);
  const old = parseWallet({
    live_minutes: { remaining: 1 },
    photo_units: { remaining: 2 },
    video_units: { remaining: 3 },
  });
  assert.deepEqual(old.video_units, { remaining: 3, nearest_expires_at: null, lots: [] });
  // intentionally strict: a missing kind is a bad answer, never a silent zero
  assert.throws(() => parseWallet({ live_minutes: { remaining: 1 } }), /ví/);
});

test("media orders: extra fields, new status, new unit kind do not break the customer list", () => {
  const raw = {
    id: "o1",
    code: "A1",
    order_type: "photo",
    quantity: 2,
    status: "refund_review",
    refund_state: "later",
    unit_kind: "audio",
    ...extra,
    files: [{ id: "f", role: "future", status: "future", ...extra }],
    fix_request: { status: "future", ...extra },
    history: [{ type: "x", ...extra }],
  };
  const o = parseOrder(raw)!;
  assert.equal(o.status, "refund_review");
  assert.equal(statusLabel(o.status), "Đang xử lý"); // unknown status gets a neutral label
  assert.equal(o.refund_state, null);
  assert.equal(o.files[0].status, "ready");
  assert.equal(parseOrder({ id: "o2" })!.status, "new"); // older API: only id
  assert.equal(parseOrder({ no_id: true }), null);
  assert.equal(parseConfig({ enabled: true, ...extra }).enabled, true);
  assert.equal(parseConfig({ enabled: "yes" }).enabled, false); // garbage = feature off
  assert.deepEqual(parseBalances({ photo_units: { remaining: 3, ...extra }, ...extra }), {
    photo: 3,
    video: null,
  });
});

test("plans/topups pass through untouched and the billing text survives new or missing fields", () => {
  const plan: any = { code: "p", amount_vnd: 100, ...extra };
  assert.equal(creditMinutes(plan), null); // older API: no live_minutes at all
  assert.equal(creditMinutes({ live_minutes: 30, ...extra } as any), 30);
  const order: any = { plan_code: "p", amount_vnd: 100, credit_grant_ms: 0, ...extra };
  assert.equal(checkoutOrderDiffers(order, plan), false); // older order without photo/video units
  const view = describeOrder(
    { ...order, id: "1", tenant_id: "t", status: "refunded" } as any,
    { waitedMs: 0, productName: "x" } as any,
  );
  assert.equal(view.poll, false); // unknown status: safe "contact us" text, polling stops
  assert.equal(view.tone, "error");
  assert.match(checkoutErrorText(new ApiError("m", "BRAND_NEW_CODE", 400)), /Chưa thể hoàn tất/);
});

test("tts voices, avatar catalog: extra row fields ignored, old rows without optional fields kept", () => {
  const v = parseTTSVoices({
    available: true,
    ...extra,
    voices: [{ id: "v", name: "n", ...extra }],
  });
  assert.deepEqual(v.voices, [{ id: "v", name: "n" }]);
  const row = {
    id: "a",
    slug: "s",
    display_name: "n",
    gender: "f",
    language: "vi",
    sample_line: "hi",
    tier: "standard",
    eligible: true,
  };
  assert.equal(parseAvatarCatalog({ avatars: [{ ...row, ...extra }] }).length, 1);
  // a row with a new tier is dropped, the rest is still shown
  assert.equal(parseAvatarCatalog({ avatars: [{ ...row, tier: "ultra" }, row] }).length, 1);
});

test("order tracking / settings: unknown extra keys are ignored", () => {
  const fx = fixture("orderTracking/contract.json");
  const t = clone(fx.tracking_people);
  t.new_total = 1;
  t.per_code.forEach((r: any) => Object.assign(r, extra));
  t.coverage.new_field = 1;
  assert.equal(parseTracking(t).watermark, fx.tracking_people.watermark);
  const olderT = clone(fx.tracking_people);
  delete olderT.needs_info_total;
  delete olderT.needs_review_total;
  assert.equal(parseTracking(olderT).needs_info_total, null); // documented additive fields
  const s = clone(fx.settings);
  Object.assign(s, extra);
  assert.equal(parseSettings(s).enabled, fx.settings.enabled);
});

test("avatar connections: extra keys ignored; legacy provider rows dropped", () => {
  const fx = fixture("avatarConnections/contract.json");
  const c = clone(fx.list.connections[0]);
  Object.assign(c, extra);
  assert.equal(parseConnection(c).id, fx.list.connections[0].id);
  const list = clone(fx.list);
  Object.assign(list, extra);
  list.connections.push({ ...clone(fx.list.connections[0]), provider: "future_vendor" });
  assert.equal(parseConnectionList(list).connections.length, fx.list.connections.length);
  assert.equal(parseCheck({ ...fx.check, ...extra }).id, fx.check.id);
});

// ---- customer-facing: KNOWN hazards, pinned so a fix is a deliberate decision --------------

test("HAZARD (fail-closed on purpose): a new enum value in order tracking is an outage for that screen", () => {
  const fx = fixture("orderTracking/contract.json");
  const s = clone(fx.settings);
  s.session_status = "future_status";
  assert.throws(() => parseSettings(s), { code: "BAD_SHAPE" });
  const t = clone(fx.tracking_people);
  t.coverage.state = "future_state";
  assert.throws(() => parseTracking(t), { code: "BAD_SHAPE" });
  const a = fixture("avatarConnections/contract.json");
  assert.throws(() => parseCheck({ ...a.check, code: "future_code" }), { code: "BAD_SHAPE" });
  const conn = { ...a.list.connections[0], status: "rate_limited" }; // BYOK flag is off by default
  assert.throws(() => parseConnectionList({ ...a.list, connections: [conn] }), {
    code: "BAD_SHAPE",
  });
});

// ---- platform-admin: strict by design (money / audit); pinned so skew is visible ------------

const from = "2026-10-01T00:00:00.000Z";
const to = "2026-10-08T00:00:00.000Z";
const order = {
  order_id: "81000000-0000-4000-8000-000000000001",
  created_at: from,
  paid_at: from,
  status: "paid",
  amount_vnd: 990000,
  currency: "VND",
  provider: "payos",
  plan_code: "topup_60",
  product_kind: "topup",
  credit_grant_status: "granted",
  paid_after_expiry: false,
  merchant_id: "82000000-0000-4000-8000-000000000001",
  workspace_name: "x",
  customer_email_masked: "c***@e***.com",
};
const rev = {
  window: { from, to },
  items: [order],
  total: 1,
  limit: 25,
  offset: 0,
  order_status: "",
  credit_grant: "",
  time_zone: "Asia/Ho_Chi_Minh",
  observed_at: to,
};

test("admin revenue orders: older API (no refund fields) parses; newer API (new key or status) is rejected on purpose", () => {
  assert.equal(parseAdminRevenueOrders(rev).items.length, 1); // refund_state/refund_amount_vnd optional
  const withRefund = {
    ...rev,
    items: [{ ...order, refund_state: "refunded", refund_amount_vnd: 5 }],
  };
  assert.equal(parseAdminRevenueOrders(withRefund).items.length, 1);
  for (const bad of [
    { ...rev, items: [{ ...order, new_field: 1 }] },
    { ...rev, items: [{ ...order, status: "refunded" }] },
    { ...rev, items: [{ ...order, refund_state: "partial" }] },
    { ...rev, new_root: 1 },
  ])
    assert.throws(() => parseAdminRevenueOrders(bad), /INVALID_RESPONSE/);
});

test("admin session costs: exact keys, so a newer API with extra cost fields (e.g. avatar/fx) is rejected on purpose", () => {
  const unk = (reason: string) => ({ availability: "unknown", reason, value: null });
  const q = {
    events: 0,
    input_tokens: null,
    output_tokens: null,
    characters: null,
    audio_ms: null,
    seconds: null,
  };
  const kind = () => ({ ...unk("no_cost_evidence"), quantities: { ...q }, usage_source: null });
  const row = () => ({
    tenant_id: "82000000-0000-4000-8000-000000000001",
    stream_session_id: "83000000-0000-4000-8000-000000000001",
    started_at: from,
    live_seconds: { availability: "available", reason: "recorded_source_value", value: 600 },
    kinds: { LLM: kind(), TTS: kind(), AVATAR: kind(), LIVEKIT: kind() },
    total_usd: unk("kinds_missing"),
    known_usd: null,
    per_live_minute_usd: unk("total_cost_incomplete"),
    missing_kinds: [],
  });
  const res = (): any => ({
    window: { from, to },
    rates_version: null,
    currency: "USD",
    summary: {
      sessions: 1,
      total_usd: unk("x"),
      known_usd: null,
      per_live_minute_usd: unk("x"),
      by_kind: { LLM: unk("x"), TTS: unk("x"), AVATAR: unk("x"), LIVEKIT: unk("x") },
      margin: unk("x"),
    },
    sessions: [row()],
    total: 1,
    limit: 25,
    offset: 0,
    next_offset: null,
    observed_at: to,
  });
  assert.equal(parseAdminSessionCosts(res()).sessions.length, 1);
  const rowExtra = res();
  rowExtra.sessions[0].avatar_fx = { rate: 1 };
  assert.throws(() => parseAdminSessionCosts(rowExtra), /INVALID_RESPONSE/);
  const rootExtra = res();
  rootExtra.fx_rate = 25000;
  assert.throws(() => parseAdminSessionCosts(rootExtra), /INVALID_RESPONSE/);
});

test("admin plans / audit rows / notes / cancel: extra fields tolerated, missing required rejected", () => {
  const plan = {
    code: "p1",
    name: "n",
    description: "d",
    amount_vnd: 1,
    original_amount_vnd: 1,
    product_kind: "plan",
    billing_period_unit: "month",
    validity_days: 30,
    live_minutes: 1,
    photo_units: 1,
    video_units: 1,
    is_active: true,
    is_featured: false,
    checkout_enabled: true,
    sort_order: 1,
    updated_at: from,
  };
  assert.deepEqual(parsePlan({ ...plan, ...extra }), plan); // projected: unknown keys dropped
  assert.equal(parsePlanList({ items: [{ ...plan, ...extra }], ...extra }).length, 1);
  const { photo_units: _omit, ...older } = plan;
  assert.throws(() => parsePlan(older), /INVALID_PLAN/); // a Web needing a field the API lacks fails closed
  const row = { id: "r", route: "x", outcome: "ok", event_count: 1, recorded_at: from };
  const page = parseAuditRows({
    items: [{ ...row, ...extra, outcome: "future_outcome" }],
    limit: 10,
    offset: 0,
    ...extra,
  });
  assert.equal(page.items[0].outcome, "future_outcome"); // outcome is free text
  const note = { id: 1, author: "a", text: "t", created_at: from };
  assert.equal(
    parseNoteList({ success: true, data: { notes: [{ ...note, ...extra }], ...extra } }).length,
    1,
  );
  const id = "81000000-0000-4000-8000-000000000001";
  assert.equal(
    parseCancelResult({ order_id: id, status: "future", replayed: false, ...extra }).status,
    "future",
  );
  assert.throws(
    () => parseRefundResult({ order_id: id, state: "partially_refunded" }),
    /INVALID_RESPONSE/,
  );
  const mo = {
    id,
    tenant_id: id,
    code: "c",
    order_type: "photo",
    quantity: 1,
    units_charged: 1,
    unit_kind: "photo",
    status: "new",
    form: {},
    created_at: from,
  };
  assert.equal(parseTeamOrder({ ...mo, ...extra }).id, id);
  // enum: the whole page fails on a status this build does not know
  assert.throws(() => parseTeamOrder({ ...mo, status: "future_status" }), /INVALID_MEDIA_ORDER/);
});
