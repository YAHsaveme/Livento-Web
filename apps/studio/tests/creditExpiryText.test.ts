import assert from "node:assert/strict";
import test from "node:test";
import { creditExpiryText, lotExpiryText } from "../src/components/creditExpiryText.ts";
import { packValidityText, describeOrder } from "../src/customer/billingText.ts";
import { formatVND } from "../src/customer/format.ts";
import type { LiveCreditSummary } from "../src/types.ts";
import type { PaymentOrder } from "../src/customer/types.ts";

test("old API has no invented expiry; invalid dates are safe", () => {
  assert.equal(creditExpiryText({} as LiveCreditSummary), null);
  assert.equal(creditExpiryText({ nearest_expires_at: "bad" } as LiveCreditSummary), null);
});

test("lot expiry is unknown for missing or invalid legacy values, never unlimited", () => {
  for (const value of [undefined, null, "", "bad"]) {
    assert.equal(lotExpiryText(value), "Chưa xác định hạn sử dụng");
  }
});

test("expiry dates are reported in Vietnam even when the browser is elsewhere", () => {
  assert.match(lotExpiryText("2026-10-26T18:30:00Z"), /27\/10\/2026/);
  assert.equal(
    creditExpiryText({ nearest_expires_at: "2026-10-26T18:30:00Z" } as LiveCreditSummary, 0)?.text,
    "Hạn gần nhất: 01:30 ngày 27/10.",
  );
});
test("expiry warns at exactly 24 hours, then asks for refresh after expiry", () => {
  const now = Date.parse("2026-10-25T07:30:00Z");
  const summary = { nearest_expires_at: "2026-10-26T07:30:00Z" } as LiveCreditSummary;
  assert.equal(creditExpiryText(summary, now)?.soon, true);
  assert.match(creditExpiryText(summary, now)?.text ?? "", /ngày \d{2}\/\d{2}/);
  assert.equal(creditExpiryText(summary, now - 1)?.soon, false);
  assert.match(creditExpiryText(summary, now + 86400000)?.text ?? "", /cập nhật số dư/);
});
test("approved prices and exact elapsed-hour validity use Vietnamese text", () => {
  assert.deepEqual([49000, 79000, 499000, 1799000].map(formatVND), [
    "49.000đ",
    "79.000đ",
    "499.000đ",
    "1.799.000đ",
  ]);
  for (const [seconds, hours] of [
    [86400, 24],
    [604800, 168],
    [2592000, 720],
  ]) {
    assert.match(packValidityText(seconds), new RegExp(`${hours} giờ`));
  }
  const view = describeOrder(
    {
      status: "paid",
      credit_grant_status: "granted",
      credit_grant_ms: 1800000,
      credit_validity_seconds: 86400,
    } as PaymentOrder,
    { cancelled: false, waitedMs: 0, productName: "Gói ngày" },
  );
  assert.match(view.body, /24 giờ/);
  assert.match(view.body, /không được hoàn tiền/);
  assert.doesNotMatch(view.body, /không hết hạn/);
});
