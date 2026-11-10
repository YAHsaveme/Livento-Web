import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { parseAdminRevenueOrders } from "../src/features/platform-admin/contracts.ts";
import { revenueOrdersQueryString } from "../src/features/platform-admin/query.ts";
import { readAdminRevenueOrders } from "../src/features/platform-admin/client.ts";

const originalFetch = globalThis.fetch;
const from = "2026-10-01T00:00:00.000Z";
const to = "2026-10-08T00:00:00.000Z";
const query = {
  from,
  to,
  bucket: "day" as const,
  limit: 25,
  offset: 0,
  order_status: "paid" as const,
  credit_grant: "failed" as const,
};
const order = {
  order_id: "81000000-0000-4000-8000-000000000001",
  created_at: "2026-10-06T11:20:00.000Z",
  paid_at: "2026-10-06T11:21:00.000Z",
  status: "paid",
  amount_vnd: 990000,
  currency: "VND",
  provider: "payos",
  plan_code: "topup_60",
  product_kind: "topup",
  credit_grant_status: "failed",
  paid_after_expiry: false,
  merchant_id: "82000000-0000-4000-8000-000000000001",
  workspace_name: "Cửa hàng mẫu",
  customer_email_masked: "c***@e***.com",
};
const response = {
  window: { from, to },
  items: [order],
  total: 1,
  limit: 25,
  offset: 0,
  order_status: "paid",
  credit_grant: "failed",
  time_zone: "Asia/Ho_Chi_Minh",
  observed_at: to,
};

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

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("revenue orders parser accepts the reviewed API shape and rejects contact disclosure", () => {
  assert.deepEqual(parseAdminRevenueOrders(response).items[0], order);
  for (const malformed of [
    { ...response, items: [{ ...order, customer_id: "83000000-0000-4000-8000-000000000001" }] },
    { ...response, items: [{ ...order, email: "private@example.test" }] },
    { ...response, items: [{ ...order, customer_email_masked: "private@example.test" }] },
    { ...response, items: [{ ...order, amount_vnd: -1 }] },
    { ...response, items: [{ ...order, order_id: "not-a-uuid" }] },
    { ...response, unexpected: true },
  ])
    assert.throws(() => parseAdminRevenueOrders(malformed), /INVALID_RESPONSE/);
});

test("revenue orders client serializes the exact allowlisted query and validates filters before fetch", async () => {
  const seen: string[] = [];
  globalThis.fetch = async (url, init) => {
    seen.push(String(url));
    assert.equal(init?.method, "GET");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.cache, "no-store");
    return Response.json(response);
  };
  await readAdminRevenueOrders(jwt(), query, new AbortController().signal);
  assert.deepEqual(seen, [
    `/api/v1/platform-admin/revenue/orders?${new URLSearchParams({
      from,
      to,
      bucket: "day",
      limit: "25",
      offset: "0",
      order_status: "paid",
      credit_grant: "failed",
    })}`,
  ]);
  await assert.rejects(
    () =>
      readAdminRevenueOrders(
        jwt(),
        { ...query, order_status: "refunded" as never },
        new AbortController().signal,
      ),
    /INVALID_QUERY/,
  );
  assert.equal(seen.length, 1);
  assert.equal(
    revenueOrdersQueryString({ ...query, order_status: "", credit_grant: "" }),
    new URLSearchParams({ from, to, bucket: "day", limit: "25", offset: "0" }).toString(),
  );
});

test("revenue orders client rejects rows that do not satisfy the echoed filters", async () => {
  for (const wrong of [
    { ...order, status: "failed" },
    { ...order, credit_grant_status: "granted" },
  ]) {
    globalThis.fetch = async () => Response.json({ ...response, items: [wrong] });
    await assert.rejects(
      () => readAdminRevenueOrders(jwt(), query, new AbortController().signal),
      /MISMATCHED_RESPONSE_SCOPE/,
    );
  }
  globalThis.fetch = async () =>
    Response.json({ ...response, order_status: "", credit_grant: "", items: [order] });
  await readAdminRevenueOrders(
    jwt(),
    { ...query, order_status: "", credit_grant: "" },
    new AbortController().signal,
  );
});

test("revenue orders parser rejects out-of-enum values and bad dates", () => {
  for (const malformed of [
    { ...response, items: [{ ...order, status: "refunded" }] },
    { ...response, items: [{ ...order, credit_grant_status: "maybe" }] },
    { ...response, items: [{ ...order, product_kind: "gift" }] },
    { ...response, items: [{ ...order, currency: "USD" }] },
    { ...response, items: [{ ...order, created_at: "yesterday" }] },
    { ...response, order_status: "refunded" },
  ])
    assert.throws(() => parseAdminRevenueOrders(malformed), /INVALID_RESPONSE/);
});

