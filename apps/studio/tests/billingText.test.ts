import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/api/errors.ts";
import {
  checkoutErrorText,
  creditMinutes,
  describeOrder,
  minutesLabel,
  orderLookupErrorView,
} from "../src/customer/billingText.ts";
import type { PaymentOrder } from "../src/customer/types.ts";
import "./checkoutRecovery.test.ts";

function order(patch: Partial<PaymentOrder>): PaymentOrder {
  return {
    status: "paid",
    plan_code: "topup_60",
    amount_vnd: 100000,
    credit_grant_ms: 3_600_000,
    credit_grant_status: "granted",
    ...patch,
  } as PaymentOrder;
}
const ctx = { cancelled: false, waitedMs: 0, productName: "Gói Pro" };

test("credit minutes", () => {
  assert.equal(creditMinutes({ live_credit_minutes: 0 }), null);
  assert.equal(creditMinutes({}), null);
  assert.equal(creditMinutes({ live_credit_minutes: 610 }), 610);
  assert.equal(minutesLabel(60), "60 phút live");
});

test("checkout errors are Vietnamese and never raw", () => {
  assert.match(checkoutErrorText(new ApiError("boom", "PAYMENT_NOT_CONFIGURED", 503)), /tạm đóng/);
  assert.match(checkoutErrorText(new ApiError("boom", "X", 500)), /thử lại sau/);
  assert.match(checkoutErrorText(new ApiError("boom", "FORBIDDEN", 403)), /quyền/);
  assert.match(checkoutErrorText(new TypeError("fetch failed")), /mạng/);
  assert.doesNotMatch(checkoutErrorText(new ApiError("boom", "X", 400)), /boom/);
});

test("order states", () => {
  assert.equal(describeOrder(null, ctx).poll, true);
  assert.equal(describeOrder(order({ status: "pending" }), ctx).title, "Đang chờ xác nhận");
  assert.equal(
    describeOrder(order({ status: "pending" }), { ...ctx, waitedMs: 61_000 }).title,
    "Chưa nhận được xác nhận",
  );
  // ?status=cancel never ends the check by itself: the order may still settle.
  const cancelledPending = describeOrder(order({ status: "pending" }), { ...ctx, cancelled: true });
  assert.equal(cancelledPending.poll, true);
  assert.doesNotMatch(cancelledPending.body, /Chưa có khoản tiền nào bị trừ/);
  assert.equal(cancelledPending.actions.length, 0);
  assert.equal(
    describeOrder(order({ status: "pending" }), { ...ctx, cancelled: true, waitedMs: 61_000 })
      .actions.length,
    2,
  );
  assert.equal(
    describeOrder(order({ status: "cancelled" }), { ...ctx, cancelled: true }).poll,
    false,
  );
  const pending = describeOrder(order({ credit_grant_status: "pending" }), ctx);
  assert.equal(pending.poll, true);
  assert.match(pending.body, /60 phút live/);
  assert.match(describeOrder(order({}), ctx).body, /Credit không có hạn dùng/);
  assert.match(
    describeOrder(order({ credit_grant_status: "failed" }), ctx).title,
    /chưa được cộng/,
  );
  assert.match(describeOrder(order({ credit_grant_status: "none" }), ctx).body, /Gói Pro/);
  for (const status of ["failed", "expired", "cancelled"] as const) {
    assert.equal(describeOrder(order({ status }), ctx).poll, false);
  }
});

test("lookup errors", () => {
  const notFound = orderLookupErrorView(new ApiError("x", "NOT_FOUND", 404), "/a");
  assert.match(notFound.body, /Không tìm thấy/);
  assert.equal(notFound.actions[0].href, "/a");
});
