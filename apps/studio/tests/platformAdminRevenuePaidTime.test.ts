import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { revenueOrdersQueryString } from "../src/features/platform-admin/query.ts";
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
const response = (items: unknown[]) => ({
  window: { from, to },
  items,
  total: items.length,
  limit: 25,
  offset: 0,
  order_status: "",
  credit_grant: "",
  time_zone: "Asia/Ho_Chi_Minh",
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

test("paid_at read sends exactly one time_basis and accepts a cohort paid inside [from,to)", async () => {
  const seen: string[] = [];
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    return Response.json(
      response([
        order(2, { paid_at: "2026-10-07T16:59:59.999Z" }),
        order(1, { paid_at: from }), // the start instant is included
      ]),
    );
  };
  const data = await read(paidQuery);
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
  globalThis.fetch = async () =>
    Response.json(
      response([order(1, { status: "pending", paid_at: null }), order(2, { paid_at: to })]),
    );
  assert.equal((await read(base)).items.length, 2);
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
  assert.match(dashboard, /paidTimeBasisAvailable\(import\.meta\.env, Boolean\(mock\)\)/);
  assert.match(dashboard, /setRevenueOrdersOffset\(0\)/);
  assert.match(dashboard, /time_basis: revenueOrdersBasis/);
});
