import assert from "node:assert/strict";
import { test } from "node:test";
import {
  emptyForm,
  hasControlChars,
  parseConfig,
  validateOrder,
} from "../src/features/media-orders/model.ts";
import { createMediaOrdersApi } from "../src/api/mediaOrders.ts";

test("control characters are caught before sending", () => {
  assert.equal(hasControlChars("a\tb\nc"), false);
  assert.equal(hasControlChars("a\u0007b"), true);
  for (const bad of ["a\rb", "a\u0085b", "a\u009bb", "a\u007fb"]) {
    assert.equal(hasControlChars(bad), true, JSON.stringify(bad));
  }
  const f = { ...emptyForm("photo"), product_name: "A", product_type: "B", style_notes: "x\u0000" };
  assert.ok(validateOrder("photo", f, 1, 1, parseConfig({ enabled: true })).style_notes);
});

test("order list with a wrong shape is an error, not an empty list", async () => {
  const mk = (value: unknown) => createMediaOrdersApi({ request: (async () => value) as never });
  await assert.rejects(mk({}).listMediaOrders("t"), { code: "MEDIA_ORDER_SHAPE" });
  await assert.rejects(mk({ orders: [{ nope: 1 }] }).listMediaOrders("t"), {
    code: "MEDIA_ORDER_SHAPE",
  });
  const page = await mk({
    orders: [{ id: "o1", order_type: "photo", quantity: 1 }],
    has_more: true,
  }).listMediaOrders("t");
  assert.equal(page.orders.length, 1);
  assert.equal(page.hasMore, true);
  assert.equal((await mk({ orders: [] }).listMediaOrders("t")).orders.length, 0);
});
