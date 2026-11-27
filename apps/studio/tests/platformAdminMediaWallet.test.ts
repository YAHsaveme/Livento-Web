import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import * as wallet from "../src/features/platform-admin/walletContracts.ts";
import * as credit from "../src/features/platform-admin/creditContracts.ts";
import { createCreditWorkflow } from "../src/features/platform-admin/creditWorkflow.ts";
import * as orders from "../src/features/platform-admin/mediaOrderContracts.ts";
import {
  createMediaOrdersApi,
  mediaOrderErrorText,
} from "../src/features/platform-admin/mediaOrdersApi.ts";
import { createMockMediaOrdersApi } from "../src/features/platform-admin/mediaOrdersMock.ts";
import { parseRevenuePlans } from "../src/features/platform-admin/revenuePlansContracts.ts";
import { readRevenueByPlan, readTenantWallets } from "../src/features/platform-admin/client.ts";

const tenant = "71000000-0000-4000-8000-000000000001";
const orderId = "7a000000-0000-4000-8000-000000000001";
const fileId = "7c000000-0000-4000-8000-000000000001";
const at = "2026-11-09T02:00:00Z";
const token = `h.${Buffer.from(JSON.stringify({ role: "platform_admin", token_type: "platform_admin", iss: "livento-platform-admin", aud: "livento-platform-admin-api", sub: tenant, exp: Date.now() / 1000 + 600 })).toString("base64url")}.s`;
const source = (name: string) =>
  readFileSync(new URL(`../src/features/platform-admin/${name}`, import.meta.url), "utf8");

const side = (unit: string, balance: number, lots: unknown[] = []) => ({
  unit,
  balance,
  nearest_expires_at: balance ? "2026-12-01T00:00:00Z" : null,
  lots_truncated: false,
  lots,
  ledger: [],
});
const lot = {
  id: fileId,
  source: { type: "order", ref: "x" },
  granted: 20,
  remaining: 12,
  available_at: at,
  expires_at: "2026-12-01T00:00:00Z",
  status: "active",
};
const wallets = {
  tenant_id: tenant,
  observed_at: at,
  minutes: side("ms", 90 * 60000),
  photo_units: side("units", 12, [lot]),
  video_units: side("units", 0),
};
const rawOrder = (patch: Record<string, unknown> = {}) => ({
  id: orderId,
  code: "AB12CD34",
  order_type: "photo",
  quantity: 3,
  units_charged: 3,
  unit_kind: "photo",
  status: "new",
  tenant_id: tenant,
  created_by: tenant,
  form: { product_name: "Kem", reference_urls: ["https://a.example"] },
  created_at: at,
  updated_at: at,
  files: [
    {
      id: fileId,
      role: "input",
      file_name: "a.jpg",
      content_type: "image/jpeg",
      size_bytes: 10,
      status: "ready",
      created_at: at,
    },
  ],
  history: [{ type: "created", created_at: at, actor_kind: "customer", actor_id: "secret-id" }],
  ...patch,
});
const ok = (data: unknown) => ({ success: true, data });

// Runs `work` against a scripted fetch and returns the requests it made.
async function withFetch(
  replies: Array<{ status?: number; body?: unknown }>,
  work: () => Promise<unknown>,
) {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const reply = replies.shift() ?? { status: 500 };
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  }) as typeof fetch;
  try {
    await work();
  } finally {
    globalThis.fetch = original;
  }
  return calls;
}

test("wallets parse the three balances and show lots with expiry; bad shapes fail closed", () => {
  const parsed = wallet.parseTenantWallets(wallets);
  assert.equal(
    wallet.walletAmount("minutes", parsed.minutes.balance, parsed.minutes.unit),
    "90 phút live",
  );
  assert.equal(wallet.walletAmount("photo", 12, "units"), "12 lượt ảnh");
  assert.equal(wallet.walletAmount("video", 0, "units"), "0 lượt video");
  assert.match(wallet.walletExpiry(parsed.photo_units), /hết hạn gần nhất 0?1\/12\/2026/);
  assert.equal(wallet.walletExpiry(parsed.video_units), "không có hạn");
  assert.equal(parsed.photo_units.lots[0].remaining, 12);
  // The movement ledger carries actor ids; it never reaches the view model.
  assert.equal("ledger" in parsed.minutes, false);
  for (const bad of [
    { ...wallets, photo_units: side("ms", 1) },
    { ...wallets, minutes: { ...side("ms", 1), balance: "1" } },
    { ...wallets, tenant_id: "not-a-uuid" },
    { ...wallets, video_units: { ...side("units", 1), lots: [{ ...lot, status: "weird" }] } },
  ])
    assert.throws(() => wallet.parseTenantWallets(bad));
});

test("wallet read uses the wallets route and refuses another tenant's answer", async () => {
  const calls = await withFetch([{ body: wallets }], async () => {
    assert.equal(
      (await readTenantWallets(token, tenant, new AbortController().signal)).tenant_id,
      tenant,
    );
  });
  assert.match(calls[0].url, new RegExp(`/platform-admin/tenants/${tenant}/wallets$`));
  await withFetch(
    [{ body: { ...wallets, tenant_id: "72000000-0000-4000-8000-000000000001" } }],
    async () => {
      await assert.rejects(
        readTenantWallets(token, tenant, new AbortController().signal),
        /MISMATCHED/,
      );
    },
  );
});

