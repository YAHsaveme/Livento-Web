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
  assert.match(nav, /Ví & chi phí/);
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
