import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { billingOrderResultHref } from "../src/customer/billingText.ts";

test("TEST history opens the result for the selected order", () => {
  assert.equal(
    billingOrderResultHref("TEST-order"),
    "/thanh-toan/ket-qua?livento_order_id=TEST-order",
  );
  const orderID = "TEST & status=cancel#fragment";
  const url = new URL(billingOrderResultHref(orderID), "https://example.invalid");
  assert.deepEqual([...url.searchParams], [["livento_order_id", orderID]]);
  assert.equal(url.hash, "");
});

test("payment history scopes lookups to the starting account and skips stale workspace hints", () => {
  const source = readFileSync(
    new URL("../src/site/billing/PaymentResultPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /if \(isUUID\(remembered\)\)[\s\S]*?\[403, 404\]\.includes\(error\.status\)/,
  );
  assert.match(
    source,
    /const userID = api\.userID;\s*const order = await findOrder[\s\S]*?if \(!active \|\| userID !== api\.userID\) return;/,
  );
  assert.doesNotMatch(source, /if \(!online\) return;/);
  assert.match(source, /if \(online\) void load\(\);/);
  assert.match(
    source,
    /subscribeAccessToken\(\(\) => \{[\s\S]*?active = false;[\s\S]*?setSnapshot\(null\)/,
  );
});