test("manual commands: unit wallets, deduct, refund, expiry and trial follow the contract", () => {
  const base = { tenant_id: tenant, reason: "Bù lỗi đơn" };
  // The original minute grant keeps its exact shape.
  assert.deepEqual(credit.parseCreditInput({ ...base, minutes: 5 }), { ...base, minutes: 5 });
  assert.deepEqual(credit.parseCreditInput({ ...base, wallet: "photo", units: 10 }), {
    ...base,
    wallet: "photo",
    units: 10,
  });
  assert.equal(
    credit.parseCreditInput({ ...base, wallet: "video", units: 2, action: "refund" }).action,
    "refund",
  );
  assert.equal(credit.parseCreditInput({ ...base, minutes: 5, action: "deduct" }).action, "deduct");
  assert.deepEqual(
    credit.parseCreditInput({ ...base, trial: true, confirm_duplicate_trial: true }),
    {
      ...base,
      trial: true,
      confirm_duplicate_trial: true,
    },
  );
  assert.equal(
    credit.parseCreditInput({
      ...base,
      wallet: "photo",
      units: 1,
      expires_at: "2026-12-31T16:59:59Z",
    }).expires_at,
    "2026-12-31T16:59:59Z",
  );
  for (const bad of [
    { ...base, minutes: 5, action: "refund" }, // minutes cannot be refunded
    { ...base, minutes: 5, units: 3 },
    { ...base, wallet: "photo", minutes: 5 },
    { ...base, wallet: "photo", units: 0 },
    { ...base, wallet: "photo", units: 5001 },
    { ...base, wallet: "gems", units: 1 },
    { ...base, wallet: "photo", units: 1, trial: true },
    { ...base, trial: true, minutes: 10 },
    { ...base, trial: true, expires_at: "2026-12-31T00:00:00Z" },
    { ...base, minutes: 5, confirm_duplicate_trial: true },
    { ...base, wallet: "photo", units: 1, action: "deduct", expires_at: "2026-12-31T00:00:00Z" },
    { ...base, wallet: "photo", units: 1, expires_at: "never" },
  ])
    assert.throws(() => credit.parseCreditInput(bad), /INVALID_CREDIT_INPUT/, JSON.stringify(bad));
});

test("commands read back: a unit command has units and no minutes; trial minutes are fixed by the server", () => {
  const raw = {
    id: fileId,
    tenant_id: tenant,
    reason: "Bù lỗi đơn",
    status: "draft",
    created_at: at,
    updated_at: at,
    amount_ms: 0,
    minutes: 0,
    wallet: "photo",
    action: "grant",
    amount_units: 10,
  };
  const unit = credit.parseCreditCommand({ command: raw });
  assert.deepEqual([unit.wallet, unit.units, unit.minutes, unit.amount_ms], ["photo", 10, 0, 0]);
  assert.throws(() => credit.parseCreditCommand({ command: { ...raw, amount_units: 0 } }));
  const trial = credit.parseCreditCommand({
    command: {
      ...raw,
      wallet: "minutes",
      minutes: 10,
      amount_ms: 600000,
      amount_units: undefined,
      trial: true,
    },
  });
  assert.equal(trial.trial, true);
  assert.equal(trial.minutes, 10);
});

test("the workflow sends wallet, action and expiry, and a refused trial leaves nothing uncertain", async () => {
  const sent: unknown[] = [];
  const command = credit.parseCreditCommand({
    command: {
      id: fileId,
      tenant_id: tenant,
      reason: "Bù lỗi đơn",
      status: "draft",
      created_at: at,
      updated_at: at,
      amount_ms: 0,
      minutes: 0,
      wallet: "video",
      action: "deduct",
      amount_units: 2,
    },
  });
  let refuse = false;
  const flow = createCreditWorkflow(
    {
      summary: async () => ({ balance_ms: 0, granted_ms: 0, used_ms: 0, outstanding_lease_ms: 0 }),
      create: async (input: unknown) => {
        sent.push(input);
        if (refuse)
          throw Object.assign(new Error("x"), { status: 409, code: "TRIAL_ALREADY_GRANTED" });
        return command;
      },
      dispatch: async () => command,
      reconcile: async () => command,
      read: async () => command,
    },
    () => {},
  );
  await flow.lookup(tenant);
  await flow.create(2, "Bù lỗi đơn", { wallet: "video", action: "deduct" });
  assert.deepEqual(sent[0], {
    tenant_id: tenant,
    reason: "Bù lỗi đơn",
    wallet: "video",
    action: "deduct",
    units: 2,
  });
  // A refused trial is not an uncertain write: the operator can adjust and try again.
  let last: any;
  const retry = createCreditWorkflow(
    {
      summary: async () => ({ balance_ms: 0, granted_ms: 0, used_ms: 0, outstanding_lease_ms: 0 }),
      create: async () => {
        throw Object.assign(new Error("x"), { status: 409, code: "TRIAL_ALREADY_GRANTED" });
      },
      dispatch: async () => command,
      reconcile: async () => command,
      read: async () => command,
    },
    (s) => (last = s),
  );
  refuse = true;
  await retry.lookup(tenant);
  await retry.create(0, "Dùng thử", { trial: true });
  assert.equal(last.uncertain, false);
  assert.match(last.error, /dùng thử/);
});

test("team orders parse, hide operator ids and allow only the actions the status permits", () => {
  const order = orders.parseTeamOrder(rawOrder());
  assert.equal(order.units_charged, 3);
  assert.equal(JSON.stringify(order).includes("secret-id"), false);
  assert.equal(JSON.stringify(order).includes("created_by"), false);
  const can = (status: string, extra: Record<string, unknown> = {}) =>
    orders.orderActions(orders.parseTeamOrder(rawOrder({ status, ...extra })));
  assert.deepEqual(
    Object.entries(can("new"))
      .filter(([, v]) => v)
      .map(([k]) => k),
    ["claim", "refund"],
  );
  assert.equal(
    can("in_progress").upload && can("in_progress").deliver && can("in_progress").needsInfo,
    true,
  );
  assert.equal(can("redo_in_progress").upload, true);
  assert.equal(can("needs_info").deliver, false);
  assert.equal(can("delivered").decideFix, false);
  assert.equal(
    can("delivered", {
      fix_request: { reason: "image_defect", status: "requested", created_at: at },
    }).decideFix,
    true,
  );
  assert.equal(can("refunded").refund, false);
  assert.equal(Object.values(can("cancelled")).some(Boolean), false);
  assert.throws(() => orders.parseTeamOrder(rawOrder({ status: "paid" })));
  assert.throws(() => orders.parseTeamOrderEnvelope({ success: false }));
  assert.equal(
    orders.parseTeamOrderPage(ok({ orders: [rawOrder()], limit: 25, offset: 0, has_more: true }))
      .has_more,
    true,
  );
});

