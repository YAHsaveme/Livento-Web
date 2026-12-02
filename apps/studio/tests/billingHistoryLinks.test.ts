import assert from "node:assert/strict";
import test from "node:test";
import { billingOrderResultHref } from "../src/customer/billingText.ts";

test("TEST history opens the result for the selected order", () => {
  assert.equal(billingOrderResultHref("TEST-order"), "/thanh-toan/ket-qua?livento_order_id=TEST-order");
  const orderID = "TEST & status=cancel#fragment";
  const url = new URL(billingOrderResultHref(orderID), "https://example.invalid");
  assert.deepEqual([...url.searchParams], [["livento_order_id", orderID]]);
  assert.equal(url.hash, "");
});
