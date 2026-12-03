import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/api/errors.ts";
import {
  checkoutErrorText,
  billingPeriodText,
  packValidityText,
  creditMinutes,
  describeOrder,
  creditLabel,
  orderLookupErrorView,
  checkoutOrderDiffers,
  orderBenefitText,
  orderUnits,
} from "../src/customer/billingText.ts";
import type { PaymentOrder } from "../src/customer/types.ts";
import "./checkoutRecovery.test.ts";

test("invalid plan validity never promises a negative or invented duration", () => {
  for (const value of [0, -1, NaN, Infinity, undefined, null]) {
    assert.equal(packValidityText(value), "Hạn dùng theo thông tin gói thanh toán.");
  }
  assert.match(packValidityText(7200), /2 giờ/);
  assert.match(
    checkoutErrorText(new ApiError("private details", "PLAN_CHANGED", 409)),
    /tải lại trang/,
  );
});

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

test("billing periods preserve catalog quantities and authoritative credit validity", () => {
  const period = (count: number, unit: "day" | "month" | "trial", validity?: number | null) =>
    billingPeriodText({
      billing_period_count: count,
      billing_period_unit: unit,
      credit_validity_seconds: validity,
    });
  for (const count of [1, 3, 12, 18, 1234.5]) {
    assert.equal(
      period(count, "month"),
      `Chu kỳ ${new Intl.NumberFormat("vi-VN").format(count)} tháng`,
    );
    assert.equal(
      period(count, "day"),
      `Chu kỳ ${new Intl.NumberFormat("vi-VN").format(count)} ngày`,
    );
  }
  assert.equal(period(7, "trial"), "Dùng thử theo thông tin gói thanh toán.");
  for (const count of [0, -1, NaN, Infinity, -Infinity]) {
    for (const unit of ["day", "month", "trial"] as const) {
      assert.equal(period(count, unit), "Hạn dùng theo thông tin gói thanh toán.");
    }
  }
  for (const validity of [3600, 90000]) {
    assert.equal(period(NaN, "trial", validity), packValidityText(validity));
  }
  for (const validity of [0, -1, NaN, Infinity, -Infinity, null, undefined]) {
    assert.equal(period(2, "day", validity), "Chu kỳ 2 ngày");
  }
});

test("live minutes of a plan read live_minutes first, then the deprecated alias", () => {
  assert.equal(creditMinutes({ live_credit_minutes: 0 }), null);
  assert.equal(creditMinutes({}), null);
  assert.equal(creditMinutes({ live_minutes: 0, photo_units: 10 } as never), null);
  assert.equal(creditMinutes({ live_credit_minutes: 610 }), 610);
  assert.equal(creditMinutes({ live_minutes: 55, live_credit_minutes: 610 }), 55);
  assert.equal(creditLabel(60), "60 phút");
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
  assert.equal(describeOrder(order({ status: "pending" }), ctx).title, "Đang xác nhận thanh toán");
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
  assert.doesNotMatch(pending.body, /credit/i);
  assert.match(describeOrder(order({}), ctx).body, /Xem hạn dùng/);
  assert.match(
    describeOrder(order({ credit_grant_status: "failed" }), ctx).title,
    /chưa được cộng/,
  );
  assert.match(
    describeOrder(order({ credit_grant_status: "none", credit_grant_ms: 0 }), ctx).body,
    /ghi nhận/,
  );
  for (const status of ["failed", "expired", "cancelled"] as const) {
    const result = describeOrder(order({ status }), ctx);
    assert.equal(result.poll, false);
    assert.match(result.body, /đừng chuyển lại/);
    assert.ok(result.actions.some(({ href }) => href === "/lien-he"));
    assert.ok(result.actions.every(({ href }) => !href.includes("thanh-toan")));
  }
});

test("lookup errors", () => {
  const notFound = orderLookupErrorView(new ApiError("x", "NOT_FOUND", 404), "/a");
  assert.match(notFound.body, /Không tìm thấy/);
  assert.equal(notFound.actions[0].href, "/a");
});