test("result files follow the per-type rule before anything is uploaded", () => {
  const png = { name: "a.png", type: "image/png", size: 1000 };
  assert.equal(orders.resultFileProblem("photo", png), "");
  assert.match(
    orders.resultFileProblem("photo", { ...png, type: "video/mp4" }),
    /đơn ảnh chỉ nhận/,
  );
  assert.match(orders.resultFileProblem("photo", { ...png, size: 26 << 20 }), /25 MB/);
  assert.equal(
    orders.resultFileProblem("video", { name: "v.mp4", type: "video/mp4", size: 299 << 20 }),
    "",
  );
  assert.match(
    orders.resultFileProblem("video", { name: "v.mp4", type: "video/mp4", size: 301 << 20 }),
    /300 MB/,
  );
  assert.match(orders.resultFileProblem("video", png), /đơn video chỉ nhận/);
});

test("the orders client lists, claims and maps owner error codes to Vietnamese", async () => {
  const api = createMediaOrdersApi(token);
  const calls = await withFetch(
    [
      { body: ok({ orders: [rawOrder()], limit: 25, offset: 25, has_more: false }) },
      { body: ok(rawOrder({ status: "in_progress" })) },
    ],
    async () => {
      const page = await api.list(
        { status: "new,needs_info", assignee: "unassigned", sort: "oldest", limit: 25, offset: 25 },
        new AbortController().signal,
      );
      assert.equal(page.orders[0].code, "AB12CD34");
      assert.equal((await api.claim(orderId)).status, "in_progress");
    },
  );
  assert.match(
    calls[0].url,
    /\/platform-admin\/media-orders\?limit=25&offset=25&status=new%2Cneeds_info&assignee=unassigned&sort=oldest$/,
  );
  assert.equal(calls[1].init.method, "POST");
  assert.match(calls[1].url, new RegExp(`/media-orders/${orderId}/claim$`));
  assert.equal((calls[1].init.headers as Record<string, string>).Authorization, `Bearer ${token}`);
  await withFetch(
    [
      {
        status: 409,
        body: { success: false, error: { code: "ORDER_ALREADY_CLAIMED", message: "x" } },
      },
    ],
    async () => {
      await assert.rejects(api.claim(orderId), (e: Error) => {
        assert.match(mediaOrderErrorText(e), /đã có người khác nhận/);
        return true;
      });
    },
  );
  await withFetch(
    [{ status: 403, body: { error: { code: "PLATFORM_ADMIN_INSUFFICIENT_SCOPE", message: "x" } } }],
    async () => {
      await assert.rejects(
        api.list({ limit: 25, offset: 0 }, new AbortController().signal),
        (e: Error) => {
          assert.match(mediaOrderErrorText(e), /chưa được cấp quyền/);
          return true;
        },
      );
    },
  );
  assert.doesNotMatch(mediaOrderErrorText(new Error("boom")), /boom/);
  // Without an operator session nothing is sent.
  const none = await withFetch([], async () => {
    await assert.rejects(createMediaOrdersApi("bad").claim(orderId));
  });
  assert.equal(none.length, 0);
});

test("results go presign, PUT, then attach; a bad file stops everything before the network", async () => {
  const api = createMediaOrdersApi(token);
  const target = orders.parseTeamOrder(rawOrder({ status: "in_progress" }));
  const file = new File(["x".repeat(10)], "kq.png", { type: "image/png" });
  const calls = await withFetch(
    [
      {
        status: 201,
        body: ok({
          file_id: fileId,
          upload_url: "https://store.example/put",
          method: "PUT",
          headers: { "Content-Type": "image/png" },
          expires_at: at,
        }),
      },
      { status: 200 },
      { body: ok(rawOrder({ status: "in_progress" })) },
    ],
    async () => {
      let done = 0;
      await api.uploadResults(target, [file], (n) => (done = n));
      assert.equal(done, 1);
    },
  );
  assert.match(calls[0].url, /\/result-uploads$/);
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    file_name: "kq.png",
    content_type: "image/png",
    size_bytes: 10,
  });
  assert.equal(calls[1].url, "https://store.example/put");
  assert.equal(calls[1].init.method, "PUT");
  assert.equal(calls[1].init.credentials, "omit");
  assert.match(calls[2].url, /\/results$/);
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), { file_ids: [fileId] });
  const none = await withFetch([], async () => {
    await assert.rejects(
      api.uploadResults(target, [file, new File(["x"], "v.mp4", { type: "video/mp4" })], () => {}),
      (e: Error) => {
        assert.match(mediaOrderErrorText(e), /v\.mp4: đơn ảnh chỉ nhận/);
        return true;
      },
    );
  });
  assert.equal(none.length, 0);
  // A storage refusal surfaces as a storage message and nothing is attached.
  const failed = await withFetch(
    [
      {
        status: 201,
        body: ok({
          file_id: fileId,
          upload_url: "https://store.example/put",
          method: "PUT",
          headers: {},
          expires_at: at,
        }),
      },
      { status: 403 },
    ],
    async () => {
      await assert.rejects(
        api.uploadResults(target, [file], () => {}),
        (e: Error) => /Kho lưu trữ/.test(mediaOrderErrorText(e)),
      );
    },
  );
  assert.equal(failed.length, 2);
});