test("revenue orders panel renders semantic table controls, Vietnamese labels and inert text", () => {
  const source = readFileSync(
    new URL("../src/features/platform-admin/views/RevenueOrdersPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /Giao dịch gần đây/);
  assert.match(source, /Đã thanh toán nhưng chưa cộng phút và lượt/);
  assert.match(source, /order_status: "paid", credit_grant: "failed"/);
  assert.match(source, /<DataTable/);
  assert.match(source, /Tạo đơn \(giờ Việt Nam\)/);
  assert.match(source, /productKinds = \{ plan: "Gói", topup: "Nạp thêm phút" \}/);
  assert.match(source, /state\.data\.offset \+ state\.data\.limit >= state\.data\.total/);
  assert.match(source, /Trang trước/);
  assert.match(source, /Trang sau/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
});

// ---- cancel / refund of orders (plan item 3.5) ----
import * as oc from "../src/features/platform-admin/orderCommandsContracts.ts";
import { createOrderCommandsApi } from "../src/features/platform-admin/orderCommandsApi.ts";
import {
  createMockOrderCommandsApi,
  mockLiveOrderId,
  mockUsedUnitsOrderId,
} from "../src/features/platform-admin/orderCommandsMock.ts";

const part = (granted: number, recovered: number | null, unrecovered: number | null) => ({
  granted,
  recovered,
  unrecovered,
});
const rawRefund = (patch: Record<string, unknown> = {}) => ({
  order_id: order.order_id,
  state: "refunded",
  amount_vnd: 990000,
  reason: "Khách yêu cầu",
  operator: "operator-a",
  provider_reference: null,
  requested_at: "2026-11-09T02:00:00Z",
  completed_at: "2026-11-09T02:00:01Z",
  partial_clawback: false,
  minutes_ms: part(3600000, 3600000, 0),
  photo_units: part(10, 10, 0),
  video_units: part(2, 2, 0),
  replayed: false,
  future_field: "ignored",
  ...patch,
});

test("order commands: refund and cancel results parse strictly and tolerate unknown fields", () => {
  assert.equal(oc.parseRefundResult(rawRefund()).state, "refunded");
  assert.equal(
    oc.parseRefundResult(rawRefund({ minutes_ms: part(60000, null, null) })).minutes_ms.recovered,
    null,
  );
  for (const bad of [
    rawRefund({ state: "done" }),
    rawRefund({ amount_vnd: "990000" }),
    rawRefund({ partial_clawback: "yes" }),
    rawRefund({ photo_units: part(1, -1, 0) }),
    rawRefund({ video_units: undefined }),
    rawRefund({ order_id: "x" }),
  ])
    assert.throws(() => oc.parseRefundResult(bad), /INVALID_RESPONSE/);
  assert.equal(
    oc.parseCancelResult({ order_id: order.order_id, status: "cancelled", replayed: true, x: 1 })
      .replayed,
    true,
  );
  assert.throws(() =>
    oc.parseCancelResult({ order_id: order.order_id, status: 1, replayed: true }),
  );
});

test("order commands: which actions a row offers", () => {
  assert.equal(oc.canCancel({ status: "pending" }), true);
  assert.equal(oc.canCancel({ status: "paid" }), false);
  assert.equal(oc.canRefund({ status: "paid", refund_state: null }), true);
  assert.equal(oc.canRefund({ status: "paid" }), true);
  assert.equal(oc.canRefund({ status: "paid", refund_state: "pending" }), true);
  assert.equal(oc.canRefund({ status: "paid", refund_state: "refunded" }), false);
  assert.equal(oc.canRefund({ status: "pending", refund_state: null }), false);
});

test("order commands: request bodies and form validation", () => {
  assert.deepEqual(oc.cancelBody("  hết hạn  "), { reason: "hết hạn" });
  assert.deepEqual(oc.refundBody(order, { reason: " a ", reference: " " }), {
    amount_vnd: 990000,
    reason: "a",
  });
  assert.deepEqual(oc.refundBody(order, { reason: "a", reference: " FT123 " }, true), {
    amount_vnd: 990000,
    reason: "a",
    provider_reference: "FT123",
    acknowledge_used_units: true,
  });
  assert.throws(() => oc.refundBody({ amount_vnd: 0 }, { reason: "a", reference: "" }));
  assert.throws(() => oc.refundBody({ amount_vnd: 1.5 }, { reason: "a", reference: "" }));
  assert.match(oc.reasonProblem("   "), /lý do/i);
  assert.equal(oc.reasonProblem("x".repeat(200)), "");
  assert.match(oc.reasonProblem("x".repeat(201)), /200/);
  assert.match(oc.reasonProblem("a\nb"), /điều khiển/);
  assert.match(oc.reasonProblem("ngắn", oc.usedUnitsReasonMin), /10/);
  assert.equal(oc.reasonProblem("đủ mười ký tự", oc.usedUnitsReasonMin), "");
  assert.equal(oc.referenceProblem(""), "");
  assert.match(oc.referenceProblem("x".repeat(121)), /120/);
  assert.equal(oc.canonicalOrderId(order.order_id.toUpperCase()), order.order_id);
  assert.throws(() => oc.canonicalOrderId("not-a-uuid"));
});

test("order commands: error classification, text and list consistency", () => {
  const e = (status: number, code = "") => new oc.OrderCommandError(status, code);
  assert.equal(oc.isUnitsUsed(e(409, "REFUND_UNITS_ALREADY_USED")), true);
  assert.equal(oc.isRetryable(e(409, "TENANT_LIVE_SESSION_ACTIVE")), true);
  assert.equal(oc.isRetryable(e(503, "REFUND_CLAWBACK_UNAVAILABLE")), true);
  assert.equal(oc.isRetryable(e(503, "ORDER_COMMANDS_UNAVAILABLE")), false);
  assert.equal(oc.isRetryable(e(409, "ORDER_GRANT_UNSETTLED")), false);
  assert.match(oc.orderCommandErrorText(e(403)), /quyền/);
  assert.match(oc.orderCommandErrorText(e(404, "ORDER_COMMANDS_UNAVAILABLE")), /chưa được bật/);
  assert.match(oc.orderCommandErrorText(e(404, "ORDER_NOT_FOUND")), /Không tìm thấy/);
  assert.match(oc.orderCommandErrorText(e(429)), /quá nhanh/);
  assert.match(oc.orderCommandErrorText(e(422, "REFUND_AMOUNT_MUST_EQUAL_ORDER")), /đúng bằng/);
  assert.match(oc.orderCommandErrorText(e(409, "REFUND_MEDIA_ORDER_OPEN")), /ảnh hoặc video/);
  assert.match(oc.orderCommandErrorText(e(418, "SOMETHING_NEW")), /Chưa thực hiện/);
  const other = { ...order, order_id: "81000000-0000-4000-8000-000000000002" };
  const rows = [order, other] as Parameters<typeof oc.applyPatches>[0];
  const next = oc.applyPatches(rows, { [order.order_id]: oc.refundPatch("refunded", 990000) });
  assert.equal(next[0].refund_state, "refunded");
  assert.equal(next[1], rows[1]);
  assert.deepEqual(
    oc.cancelPatch({ order_id: order.order_id, status: "cancelled", replayed: false }),
    { status: "cancelled" },
  );
});

test("order commands: result summary shows recovered/granted and the unrecovered part", () => {
  const full = oc.refundLines(oc.parseRefundResult(rawRefund()));
  assert.deepEqual(
    full.map((l) => [l.label, l.text, l.short]),
    [
      ["Phút live", "thu hồi 60/60 phút", false],
      ["Lượt ảnh", "thu hồi 10/10 lượt", false],
      ["Lượt video", "thu hồi 2/2 lượt", false],
    ],
  );
  const partial = oc.refundLines(
    oc.parseRefundResult(
      rawRefund({
        partial_clawback: true,
        minutes_ms: part(3600000, 2400000, 1200000),
        photo_units: part(10, null, null),
      }),
    ),
  );
  assert.equal(partial[0].text, "thu hồi 40/60 phút, chưa thu hồi 20 phút");
  assert.equal(partial[0].short, true);
  assert.match(partial[1].text, /chưa thu hồi xong/);
  assert.doesNotMatch(JSON.stringify([full, partial]), /credit/i);
});

test("order commands client: exact request, lowercase id, error codes and unreadable 2xx", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const api = createOrderCommandsApi(jwt());
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json(rawRefund());
  };
  const body = oc.refundBody(order, { reason: "Khách yêu cầu", reference: "FT1" });
  const result = await api.refund(order.order_id.toUpperCase(), body);
  assert.equal(result.state, "refunded");
  assert.equal(calls[0].url, `/api/v1/platform-admin/orders/${order.order_id}/refund`);
  assert.equal(calls[0].init?.method, "POST");
  assert.equal(calls[0].init?.credentials, "omit");
  assert.equal(calls[0].init?.body, JSON.stringify(body));
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json({ order_id: order.order_id, status: "cancelled", replayed: false });
  };
  await api.cancel(order.order_id, oc.cancelBody("hết hạn"));
  assert.match(calls[1].url, /\/orders\/[0-9a-f-]{36}\/cancel$/);
  assert.equal(calls[1].init?.body, JSON.stringify({ reason: "hết hạn" }));

  for (const [status, code] of [
    [409, "TENANT_LIVE_SESSION_ACTIVE"],
    [503, "REFUND_CLAWBACK_UNAVAILABLE"],
    [409, "REFUND_UNITS_ALREADY_USED"],
    [404, "ORDER_COMMANDS_UNAVAILABLE"],
    [403, ""],
    [429, "PLATFORM_ADMIN_RATE_LIMITED"],
  ] as const) {
    globalThis.fetch = async () => Response.json({ error: { code } }, { status });
    await assert.rejects(
      () => api.refund(order.order_id, body),
      (err: unknown) =>
        err instanceof oc.OrderCommandError && err.status === status && err.code === code,
    );
  }
  globalThis.fetch = async () => new Response("<html>", { status: 200 });
  await assert.rejects(
    () => api.refund(order.order_id, body),
    (err: unknown) => oc.answeredButUnreadable(err),
  );
  const before = calls.length;
  await assert.rejects(() => api.refund("nope", body), /ORDER_COMMAND_FAILED/);
  await assert.rejects(() => createOrderCommandsApi("bad").cancel(order.order_id, { reason: "x" }));
  assert.equal(calls.length, before);
});