test("frozen fractional grants use shared display, independent of catalog and workspace", () => {
  const view = describeOrder(order({ credit_grant_ms: 299999 }), {
    ...ctx,
    workspaceName: "Shop mới",
  });
  assert.equal(view.title, "Đã cộng số dư vào Shop mới");
  assert.match(view.body, /Đã cộng 4,9 phút\./);
  assert.equal(view.actions[0].label, "Về Studio");
});

test("a paid order says what was added from the ORDER and the total left from the wallet", () => {
  const wallet = {
    live_minutes: { remaining: 60, nearest_expires_at: null, lots: [] },
    photo_units: { remaining: 25, nearest_expires_at: null, lots: [] },
    video_units: { remaining: 2, nearest_expires_at: null, lots: [] },
  };
  const frozen = { credit_grant_ms: 55 * 60_000, photo_units: 20, video_units: 2 };
  // The catalog now says something else (or nothing): the order's frozen numbers win.
  const plan = { name: "Combo Shop", live_minutes: 99, photo_units: 99, video_units: 99 } as never;
  const view = describeOrder(order(frozen), { ...ctx, plan, wallet });
  assert.match(view.body, /Đã cộng 55 phút, 20 lượt ảnh, 2 lượt video\./);
  assert.match(view.body, /Tổng còn: 60 phút, 25 lượt ảnh, 2 lượt video\./);
  const noCatalog = describeOrder(order(frozen), { ...ctx, plan: null });
  assert.match(noCatalog.body, /Đã cộng 55 phút, 20 lượt ảnh, 2 lượt video\./);
  assert.doesNotMatch(noCatalog.body, /Tổng còn/);
  // An order that does not report photo/video never turns them into 0: it says to look in Studio.
  const old = describeOrder(order({}), ctx);
  assert.match(old.body, /Đã cộng 60 phút\. Xem lượt ảnh và lượt video trong Studio\./);
});

test("an order that granted nothing ('none') is never reported as added", () => {
  const view = describeOrder(order({ credit_grant_status: "none", credit_grant_ms: 0 }), ctx);
  assert.doesNotMatch(view.title + view.body, /Đã cộng/);
  assert.equal(view.title, "Đã nhận thanh toán");
  assert.equal(view.poll, false);
  // pending still polls and failed still warns.
  assert.equal(describeOrder(order({ credit_grant_status: "pending" }), ctx).poll, true);
  assert.equal(describeOrder(order({ credit_grant_status: "failed" }), ctx).tone, "warn");
});

test("a reused order is stale when photo or video units differ, and the warning names all three", () => {
  const plan = {
    code: "combo-shop",
    amount_vnd: 499000,
    live_minutes: 55,
    photo_units: 20,
    video_units: 2,
  };
  const same = {
    plan_code: "combo-shop",
    amount_vnd: 499000,
    credit_grant_ms: 55 * 60_000,
    photo_units: 20,
    video_units: 2,
  };
  assert.equal(checkoutOrderDiffers(same, plan), false);
  assert.equal(checkoutOrderDiffers({ ...same, photo_units: 10 }, plan), true);
  assert.equal(checkoutOrderDiffers({ ...same, video_units: undefined }, plan), true);
  assert.equal(orderBenefitText(orderUnits(same)), "55 phút, 20 lượt ảnh, 2 lượt video");
});

test("order plan label uses plan_code and the catalog name, never undefined", async () => {
  const { orderPlanLabel } = await import("../src/customer/billingText.ts");
  const plans = [{ code: "pro", name: "Gói Pro" }];
  assert.equal(orderPlanLabel({ plan_code: "pro" }, plans), "Gói Pro");
  assert.equal(orderPlanLabel({ plan_code: "old_code" }, plans), "old_code");
  assert.equal(orderPlanLabel({}, plans), "Gói dịch vụ");
});

test("TEST billing times use Vietnam time across midnight", async () => {
  const { formatBillingTime } = await import("../src/customer/billingText.ts");
  const instant = "2026-12-01T18:05:06Z";
  const expected = new Date(instant).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  assert.equal(formatBillingTime(instant), expected);
  assert.equal(formatBillingTime(Date.parse(instant)), expected);
  assert.notEqual(expected, new Date(instant).toLocaleString("vi-VN", { timeZone: "UTC" }));
});