test("download links must be https and deliver, fix decision and refund send the contract bodies", async () => {
  const api = createMediaOrdersApi(token);
  await withFetch(
    [{ body: ok({ url: "http://insecure.example/x", file_name: "a", expires_at: at }) }],
    async () => {
      await assert.rejects(
        api.downloadUrl(orderId, fileId, new AbortController().signal),
        /INVALID_DOWNLOAD_URL/,
      );
    },
  );
  const calls = await withFetch(
    [
      { body: ok(rawOrder({ status: "delivered" })) },
      { body: ok(rawOrder()) },
      { body: ok(rawOrder()) },
      { body: ok(rawOrder({ status: "refunded" })) },
    ],
    async () => {
      await api.deliver(orderId, "Giao nhé");
      await api.decideFix(orderId, "accept", "");
      await api.decideFix(orderId, "reject", "Khách đổi ý sau khi giao");
      await api.refund(orderId, "Giao trễ");
    },
  );
  assert.deepEqual(
    calls.map((c) => c.url.split("/").pop()),
    ["deliver", "fix-decision", "fix-decision", "refund"],
  );
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { note: "Giao nhé" });
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { decision: "accept" });
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), {
    decision: "reject",
    reason: "Khách đổi ý sau khi giao",
  });
  assert.deepEqual(JSON.parse(String(calls[3].init.body)), { reason: "Giao trễ" });
});

test("the preview queue follows the same transitions", async () => {
  const api = createMockMediaOrdersApi();
  const signal = new AbortController().signal;
  const list = await api.list({ status: "new", limit: 25, offset: 0 }, signal);
  assert.equal(list.orders.length, 2);
  const claimed = await api.claim(list.orders[0].id);
  assert.equal(claimed.status, "in_progress");
  assert.equal((await api.list({ status: "new", limit: 25, offset: 0 }, signal)).orders.length, 1);
  assert.equal((await api.refund(claimed.id, "Giao trễ")).status, "refunded");
});

test("revenue by plan parses rows and totals and reads the route with the page window", async () => {
  const row = (code: string) => ({
    plan_code: code,
    product_kind: code === "*" ? "*" : "plan",
    paid_count: 4,
    total_vnd: 1596000,
    refunded_count: 1,
    refunded_vnd: 399000,
    net_vnd: 1197000,
    photo_units_sold: 40,
    video_units_sold: 0,
  });
  const raw = {
    window: { from: at, to: "2026-11-10T02:00:00Z" },
    items: [row("photo_10")],
    totals: row("*"),
    units_used: { photo_units: -2, video_units: 1 },
  };
  const parsed = parseRevenuePlans(raw);
  assert.equal(parsed.items[0].net_vnd, 1197000);
  assert.equal(parsed.units_used.photo_units, -2);
  assert.equal(parsed.total_groups, undefined);
  assert.equal(parseRevenuePlans({ ...raw, total_groups: 1 }).total_groups, 1);
  assert.throws(() => parseRevenuePlans({ ...raw, total_groups: 501 }));
  const capped = parseRevenuePlans({
    ...raw,
    items: Array.from({ length: 500 }, (_, index) => row(String(index))),
    total_groups: 501,
    totals: { ...row("*"), paid_count: 2004 },
  });
  assert.equal(capped.items.length, 500);
  assert.equal(capped.total_groups, 501);
  assert.equal(capped.totals.paid_count, 2004);
  assert.throws(() => parseRevenuePlans({ ...raw, items: [{ ...row("x"), net_vnd: "1" }] }));
  assert.throws(() => parseRevenuePlans({ ...raw, totals: undefined }));
  const calls = await withFetch([{ body: raw }], async () => {
    await readRevenueByPlan(token, raw.window, new AbortController().signal);
  });
  assert.match(calls[0].url, /\/platform-admin\/revenue\/plans\?from=2026-11-09T02%3A00%3A00Z&to=/);
});

test("no admin source shows the word credit; internal ids and comments are exempt", () => {
  const root = new URL("../src/features/platform-admin/", import.meta.url);
  const files = (dir: URL): URL[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? files(new URL(`${e.name}/`, dir))
        : /\.(tsx?)$/.test(e.name)
          ? [new URL(e.name, dir)]
          : [],
    );
  const exempt = [/"credit"/g, /\bcredit\??:/g, /\.credit\b/g, /credit-costs/g, /\s\/\/\s.*$/];
  const hits: string[] = [];
  for (const file of files(root))
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (/^\s*(\/?\*|\/\/)/.test(line)) return;
        const rest = exempt.reduce((l, re) => l.replace(re, ""), line);
        if (/(^|[^\w-])credit([^\w-]|$)/i.test(rest))
          hits.push(`${file.pathname.split("/").pop()}:${i + 1}`);
      });
  assert.deepEqual(hits, []);
  const nav = source("AdminNavigation.tsx");
  assert.match(nav, /\["media-orders", "Đơn ảnh và video"\]/);
  assert.match(nav, /\["credit-costs", "Số dư ví"\]/);
});

test("review: the customer's reply in an info_replied event is kept as plain text", () => {
  const order = orders.parseTeamOrder(
    rawOrder({
      history: [
        {
          type: "info_replied",
          created_at: at,
          actor_kind: "customer",
          actor_id: "x",
          detail: { message: "<b>Logo xanh</b>", files: 1, secret: "s" },
        },
        {
          type: "claimed",
          created_at: at,
          actor_kind: "operator",
          actor_id: "x",
          detail: { message: 5 },
        },
      ],
    }),
  );
  assert.equal(order.history[0].message, "<b>Logo xanh</b>");
  assert.equal(order.history[1].message, "");
  assert.equal(JSON.stringify(order).includes("secret"), false);
  assert.match(source("views/MediaOrdersView.tsx"), /\{h\.message \? \(/);
});

test("review: refund state is kept; only done counts as finished and pending can be retried", async () => {
  const pending = orders.parseTeamOrder(
    rawOrder({ status: "refunded", refund_state: "pending", refund_reason: "Giao trễ" }),
  );
  assert.equal(pending.refund_state, "pending");
  assert.equal(orders.orderActions(pending).refund, true);
  const done = orders.parseTeamOrder(rawOrder({ status: "refunded", refund_state: "done" }));
  assert.equal(orders.orderActions(done).refund, false);
  assert.equal(orders.parseTeamOrder(rawOrder()).refund_state, null);
  const view = source("views/MediaOrdersView.tsx");
  assert.match(view, /order\.refund_state === "done"/);
  assert.match(view, /Thử hoàn lượt lại/);
  assert.doesNotMatch(view, /"Đã hoàn lượt và đóng đơn\."\)/);
  // The retry repeats the same refund command, which the server treats as idempotent.
  const calls = await withFetch(
    [{ body: ok(rawOrder({ status: "refunded", refund_state: "done" })) }],
    async () => {
      const result = await createMediaOrdersApi(token).refund(orderId, "Giao trễ");
      assert.equal(result.refund_state, "done");
    },
  );
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { reason: "Giao trễ" });
});

