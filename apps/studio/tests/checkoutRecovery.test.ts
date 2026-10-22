import assert from "node:assert/strict";
import test from "node:test";
import {
  checkoutOrderDiffers,
  creditGrantText,
  describeOrder,
} from "../src/customer/billingText.ts";
import type { PaymentOrder } from "../src/customer/types.ts";

test("payment result retains the paid workspace and a bounded grant wait", () => {
  const order = {
    id: "order-1",
    tenant_id: "workspace-b",
    plan_code: "topup_60",
    status: "paid",
    credit_grant_status: "granted",
    credit_grant_ms: 3600000,
  } as PaymentOrder;
  const context = { cancelled: false, waitedMs: 180000, productName: "60 phút" };
  assert.equal(describeOrder(order, context).actions[0].href, "/studio?workspace=workspace-b");
  const slow = describeOrder({ ...order, credit_grant_status: "pending" }, context);
  assert.equal(slow.poll, false);
  assert.match(slow.title, /đối soát/);
  assert.ok(
    slow.actions.some((action) => action.href.includes("module=workspace#billing-history")),
  );
  assert.ok(slow.actions.some((action) => action.href === "/lien-he"));
  assert.doesNotMatch(slow.body, /dưới một phút/);
});

test("history distinguishes payment from delivery and shows the purchased minutes", () => {
  const paid = {
    status: "paid",
    credit_grant_status: "pending",
    credit_grant_ms: 3600000,
  } as PaymentOrder;
  assert.match(creditGrantText(paid), /Đang chờ cộng 60 phút live/);
  assert.match(
    creditGrantText({ ...paid, credit_grant_status: "failed" }),
    /Chưa cộng được 60 phút live.*Không thanh toán lại/,
  );
  assert.equal(
    creditGrantText({ ...paid, credit_grant_status: "granted" }),
    "Đã cộng 60 phút live.",
  );
  assert.match(creditGrantText({ ...paid, status: "pending" }), /thanh toán chưa hoàn tất/);
});

test("a reused pending order with a frozen price or minutes that differ from the shown plan is flagged", () => {
  const plan = { code: "topup_60", amount_vnd: 100_000, live_credit_minutes: 60 };
  const order = { plan_code: "topup_60", amount_vnd: 100_000, credit_grant_ms: 3_600_000 };
  assert.equal(checkoutOrderDiffers(order, plan), false);
  assert.equal(checkoutOrderDiffers({ ...order, amount_vnd: 90_000 }, plan), true);
  assert.equal(checkoutOrderDiffers({ ...order, credit_grant_ms: 1_800_000 }, plan), true);
  assert.equal(checkoutOrderDiffers({ ...order, plan_code: "topup_30" }, plan), true);
});

test("payment result page forgets the checkout key of a final order", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(
    new URL("../src/site/billing/PaymentResultPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(page, /forgetCheckoutOrder\(window\.sessionStorage, order\.id\)/);
});
