import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  revenueOrderFiltersForBasis,
  revenueOrdersQueryString,
} from "../src/features/platform-admin/query.ts";
import { readAdminRevenueOrders } from "../src/features/platform-admin/client.ts";
import { readAdminRevenueOrders as readMockOrders } from "../src/features/platform-admin/mockData.ts";
import { paidTimeBasisAvailable } from "../src/features/platform-admin/revenueTimeBasis.ts";

const originalFetch = globalThis.fetch;
// Vietnam calendar days: 1 Oct 00:00 +07 up to (not including) 8 Oct 00:00 +07.
const from = "2026-09-30T17:00:00.000Z";
const to = "2026-10-07T17:00:00.000Z";
const base = { from, to, bucket: "day" as const, limit: 25, offset: 0 };
const paidQuery = { ...base, time_basis: "paid_at" as const };
const id = (n: number) => `81000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const order = (n: number, patch: Record<string, unknown> = {}) => ({
  order_id: id(n),
  created_at: "2026-09-29T05:00:00.000Z", // created before the window, paid inside it
  paid_at: "2026-10-02T05:00:00.000Z",
  status: "paid",
  amount_vnd: 990000,
  currency: "VND",
  provider: "payos",
  plan_code: "topup_60",
  product_kind: "topup",
  credit_grant_status: "granted",
  paid_after_expiry: false,
  merchant_id: "82000000-0000-4000-8000-000000000001",
  workspace_name: "Cửa hàng mẫu",
  customer_email_masked: "c***@e***.com",
  ...patch,
});
// A paid_at response from an API that supports the basis echoes it at the root, even when empty.
const response = (
  items: unknown[],
  extra: Record<string, unknown> = { time_basis: "paid_at" },
) => ({
  window: { from, to },
  items,
  total: items.length,
  limit: 25,
  offset: 0,
  order_status: "",
  credit_grant: "",
  time_zone: "Asia/Ho_Chi_Minh",
  observed_at: to,
  ...extra,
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
const read = (query: Parameters<typeof readAdminRevenueOrders>[1]) =>
  readAdminRevenueOrders(jwt(), query, new AbortController().signal);
const src = (name: string) =>
  readFileSync(new URL(`../src/features/platform-admin/${name}`, import.meta.url), "utf8");

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("query string: created_at stays the unsent default, paid_at is sent, anything else is refused", () => {
  const plain = new URLSearchParams({
    from,
    to,
    bucket: "day",
    limit: "25",
    offset: "0",
  }).toString();
  assert.equal(revenueOrdersQueryString(base), plain);
  assert.equal(revenueOrdersQueryString({ ...base, time_basis: "created_at" }), plain);
  assert.equal(revenueOrdersQueryString(paidQuery), `${plain}&time_basis=paid_at`);
  for (const bad of ["", "paid", "PAID_AT", "created_at,paid_at"])
    assert.throws(
      () => revenueOrdersQueryString({ ...base, time_basis: bad as never }),
      /INVALID_QUERY/,
    );
});

test("order ID lookup sends a canonical UUID and rejects another order", async () => {
  const orderID = "81000000-0000-4000-8000-0000000000AF";
  assert.throws(() => revenueOrdersQueryString({ ...base, order_id: "invalid" }), /INVALID_QUERY/);
  globalThis.fetch = async (url) => {
    const params = new URL(String(url), "https://x.test").searchParams;
    assert.deepEqual(params.getAll("order_id"), [orderID.toLowerCase()]);
    return Response.json(response([order(1)]));
  };
  await assert.rejects(read({ ...paidQuery, order_id: orderID }), /MISMATCHED_RESPONSE_SCOPE/);
});

test("paid_at read sends exactly one time_basis and accepts a cohort paid inside [from,to)", async () => {
  const seen: string[] = [];
  const filters = { plan_code: "topup_60", product_kind: "topup" as const };
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    return Response.json(
      response(
        [
          order(2, { paid_at: "2026-10-07T16:59:59.999Z" }),
          order(1, { paid_at: from }), // the start instant is included
        ],
        { ...filters, time_basis: "paid_at" },
      ),
    );
  };
  const data = await read({ ...paidQuery, ...filters });
  const sent = new URL(seen[0], "https://x.test").searchParams;
  assert.deepEqual(sent.getAll("plan_code"), ["topup_60"]);
  assert.deepEqual(sent.getAll("product_kind"), ["topup"]);
  await assert.rejects(
    read({ ...paidQuery, ...filters, plan_code: "pro" }),
    /MISMATCHED_RESPONSE_SCOPE/,
  );
  globalThis.fetch = async () =>
    Response.json(
      response([order(1, { product_kind: "plan" })], { ...filters, time_basis: "paid_at" }),
    );
  await assert.rejects(read({ ...paidQuery, ...filters }), /MISMATCHED_RESPONSE_SCOPE/);
  assert.equal(data.items.length, 2);
  assert.equal(
    new URL(seen[0], "https://x.test").searchParams.getAll("time_basis").join(),
    "paid_at",
  );
});

test("paid_at read refuses an API that ignored the parameter instead of showing created-date rows", async () => {
  const bad: [string, unknown[]][] = [
    ["a pending order", [order(1, { status: "pending", paid_at: null })]],
    ["an unpaid timestamp", [order(1, { paid_at: null })]],
    ["paid before the window", [order(1, { paid_at: "2026-09-30T16:59:59.999Z" })]],
    ["paid exactly at the end instant", [order(1, { paid_at: to })]],
    [
      "rows not newest-paid first",
      [
        order(1, { paid_at: "2026-10-02T05:00:00.000Z" }),
        order(2, { paid_at: "2026-10-03T05:00:00.000Z" }),
      ],
    ],
    [
      "equal times not in descending order id",
      [
        order(1, { paid_at: "2026-10-02T05:00:00.000Z" }),
        order(2, { paid_at: "2026-10-02T05:00:00.000Z" }),
      ],
    ],
  ];
  for (const [name, items] of bad) {
    globalThis.fetch = async () => Response.json(response(items));
    await assert.rejects(() => read(paidQuery), /MISMATCHED_RESPONSE_SCOPE/, name);
  }
  // Equal times in descending id order are the documented tie-break.
  globalThis.fetch = async () => Response.json(response([order(2), order(1)]));
  assert.equal((await read(paidQuery)).items.length, 2);
});

test("created_at reads keep accepting rows paid outside the window and unpaid rows", async () => {
  // Legacy API: no time_basis field at all.
  globalThis.fetch = async () =>
    Response.json(
      response([order(1, { status: "pending", paid_at: null }), order(2, { paid_at: to })], {}),
    );
  assert.equal((await read(base)).items.length, 2);
  // An API that echoes created_at is equally fine, for an explicit or default request.
  globalThis.fetch = async () => Response.json(response([order(1)], { time_basis: "created_at" }));
  assert.equal((await read(base)).items.length, 1);
  assert.equal((await read({ ...base, time_basis: "created_at" })).items.length, 1);
  // But a created_at request must not be answered as the paid cohort.
  globalThis.fetch = async () => Response.json(response([order(1)], { time_basis: "paid_at" }));
  await assert.rejects(() => read(base), /MISMATCHED_RESPONSE_SCOPE/);
});

test("paid_at read requires the response to echo time_basis=paid_at, even when the list is empty", async () => {
  const cases: [string, Record<string, unknown>][] = [
    ["field missing (older API ignored the parameter)", {}],
    ["created_at echoed", { time_basis: "created_at" }],
    ["unknown value", { time_basis: "paid" }],
    ["null", { time_basis: null }],
    ["wrong case", { time_basis: "PAID_AT" }],
  ];
  for (const [name, extra] of cases) {
    for (const items of [[], [order(1)]]) {
      globalThis.fetch = async () => Response.json(response(items, extra));
      await assert.rejects(
        () => read(paidQuery),
        /MISMATCHED_RESPONSE_SCOPE|INVALID_RESPONSE/,
        `${name} (${items.length} rows)`,
      );
    }
  }
  // An honest empty paid cohort is a real zero and is accepted.
  globalThis.fetch = async () => Response.json(response([]));
  assert.deepEqual((await read(paidQuery)).items, []);
});

test("paid_at ordering uses full sub-millisecond precision, not millisecond truncation", async () => {
  const w = (frac: string) => `2026-10-02T05:00:00.${frac}Z`;
  const accept: [string, unknown[]][] = [
    [
      "microsecond order .000900 then .000100",
      [order(1, { paid_at: w("000900") }), order(2, { paid_at: w("000100") })],
    ],
    [
      "nanosecond order",
      [order(1, { paid_at: w("000000002") }), order(2, { paid_at: w("000000001") })],
    ],
    [
      "mixed fraction widths",
      [order(1, { paid_at: w("0009") }), order(2, { paid_at: w("000100") })],
    ],
    [
      "trailing zeros are equal, tie by id desc",
      [order(2, { paid_at: w("5") }), order(1, { paid_at: w("500000") })],
    ],
    [
      "same instant in a different RFC3339 offset ties by id desc",
      [
        order(2, { paid_at: "2026-10-02T12:00:00+07:00" }),
        order(1, { paid_at: "2026-10-02T05:00:00.000000Z" }),
      ],
    ],
    [
      "offset order",
      [
        order(2, { paid_at: "2026-10-02T12:00:00.000200+07:00" }),
        order(1, { paid_at: "2026-10-02T11:59:59.999900+07:00" }),
      ],
    ],
    [
      "id tie-break is case-insensitive",
      [
        order(2, { paid_at: w("1") }),
        { ...order(1, { paid_at: w("1") }), order_id: id(1).toUpperCase() },
      ],
    ],
  ];
  for (const [name, items] of accept) {
    globalThis.fetch = async () => Response.json(response(items));
    assert.equal((await read(paidQuery)).items.length, items.length, name);
  }
  const reject: [string, unknown[]][] = [
    [
      "microsecond order reversed",
      [order(1, { paid_at: w("000100") }), order(2, { paid_at: w("000900") })],
    ],
    [
      "nanosecond order reversed",
      [order(1, { paid_at: w("000000001") }), order(2, { paid_at: w("000000002") })],
    ],
    [
      "equal instant, ascending id",
      [order(1, { paid_at: w("5") }), order(2, { paid_at: w("500000") })],
    ],
    [
      "equal instant, same id twice",
      [order(1, { paid_at: w("5") }), order(1, { paid_at: w("500000") })],
    ],
    [
      "offset-equal instant, ascending id",
      [order(1, { paid_at: "2026-10-02T12:00:00+07:00" }), order(2, { paid_at: w("0") })],
    ],
    [
      "later in offset zone but listed after",
      [
        order(1, { paid_at: "2026-10-02T05:00:00Z" }),
        order(2, { paid_at: "2026-10-02T12:00:00.000001+07:00" }),
      ],
    ],
  ];
  for (const [name, items] of reject) {
    globalThis.fetch = async () => Response.json(response(items));
    await assert.rejects(() => read(paidQuery), /MISMATCHED_RESPONSE_SCOPE/, name);
  }
});

test("paid_at window bounds are exact at sub-millisecond precision and in other offsets", async () => {
  const sub = { from: "2026-09-30T17:00:00.000500Z", to: "2026-10-07T17:00:00.000500Z" };
  const q = { ...paidQuery, ...sub };
  const reply = (items: unknown[]) => ({ ...response(items), window: sub });
  const ok: [string, string][] = [
    ["start instant", sub.from],
    ["just after start", "2026-09-30T17:00:00.000501Z"],
    ["last microsecond before end", "2026-10-07T17:00:00.000499Z"],
    ["start expressed in +07:00", "2026-10-01T00:00:00.000500+07:00"],
  ];
  for (const [name, paid_at] of ok) {
    globalThis.fetch = async () => Response.json(reply([order(1, { paid_at })]));
    assert.equal((await read(q)).items.length, 1, name);
  }
  const bad: [string, string][] = [
    // Both are inside the same millisecond as a bound but on the wrong side of it.
    ["one microsecond before start", "2026-09-30T17:00:00.000499Z"],
    ["exactly end", sub.to],
    ["end expressed in +07:00", "2026-10-08T00:00:00.000500+07:00"],
    ["one nanosecond before start", "2026-09-30T17:00:00.000499999Z"],
  ];
  for (const [name, paid_at] of bad) {
    globalThis.fetch = async () => Response.json(reply([order(1, { paid_at })]));
    await assert.rejects(() => read(q), /MISMATCHED_RESPONSE_SCOPE/, name);
  }
});

test("paid_at refuses malformed timestamps without throwing a raw error", async () => {
  for (const paid_at of [
    "",
    "yesterday",
    "2026-10-02",
    "2026-10-02T05:00:00",
    "2026-13-02T05:00:00Z",
    "2026-02-30T05:00:00Z",
    "2026-10-02T05:00:00.1234567890Z",
    12345,
  ]) {
    globalThis.fetch = async () => Response.json(response([order(1, { paid_at })]));
    await assert.rejects(
      () => read(paidQuery),
      /MISMATCHED_RESPONSE_SCOPE|INVALID_RESPONSE/,
      String(paid_at),
    );
  }
});

test("paid-time view is only offered when the API deployment is confirmed or the preview is on", () => {
  assert.equal(paidTimeBasisAvailable(undefined, false), false);
  assert.equal(paidTimeBasisAvailable({}, false), false);
  assert.equal(paidTimeBasisAvailable({ VITE_ADMIN_REVENUE_PAID_TIME_BASIS: "yes" }, false), false);
  assert.equal(paidTimeBasisAvailable({ VITE_ADMIN_REVENUE_PAID_TIME_BASIS: "true" }, false), true);
  assert.equal(paidTimeBasisAvailable({}, true), true);
});

test("preview data honours the basis: created-date list differs from the paid cohort", async () => {
  const created = await readMockOrders("t", base);
  const paid = await readMockOrders("t", paidQuery);
  assert.ok(created.items.some((row) => row.status === "pending"));
  assert.ok(paid.items.length > 0);
  assert.ok(paid.items.every((row) => row.status === "paid" && row.paid_at));
  assert.ok(
    paid.items.some((row) => row.created_at < from),
    "includes an order created before the window",
  );
  const times = paid.items.map((row) => Date.parse(row.paid_at as string));
  assert.deepEqual(
    [...times].sort((a, b) => b - a),
    times,
  );
  assert.ok(paid.items.every((row) => row.paid_at! >= from && row.paid_at! < to));
});

test("switching to paid time omits a saved Pending status and switching back restores it", async () => {
  const filters = { order_status: "pending" } as const;
  for (const basis of ["created_at", "paid_at", "created_at"] as const) {
    const paid = basis === "paid_at";
    const status = paid ? "paid" : "pending";
    globalThis.fetch = async (url) => {
      const params = new URL(String(url), "https://x.test").searchParams;
      assert.deepEqual(params.getAll("order_status"), paid ? [] : ["pending"]);
      assert.deepEqual(params.getAll("time_basis"), paid ? ["paid_at"] : []);
      return Response.json(
        response([order(1, { status, created_at: from, paid_at: paid ? from : null })], {
          time_basis: basis,
          order_status: paid ? "" : "pending",
        }),
      );
    };
    const { items } = await read({
      ...base,
      ...revenueOrderFiltersForBasis(filters, basis),
      time_basis: basis,
    });
    assert.deepEqual(
      items.map((row) => row.status),
      [status],
    );
  }
  assert.deepEqual(revenueOrderFiltersForBasis({ ...filters, credit_grant: "failed" }, "paid_at"), {
    credit_grant: "failed",
  });
});

test("panel and dashboard: clear created/paid distinction, safe gating, no stale cross-basis rows", () => {
  const panel = src("views/RevenueOrdersPanel.tsx");
  const dashboard = src("PlatformAdminDashboard.tsx");
  const view = src("views/RevenueView.tsx");
  assert.match(panel, /<fieldset/);
  assert.match(panel, /<legend>[\s\S]*Lọc theo[\s\S]*<\/legend>/);
  assert.match(panel, /type="radio"/);
  assert.match(panel, /Ngày tạo đơn/);
  assert.match(panel, /Ngày thanh toán/);
  assert.match(panel, /Thanh toán \(giờ Việt Nam\)/);
  assert.match(panel, /Tạo đơn \(giờ Việt Nam\)/);
  assert.match(panel, /disabled=\{!paidTimeAvailable\}/);
  assert.match(panel, /Chưa bật[\s\S]*ngày thanh toán/);
  assert.match(panel, /chỉ gồm đơn đã thanh toán/);
  assert.match(panel, /aria-live="polite"/);
  // Rows kept on screen during a reload must belong to the same basis.
  assert.match(panel, /lastData\.current\.timeBasis === timeBasis/);
  assert.doesNotMatch(panel, /dangerouslySetInnerHTML/);
  assert.match(view, /timeBasis=\{/);
  // These sources have independent availability and must render outside the aggregate state branch.
  assert.match(
    view,
    /<\/>\s*\)\}\s*\{plans \? \(\s*<RevenuePlansPanel[\s\S]*?\{orders \? \(\s*<RevenueOrdersPanel/,
  );
  assert.match(panel, /lastData\.current\.planScope === planScope/);
  assert.match(view, /planFilter=\{planFilter\}/);
  assert.match(src("views/RevenuePlansPanel.tsx"), /onSelect\(\{ plan_code, product_kind \}\)/);
  assert.match(dashboard, /paidTimeBasisAvailable\(import\.meta\.env, Boolean\(mock\)\)/);
  assert.match(dashboard, /setRevenueOrdersOffset\(0\)/);
  assert.match(dashboard, /time_basis: revenueOrdersBasis/);
  assert.match(
    dashboard,
    /revenueOrderFiltersForBasis\(revenueOrdersFilters, revenueOrdersBasis\)/,
  );
});

test("plan drilldown keeps the active order ID visible and retains saved filters on clear", () => {
  const view = src("views/RevenueView.tsx");
  const panel = src("views/RevenueOrdersPanel.tsx");
  assert.ok(
    view.includes("planFilter ? { order_id: orderFilters?.order_id } : (orderFilters ?? {})"),
  );
  assert.ok(view.includes("onOrderFiltersChange?.({ ...orderFilters, ...filters })"));
  assert.ok(panel.includes("{filters.order_id ? ("));
  assert.ok(panel.includes("onFiltersChange({ ...filters, order_id: undefined })"));
});