test("review: wallet commands keep expiry, validity, consume key and ref but never the grant key", () => {
  const raw = {
    id: fileId,
    tenant_id: tenant,
    reason: "Hoàn lỗi",
    status: "draft",
    created_at: at,
    updated_at: at,
    amount_ms: 0,
    minutes: 0,
    wallet: "photo",
    action: "refund",
    amount_units: 3,
    expires_at: "2026-12-31T16:59:59Z",
    consume_key: "req-123",
    ref: "ORDER-1",
    grant_key: "admin:secret",
    validity_seconds: 604800,
    duplicate_trial_confirmed: true,
  };
  const c = credit.parseCreditCommand({ command: raw });
  assert.deepEqual(
    [c.expires_at, c.consume_key, c.ref, c.validity_seconds, c.duplicate_trial_confirmed],
    ["2026-12-31T16:59:59Z", "req-123", "ORDER-1", 604800, true],
  );
  assert.equal(JSON.stringify(c).includes("secret"), false);
  const panel = source("views/ManualCreditPanel.tsx");
  assert.match(panel, /Hạn của lô/);
  assert.match(panel, /Tạo một lô mới/);
  assert.match(panel, /giữ hạn của các lô này/);
});

test("review: result uploads are capped at 60 files before any request and resume after a failed PUT", async () => {
  const api = createMediaOrdersApi(token);
  const target = orders.parseTeamOrder(rawOrder({ status: "in_progress" }));
  const many = Array.from(
    { length: 61 },
    (_, i) => new File(["x"], `f${i}.png`, { type: "image/png" }),
  );
  const none = await withFetch([], async () => {
    await assert.rejects(
      api.uploadResults(target, many, () => {}),
      (e: Error) => /1 đến 60/.test(mediaOrderErrorText(e)),
    );
    await assert.rejects(api.uploadResults(target, [], () => {}));
  });
  assert.equal(none.length, 0);
  const a = new File(["a"], "a.png", { type: "image/png", lastModified: 1 });
  const b = new File(["b"], "b.png", { type: "image/png", lastModified: 2 });
  const ticket = (n: number) => ({
    status: 201,
    body: ok({
      file_id: `7e000000-0000-4000-8000-00000000000${n}`,
      upload_url: "https://store.example/put",
      method: "PUT",
      headers: {},
      expires_at: at,
    }),
  });
  // First try: a uploads, b's PUT fails.
  const first = await withFetch(
    [ticket(1), { status: 200 }, ticket(2), { status: 500 }],
    async () => {
      await assert.rejects(api.uploadResults(target, [a, b], () => {}));
    },
  );
  assert.equal(first.length, 4);
  // Retry: only b is presigned and uploaded again; a is reused, then both are attached.
  const second = await withFetch(
    [ticket(3), { status: 200 }, { body: ok(rawOrder({ status: "in_progress" })) }],
    async () => {
      await api.uploadResults(target, [a, b], () => {});
    },
  );
  assert.equal(second.length, 3);
  assert.deepEqual(JSON.parse(String(second[2].init.body)).file_ids, [
    "7e000000-0000-4000-8000-000000000001",
    "7e000000-0000-4000-8000-000000000003",
  ]);
  assert.match(mediaOrderErrorText(Object.assign(new Error("x"), {})), /Chưa thực hiện/);
});

test("review: uploads are cached per File object, so equal metadata with other content is never reused", async () => {
  const api = createMediaOrdersApi(token);
  const target = orders.parseTeamOrder(rawOrder({ status: "in_progress" }));
  const ticket = (n: number) => ({
    status: 201,
    body: ok({
      file_id: `7e000000-0000-4000-8000-00000000000${n}`,
      upload_url: "https://store.example/put",
      method: "PUT",
      headers: {},
      expires_at: at,
    }),
  });
  const meta = { type: "image/png", lastModified: 5 };
  const old = new File(["old"], "same.png", meta);
  const fresh = new File(["new"], "same.png", meta);
  await withFetch([ticket(1), { status: 200 }, ticket(2), { status: 500 }], async () => {
    await assert.rejects(
      api.uploadResults(target, [old, new File(["z"], "z.png", { type: "image/png" })], () => {}),
    );
  });
  // A different File with the same name, size, type and date is uploaded again, not swapped for the old one.
  const calls = await withFetch(
    [ticket(3), { status: 200 }, { body: ok(rawOrder({ status: "in_progress" })) }],
    async () => {
      await api.uploadResults(target, [fresh], () => {});
    },
  );
  assert.equal(calls.length, 3);
  assert.deepEqual(JSON.parse(String(calls[2].init.body)).file_ids, [
    "7e000000-0000-4000-8000-000000000003",
  ]);
  // Two distinct files with equal metadata in one batch both upload.
  const twin = new File(["tw!"], "same.png", meta);
  const both = await withFetch(
    [
      ticket(4),
      { status: 200 },
      ticket(5),
      { status: 200 },
      { body: ok(rawOrder({ status: "in_progress" })) },
    ],
    async () => {
      await api.uploadResults(target, [fresh, twin], () => {});
    },
  );
  assert.equal(JSON.parse(String(both[4].init.body)).file_ids.length, 2);
});

