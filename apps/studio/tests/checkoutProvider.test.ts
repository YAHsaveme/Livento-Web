import assert from "node:assert/strict";
import { test } from "node:test";
import { CHECKOUT_PROVIDER, isTrustedCheckoutURL } from "../src/customer/checkoutProvider.ts";
test("UI-only checkout preserves PayOS with trusted HTTPS hosts", () => {
  assert.equal(CHECKOUT_PROVIDER, "payos");
  assert.equal(isTrustedCheckoutURL("https://pay.payos.vn/order", CHECKOUT_PROVIDER), true);
  for (const url of [
    "http://pay.payos.vn",
    "https://evilpayos.vn",
    "https://payos.vn.evil.com",
    "https://user@payos.vn",
    "https://payos.vn:444",
  ])
    assert.equal(isTrustedCheckoutURL(url, CHECKOUT_PROVIDER), false);
});
