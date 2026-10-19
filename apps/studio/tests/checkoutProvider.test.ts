import assert from "node:assert/strict";
import { test } from "node:test";
import { CHECKOUT_PROVIDER, isTrustedCheckoutURL } from "../src/customer/checkoutProvider.ts";

test("the first release sells through PayOS", () => {
  assert.equal(CHECKOUT_PROVIDER, "payos");
});

test("a checkout address is followed only on the provider's own https domain", () => {
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn/web/abc123", "payos"), true);
  assert.equal(isTrustedCheckoutURL("https://payos.vn/x", "payos"), true);
  assert.equal(isTrustedCheckoutURL("https://test-payment.momo.vn/v2/x", "momo"), true);

  assert.equal(isTrustedCheckoutURL("http://pay.payos.vn/web/abc", "payos"), false, "plain http");
  assert.equal(
    isTrustedCheckoutURL("https://evilpayos.vn/web/abc", "payos"),
    false,
    "suffix without a dot",
  );
  assert.equal(
    isTrustedCheckoutURL("https://pay.payos.vn.evil.test/x", "payos"),
    false,
    "provider name as a prefix",
  );
  assert.equal(
    isTrustedCheckoutURL("https://pay.payos.vn/x", "momo"),
    false,
    "another provider's domain",
  );
  assert.equal(isTrustedCheckoutURL("not a url", "payos"), false);
});