test("review: refund is offered only where the API supports it; a cancelled order waits for the system", () => {
  const can = (status: string, refund_state: string | null = null) =>
    orders.orderActions(orders.parseTeamOrder(rawOrder({ status, refund_state })));
  assert.equal(can("new").refund, true);
  assert.equal(can("delivered").refund, true);
  assert.equal(can("refunded", "pending").refund, true);
  assert.equal(can("refunded", "done").refund, false);
  assert.equal(can("cancelled").refund, false);
  assert.equal(can("cancelled", "pending").refund, false);
  assert.equal(can("cancelled", "pending").refundWaiting, true);
  assert.match(source("views/MediaOrdersView.tsx"), /chờ hệ thống xử lý/);
});

test("review: history messages are cut at 2000 Unicode code points, not UTF-16 units", () => {
  const message = "😀".repeat(2500);
  const order = orders.parseTeamOrder(
    rawOrder({
      history: [{ type: "needs_info", created_at: at, actor_kind: "team", detail: { message } }],
    }),
  );
  assert.equal(Array.from(order.history[0].message).length, 2000);
  assert.equal(order.history[0].message.length, 4000);
});

// ---- internal order notes, plan management and the audit rows viewer ----
import * as plansC from "../src/features/platform-admin/planAdminContracts.ts";
import { createPlansApi } from "../src/features/platform-admin/planAdminApi.ts";
import { createMockPlansApi } from "../src/features/platform-admin/planAdminMock.ts";
import * as auditC from "../src/features/platform-admin/auditRowsContracts.ts";
import { readAuditRows } from "../src/features/platform-admin/client.ts";

const rawPlan = (patch: Record<string, unknown> = {}) => ({
  code: "pro",
  name: "Chuyên nghiệp",
  description: "",
  amount_vnd: 399000,
  original_amount_vnd: 399000,
  product_kind: "plan",
  billing_period_unit: "day",
  billing_period_count: 30,
  validity_days: 30,
  live_minutes: 300,
  photo_units: 30,
  video_units: 3,
  validity_seconds: 2592000,
  benefit_groups: [],
  badge: "",
  value_note: "",
  cta_label: "Mua gói",
  is_active: true,
  is_featured: false,
  checkout_enabled: true,
  sort_order: 3,
  eligibility_rank: null,
  created_at: at,
  updated_at: "2026-11-09T02:00:00.123456Z",
  ...patch,
});

test("notes: parse oldest-first list, 201 envelope, and refuse a bad shape", () => {
  const note = { id: 5, author: "op-1", text: "Khách cần gấp", created_at: at };
  assert.deepEqual(orders.parseNoteList({ success: true, data: { notes: [note] } }), [note]);
  assert.deepEqual(orders.parseNoteEnvelope({ success: true, data: note }), note);
  assert.throws(() => orders.parseNoteList({ success: true, data: {} }));
  assert.throws(() => orders.parseNoteEnvelope({ success: true, data: { ...note, id: "x" } }));
  assert.equal(orders.noteToSend("   "), "");
  assert.equal(orders.noteToSend("  ok  "), "ok");
  assert.equal(orders.noteToSend("a".repeat(2001)), "");
  assert.equal(orders.noteToSend("\u{1F600}".repeat(2000)), "\u{1F600}".repeat(2000));
});

test("notes API: GET and POST the notes path, 403 shows a clear message", async () => {
  const note = { id: 1, author: "op", text: "x", created_at: at };
  const api = createMediaOrdersApi(token);
  const calls = await withFetch(
    [
      { body: ok({ notes: [note] }) },
      { status: 201, body: ok(note) },
      { status: 403, body: { error: { code: "PLATFORM_ADMIN_INSUFFICIENT_SCOPE" } } },
    ],
    async () => {
      assert.equal((await api.listNotes(orderId, new AbortController().signal)).length, 1);
      assert.equal((await api.addNote(orderId, "x")).id, 1);
      await assert.rejects(api.addNote(orderId, "y"), (e) => {
        assert.match(mediaOrderErrorText(e), /chưa được cấp quyền/);
        return true;
      });
    },
  );
  assert.match(calls[0].url, new RegExp(`/media-orders/${orderId}/notes$`));
  assert.equal(calls[1].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { text: "x" });
  const mock = createMockMediaOrdersApi();
  await mock.addNote(orderId, "a");
  assert.equal((await mock.listNotes(orderId, new AbortController().signal)).length, 1);
});

test("plans: parse list and conflict body; form validation, patch and price check", () => {
  const plan = plansC.parsePlan(rawPlan());
  assert.equal(plan.updated_at, "2026-11-09T02:00:00.123456Z");
  assert.equal(plansC.parsePlanList({ items: [rawPlan()] }).length, 1);
  assert.throws(() => plansC.parsePlan(rawPlan({ amount_vnd: "399000" })));
  assert.equal(plansC.conflictPlan({ current: rawPlan() })?.code, "pro");
  assert.equal(plansC.conflictPlan({}), null);
  const form = plansC.planToForm(plan);
  assert.equal(plansC.planFormProblem(form, "edit"), "");
  assert.deepEqual(plansC.planPatchFromForm(plan, form), {});
  const patch = plansC.planPatchFromForm(plan, {
    ...form,
    amount_vnd: "299000",
    name: " Chuyên nghiệp ",
  });
  assert.deepEqual(patch, { amount_vnd: 299000 });
  assert.ok(plansC.priceChanged(patch));
  assert.match(plansC.planFormProblem({ ...form, amount_vnd: "-1" }, "edit"), /Giá/);
  assert.match(plansC.planFormProblem({ ...form, validity_days: "366" }, "edit"), /ngày/);
  assert.equal(plansC.planFormProblem({ ...form, validity_days: "0" }, "edit", false), "");
  assert.match(plansC.planFormProblem({ ...form, code: "Pro" }, "create"), /Mã gói/);
  assert.equal(plansC.planFormProblem({ ...form, code: "pro-3" }, "create"), "");
  const body = plansC.planCreateBody({ ...form, code: "pro-3", copy_entitlements_from: "pro" });
  assert.equal(body.validity_days, 30);
  assert.equal(body.copy_entitlements_from, "pro");
  assert.equal("is_active" in body, false);
  const month = plansC.parsePlan(rawPlan({ billing_period_unit: "month", validity_days: 0 }));
  const monthForm = { ...plansC.planToForm(month), validity_days: "9" };
  assert.equal("validity_days" in plansC.planPatchFromForm(month, monthForm), false);
});