test("order commands: preview api follows the used-units and live-session flows", async () => {
  const api = createMockOrderCommandsApi();
  const body = oc.refundBody({ amount_vnd: 399000 }, { reason: "đủ mười ký tự", reference: "" });
  await assert.rejects(
    () => api.refund(mockUsedUnitsOrderId, body),
    (e) => oc.isUnitsUsed(e),
  );
  const ack = await api.refund(mockUsedUnitsOrderId, { ...body, acknowledge_used_units: true });
  assert.equal(ack.partial_clawback, true);
  await assert.rejects(
    () => api.refund(mockLiveOrderId, body),
    (e) => oc.isRetryable(e),
  );
  assert.equal((await api.refund(mockLiveOrderId, body)).state, "refunded");
});

test("revenue orders parser: refund fields are optional but validated; unknown order fields stay refused", () => {
  const withRefund = { ...order, refund_state: "refunded", refund_amount_vnd: 990000 };
  assert.equal(
    parseAdminRevenueOrders({ ...response, items: [withRefund] }).items[0].refund_state,
    "refunded",
  );
  const nulls = { ...order, refund_state: null, refund_amount_vnd: null };
  assert.equal(parseAdminRevenueOrders({ ...response, items: [nulls] }).items.length, 1);
  parseAdminRevenueOrders({ ...response, plan_code: "", product_kind: "" });
  for (const bad of [
    { ...order, refund_state: "done" },
    { ...order, refund_amount_vnd: -5 },
    { ...order, refund_amount_vnd: "1" },
  ])
    assert.throws(() => parseAdminRevenueOrders({ ...response, items: [bad] }), /INVALID_RESPONSE/);
});

