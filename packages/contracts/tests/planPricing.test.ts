import assert from "node:assert/strict";
import test from "node:test";
import {
  commonValidityDays,
  groupPlans,
  planLines,
  planRetailPrice,
  type PricingPlan,
} from "../src/planPricing.ts";

const plan = (code: string, amount: number, units: Partial<PricingPlan>): PricingPlan => ({
  code,
  name: code,
  amount_vnd: amount,
  checkout_enabled: true,
  credit_validity_seconds: 30 * 86_400,
  ...units,
});

// The ten plans as the customer API sends them: totals only, gifts come from the code table.
const ten = [
  plan("img10", 50_000, { photo_units: 10 }),
  plan("img20", 90_000, { photo_units: 22 }),
  plan("img50", 220_000, { photo_units: 55 }),
  plan("vid1", 99_000, { video_units: 1 }),
  plan("vid3", 149_000, { video_units: 3, photo_units: 5 }),
  plan("vid5", 249_000, { video_units: 6 }),
  plan("live30", 249_000, { live_minutes: 30, photo_units: 10 }),
  plan("live55", 449_000, { live_credit_minutes: 55, photo_units: 10, video_units: 1 }),
  plan("combo-shop", 499_000, { live_minutes: 30, photo_units: 10, video_units: 3 }),
  plan("combo-pro", 999_000, { live_minutes: 60, photo_units: 30, video_units: 6 }),
];

test("plans fall into four blocks, cheapest first, unpriced or disabled plans left out", () => {
  const groups = groupPlans([
    ...ten,
    plan("off", 1, { photo_units: 1, checkout_enabled: false }),
    plan("empty", 1, {}),
  ]);
  assert.deepEqual(
    groups.map((group) => group.id),
    ["combo", "live", "photo", "video"],
  );
  assert.equal(
    groups.reduce((total, group) => total + group.items.length, 0),
    10,
  );
  for (const group of groups) {
    const prices = group.items.map((view) => view.plan.amount_vnd);
    assert.deepEqual(
      prices,
      [...prices].sort((a, b) => a - b),
    );
  }
  // Live Standard gifts a video but stays an AI livestream plan; Combo Shop carries the badge.
  const live = groups.find((group) => group.id === "live");
  assert.ok(live?.items.some((view) => view.plan.code === "live55"));
  const shop = groups[0]!.items.find((view) => view.plan.code === "combo-shop");
  assert.match(shop!.badge, /shop nhỏ/);
});

test("gift line is separate and never negative; unknown codes show totals as they are", () => {
  assert.deepEqual(planLines(ten[7]!), [
    { text: "55 phút AI live", gift: false },
    { text: "Tặng 1 video và 10 ảnh", gift: true },
  ]);
  assert.deepEqual(planLines(plan("new", 1, { photo_units: 7 })), [{ text: "7 ảnh", gift: false }]);
  // A gift bigger than the total is a stale table, so it is ignored.
  assert.deepEqual(planLines(plan("img50", 1, { photo_units: 3 })), [
    { text: "3 ảnh", gift: false },
  ]);
});

test("struck-through price only when higher than the plan price", () => {
  assert.equal(planRetailPrice({ code: "img20", amount_vnd: 90_000 }), 110_000);
  assert.equal(planRetailPrice({ code: "img20", amount_vnd: 110_000 }), null);
  assert.equal(planRetailPrice({ code: "unknown", amount_vnd: 1 }), null);
});

test("common validity is claimed only when every plan agrees", () => {
  assert.equal(commonValidityDays(ten), 30);
  assert.equal(
    commonValidityDays([...ten, plan("x", 1, { credit_validity_seconds: 86_400 })]),
    null,
  );
});