test("plans API: list, create, patch with expected_updated_at, conflict and error texts", async () => {
  const plan = plansC.parsePlan(rawPlan());
  const api = createPlansApi(token);
  const calls = await withFetch(
    [
      { body: { items: [rawPlan()] } },
      {
        status: 201,
        body: rawPlan({ code: "new-plan", is_active: false, checkout_enabled: false }),
      },
      { body: rawPlan({ name: "B" }) },
      { status: 409, body: { error: { code: "PLAN_VERSION_CONFLICT" }, current: rawPlan() } },
      { status: 422, body: { error: { code: "PLAN_INVALID", field: "amount_vnd" } } },
      { status: 404, body: { error: { code: "PLANS_UNAVAILABLE" } } },
    ],
    async () => {
      assert.equal((await api.list(new AbortController().signal)).length, 1);
      const form = { ...plansC.emptyPlanForm, code: "new-plan", name: "N" };
      assert.equal((await api.create(form)).is_active, false);
      await api.update(plan, { name: "B" });
      await assert.rejects(api.update(plan, { name: "C" }), (e) => {
        assert.ok(e instanceof plansC.PlanApiError);
        assert.equal(e.status, 409);
        assert.equal(e.current?.code, "pro");
        assert.equal(plansC.planErrorText(e), "Gói vừa được người khác sửa, tải lại");
        return true;
      });
      await assert.rejects(api.update(plan, { amount_vnd: -5 }), (e) => {
        assert.match(plansC.planErrorText(e), /Giá/);
        return true;
      });
      await assert.rejects(api.list(new AbortController().signal), (e) => {
        assert.equal((e as plansC.PlanApiError).status, 404); // the screen turns this into "not enabled"
        return true;
      });
    },
  );
  assert.match(calls[0].url, /\/platform-admin\/plans$/);
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[2].init.method, "PATCH");
  assert.match(calls[2].url, /\/platform-admin\/plans\/pro$/);
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), {
    name: "B",
    expected_updated_at: "2026-11-09T02:00:00.123456Z",
  });
  const mock = createMockPlansApi();
  const [first] = await mock.list(new AbortController().signal);
  await mock.update(first, { name: "Z" });
  await assert.rejects(mock.update(first, { name: "again" }), { status: 409 });
});

test("audit rows: parse, query string bounds, filter problems and paged read", async () => {
  const row = {
    id: orderId,
    recorded_at: at,
    subject_id: null,
    route: "plans",
    outcome: "denied",
    event_count: 1,
    window_from: null,
    window_to: null,
    page_limit: null,
    page_offset: null,
  };
  const page = auditC.parseAuditRows({
    items: [row],
    limit: 25,
    offset: 0,
    has_more: true,
    next_offset: 25,
  });
  assert.equal(page.has_more, true);
  assert.equal(page.items[0].subject_id, null);
  assert.throws(() =>
    auditC.parseAuditRows({ items: [{ ...row, event_count: "1" }], limit: 25, offset: 0 }),
  );
  const query = {
    operator: "",
    route: "plans",
    outcome: "denied",
    from: "2026-11-01",
    to: "2026-11-08",
    limit: 25,
    offset: 50,
  };
  const now = new Date("2026-11-09T00:00:00Z");
  const qs = new URLSearchParams(auditC.auditRowsQueryString(query, now));
  assert.equal(qs.get("limit"), "25");
  assert.equal(qs.get("offset"), "50");
  assert.equal(qs.get("route"), "plans");
  assert.equal(qs.get("outcome"), "denied");
  assert.equal(qs.get("from"), "2026-10-31T17:00:00.000Z"); // 00:00 Vietnam time
  assert.equal(qs.get("to"), "2026-11-08T17:00:00.000Z");
  assert.equal(qs.has("operator"), false);
  const future = new URLSearchParams(
    auditC.auditRowsQueryString({ ...query, to: "2026-11-30" }, now),
  );
  assert.equal(future.get("to"), "2026-11-09T00:00:00.000Z"); // never later than now
  assert.match(auditC.auditFilterProblem({ ...query, operator: "nope" }), /UUID/);
  assert.match(auditC.auditFilterProblem({ ...query, route: "Bad Route" }), /Khu vực/);
  assert.match(
    auditC.auditFilterProblem({ ...query, from: "2026-11-09", to: "2026-11-01" }),
    /Ngày/,
  );
  assert.equal(auditC.auditFilterProblem(query), "");
  const calls = await withFetch(
    [{ body: { items: [row], limit: 25, offset: 0, has_more: false, next_offset: null } }],
    async () => {
      const read = await readAuditRows(
        token,
        { ...query, offset: 0 },
        new AbortController().signal,
      );
      assert.equal(read.items.length, 1);
    },
  );
  assert.match(calls[0].url, /\/platform-admin\/audit\/rows\?/);
  assert.equal(calls[0].init.method, "GET");
});

test("new screens: wired to the navigation and the dashboard, no legacy word", () => {
  const nav = source("AdminNavigation.tsx");
  assert.match(nav, /\["plans", "Gói"\]/);
  assert.match(nav, /\["audit-rows", "Nhật ký chi tiết"\]/);
  const dash = source("PlatformAdminDashboard.tsx");
  assert.match(dash, /activeView === "plans"/);
  assert.match(dash, /activeView === "audit-rows"/);
  const files = ["views/PlansView.tsx", "views/AuditRowsView.tsx", "views/MediaOrderNotes.tsx"];
  for (const file of [...files, "planAdminContracts.ts"])
    assert.doesNotMatch(source(file), /credit/i, file);
  assert.match(source("views/MediaOrderNotes.tsx"), /maxLength=\{maxNoteChars\}/);
  assert.match(source("views/PlansView.tsx"), /showModal\(\)/);
});