test("order dialog: native dialog, in-flight guard, locked close, warning and used-units confirmation", () => {
  const read = (name: string) =>
    readFileSync(new URL(`../src/features/platform-admin/${name}`, import.meta.url), "utf8");
  const dialog = read("views/OrderCommandDialog.tsx");
  const plans = read("views/PlansView.tsx");
  const panel = read("views/RevenueOrdersPanel.tsx");
  assert.match(plans, /showModal\(\)/);
  assert.match(plans, /if \(locked\) e\.preventDefault\(\)/);
  assert.match(dialog, /locked=\{busy\}/);
  assert.match(dialog, /if \(inFlight\.current\) return;/);
  assert.match(dialog, /Hệ thống chỉ ghi nhận\. Tiền phải được chuyển cho khách ngoài hệ thống\./);
  assert.match(dialog, /Thử lại cùng lệnh/);
  assert.match(dialog, /lastBody\.current/);
  assert.match(dialog, /type="checkbox"/);
  assert.match(dialog, /refundBody\(order, \{ reason: usedReason, reference \}, true\)/);
  assert.match(dialog, /readOnly/);
  assert.match(panel, /Hủy đơn/);
  assert.match(panel, /Ghi nhận hoàn tiền/);
  assert.match(panel, /lastData\.current/);
  assert.doesNotMatch(dialog + panel, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(dialog, /credit/i);
});