// ---- review fixes: plan form helpers, audit query rules, note retry, pagination ----
test("planFormProblem, planPatchFromForm and planErrorText", () => {
  const plan = plansC.parsePlan(rawPlan());
  const form = plansC.planToForm(plan);
  assert.equal(plansC.planFormProblem(form, "edit"), "");
  assert.match(plansC.planFormProblem({ ...form, name: "  " }, "edit"), /Tên gói/);
  assert.match(plansC.planFormProblem({ ...form, amount_vnd: "-1" }, "edit"), /Giá/);
  assert.match(plansC.planFormProblem({ ...form, live_minutes: "1.5" }, "edit"), /phút live/);
  assert.match(plansC.planFormProblem({ ...form, validity_days: "0" }, "edit"), /hiệu lực/);
  assert.equal(plansC.planFormProblem({ ...form, validity_days: "0" }, "edit", false), "");
  assert.match(plansC.planFormProblem({ ...form, code: "Bad Code" }, "create"), /Mã gói/);
  assert.match(plansC.planFormProblem({ ...form, description: "x".repeat(501) }, "edit"), /Mô tả/);
  assert.deepEqual(plansC.planPatchFromForm(plan, form), {});
  assert.deepEqual(plansC.planPatchFromForm(plan, { ...form, name: " Mới ", photo_units: "9" }), {
    name: "Mới",
    photo_units: 9,
  });
  const monthly = { ...plan, billing_period_unit: "month" };
  assert.ok(
    !("validity_days" in plansC.planPatchFromForm(monthly, { ...form, validity_days: "5" })),
  );
  const err = (status: number, code = "", field = "") =>
    plansC.planErrorText(new plansC.PlanApiError(status, code, field));
  assert.match(err(409, "PLAN_VERSION_CONFLICT"), /tải lại/);
  assert.match(err(422, "PLAN_INVALID", "amount_vnd"), /Giá/);
  assert.match(err(429), /quá nhanh/);
  assert.match(err(403), /quyền/);
  assert.match(err(404), /chưa được bật/);
  assert.match(plansC.planErrorText(new Error("network")), /kết nối/);
});

test("audit query: lowercase ids, pinned to, date rules", () => {
  const base = { operator: "", route: "", outcome: "", from: "", to: "", limit: 25, offset: 0 };
  const now = new Date("2026-11-09T05:00:00Z");
  const upper = "71000000-0000-4000-8000-00000000ABCD";
  assert.equal(
    new URLSearchParams(auditC.auditRowsQueryString({ ...base, operator: ` ${upper} ` }, now)).get(
      "operator",
    ),
    upper.toLowerCase(),
  );
  assert.equal(auditC.auditFilterProblem({ ...base, operator: upper }, now), "");
  assert.match(
    auditC.auditFilterProblem({ ...base, operator: "00000000-0000-0000-0000-000000000000" }, now),
    /UUID/,
  );
  // no end date: not sent without asOf, pinned to asOf with it, identical for page 1 and 2
  assert.equal(new URLSearchParams(auditC.auditRowsQueryString(base, now)).has("to"), false);
  const asOf = "2026-11-09T04:00:00.000Z";
  const p1 = new URLSearchParams(auditC.auditRowsQueryString({ ...base, asOf }, now));
  const p2 = new URLSearchParams(
    auditC.auditRowsQueryString({ ...base, offset: 25, asOf }, new Date("2026-11-09T06:00:00Z")),
  );
  assert.equal(p1.get("to"), asOf);
  assert.equal(p2.get("to"), asOf);
  // date rules with only one date set
  assert.match(auditC.auditFilterProblem({ ...base, from: "2026-11-20" }, now), /tương lai/);
  assert.match(auditC.auditFilterProblem({ ...base, from: "2025-01-01" }, now), /366/);
  assert.equal(auditC.auditFilterProblem({ ...base, from: "2026-11-01" }, now), "");
  assert.equal(
    auditC.auditFilterProblem({ ...base, from: "2025-11-09", to: "2026-11-09" }, now),
    "",
  );
  assert.match(
    auditC.auditFilterProblem({ ...base, from: "2025-11-01", to: "2026-11-09" }, now),
    /366/,
  );
  assert.equal(auditC.vietnamToday(new Date("2026-11-09T18:00:00Z")), "2026-11-10");
});

test("audit pagination drops rows already shown", () => {
  const row = (id: string) => ({
    id,
    subject_id: null,
    route: "plans",
    outcome: "allowed",
    event_count: 1,
    recorded_at: at,
    window_from: null,
    window_to: null,
  });
  const merged = auditC.appendAuditRows([row("a"), row("b")], [row("b"), row("c"), row("c")]);
  assert.deepEqual(
    merged.map((r) => r.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    auditC.appendAuditRows([], [row("x")]).map((r) => r.id),
    ["x"],
  );
});

test("note parsers and retry detection", () => {
  const note = { id: 3, author: "op-1", text: "gọi lại khách", created_at: "2026-11-09T02:00:30Z" };
  assert.equal(orders.parseNoteEnvelope({ success: true, data: note }).id, 3);
  assert.equal(orders.parseNoteList({ success: true, data: { notes: [note] } }).length, 1);
  assert.throws(() => orders.parseNoteEnvelope({ success: true, data: { ...note, id: "3" } }));
  assert.throws(() => orders.parseNoteList({ success: true, data: {} }));
  assert.equal(orders.noteToSend("  hi  "), "hi");
  assert.equal(orders.noteToSend("   "), "");
  const sentAt = Date.parse("2026-11-09T02:00:00Z");
  assert.equal(orders.noteWasStored([note], "gọi lại khách", sentAt), true);
  assert.equal(orders.noteWasStored([note], "khác", sentAt), false);
  const old = { ...note, created_at: "2026-11-09T01:00:00Z" }; // same text, written long before
  assert.equal(orders.noteWasStored([old], "gọi lại khách", sentAt), false);
});
