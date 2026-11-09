import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/api/errors.ts";
import { classifyWalletError, parseWallet } from "../src/api/wallet.ts";
import {
  commonValidityDays,
  groupPlans,
  planLines,
  planRetailPrice,
} from "../src/customer/planPricing.ts";
import type { ServicePlan } from "../src/customer/types.ts";
import {
  creditedText,
  expiryWarnings,
  lotText,
  nearestExpiryText,
} from "../src/customer/walletText.ts";

const rows: [string, string, number, number, number, number][] = [
  ["img10", "Ảnh 10", 50000, 0, 10, 0],
  ["img20", "Ảnh 20", 100000, 0, 22, 0],
  ["img50", "Ảnh 50", 250000, 0, 55, 0],
  ["vid1", "Video 1", 49000, 0, 0, 1],
  ["vid3", "Video 3", 147000, 0, 5, 3],
  ["vid5", "Video 5", 245000, 0, 0, 6],
  ["live30", "Live Basic", 249000, 30, 10, 0],
  ["live55", "Live Standard", 419000, 55, 10, 1],
  ["combo-shop", "Combo Shop", 499000, 55, 20, 2],
  ["combo-pro", "Combo Pro", 999000, 110, 45, 4],
];
const plans = rows.map(
  ([code, name, amount_vnd, live_minutes, photo_units, video_units]) =>
    ({
      code,
      name,
      amount_vnd,
      live_minutes,
      photo_units,
      video_units,
      checkout_enabled: true,
      credit_validity_seconds: 2_592_000,
      badge: "",
      featured: false,
    }) as unknown as ServicePlan,
);
const text = (code: string) =>
  planLines(plans.find((plan) => plan.code === code)!).map(
    (line) => (line.gift ? "+" : "") + line.text,
  );

test("ten plans fall into four blocks, cheapest first", () => {
  const groups = groupPlans(plans);
  assert.deepEqual(
    groups.map((group) => [group.id, group.items.map((view) => view.plan.code)]),
    [
      ["combo", ["combo-shop", "combo-pro"]],
      ["live", ["live30", "live55"]],
      ["photo", ["img10", "img20", "img50"]],
      ["video", ["vid1", "vid3", "vid5"]],
    ],
  );
});

test("gifts are a separate line and never added into the pack's own number", () => {
  assert.deepEqual(text("img20"), ["20 ảnh", "+Tặng 2 ảnh"]);
  assert.deepEqual(text("img50"), ["50 ảnh", "+Tặng 5 ảnh"]);
  assert.deepEqual(text("vid3"), ["3 video", "+Tặng 5 ảnh"]);
  assert.deepEqual(text("vid5"), ["5 video", "+Tặng 1 video"]);
  assert.deepEqual(text("live30"), ["30 phút AI live", "+Tặng 10 ảnh"]);
  assert.deepEqual(text("live55"), ["55 phút AI live", "+Tặng 1 video và 10 ảnh"]);
  assert.deepEqual(text("combo-pro"), ["110 phút AI live", "45 ảnh", "4 video"]);
  assert.deepEqual(text("img10"), ["10 ảnh"]);
});

test("an unknown code shows its totals as they are; a stale gift never goes negative", () => {
  const other = { ...plans[0], code: "new-pack", photo_units: 7 } as ServicePlan;
  assert.deepEqual(
    planLines(other).map((line) => line.text),
    ["7 ảnh"],
  );
  const stale = { ...plans[1], photo_units: 1 } as ServicePlan;
  assert.deepEqual(
    planLines(stale).map((line) => line.text),
    ["1 ảnh"],
  );
});

test("only Combo Shop carries a badge; disabled and empty plans are not listed", () => {
  const groups = groupPlans([
    ...plans,
    { ...plans[0], code: "off", checkout_enabled: false } as ServicePlan,
    { ...plans[0], code: "old", photo_units: 0 } as ServicePlan,
  ]);
  const all = groups.flatMap((group) => group.items);
  assert.equal(all.length, 10);
  assert.deepEqual(
    all.filter((view) => view.badge).map((view) => view.plan.code),
    ["combo-shop"],
  );
});

test("the common validity is claimed only when every plan agrees", () => {
  assert.equal(commonValidityDays(plans), 30);
  assert.equal(
    commonValidityDays([plans[0], { ...plans[1], credit_validity_seconds: 86_400 }]),
    null,
  );
});

test("no pricing wording says credit", () => {
  for (const code of rows.map((row) => row[0]))
    assert.doesNotMatch(text(code).join(" "), /credit/i);
});

const wallet = parseWallet({
  live_minutes: {
    remaining: 60,
    nearest_expires_at: "2026-12-15T10:00:00Z",
    lots: [
      { id: "a", remaining: 12, expires_at: "2026-12-15T10:00:00Z" },
      { id: "b", remaining: 48, expires_at: "2027-01-10T10:00:00Z" },
      { id: "c", remaining: 0, expires_at: "2026-11-01T10:00:00Z" },
    ],
  },
  photo_units: { remaining: 0, nearest_expires_at: null, lots: [] },
  video_units: { remaining: 2, nearest_expires_at: "2026-12-30T10:00:00Z", lots: [] },
});

test("the wallet drops empty lots and needs all three kinds", () => {
  assert.equal(wallet.live_minutes.lots.length, 2);
  assert.throws(() => parseWallet({ live_minutes: { remaining: 1 } }));
  assert.throws(() => parseWallet(null));
});

test("a 503 or an unreadable wallet is unavailable, never zero", () => {
  assert.deepEqual(classifyWalletError(new ApiError("x", "WALLET_UNAVAILABLE", 503)), {
    kind: "unavailable",
  });
  assert.deepEqual(classifyWalletError(new ApiError("x", "FORBIDDEN", 403)), { kind: "forbidden" });
  assert.deepEqual(classifyWalletError(new TypeError("fetch failed")), { kind: "unavailable" });
});

test("nearest expiry names only the date, never a summed amount (the API sends at most 5 lots)", () => {
  assert.equal(
    nearestExpiryText("live_minutes", wallet.live_minutes),
    "Sắp hết hạn: một phần phút live vào ngày 15/12",
  );
  assert.equal(nearestExpiryText("photo_units", wallet.photo_units), null);
  assert.equal(
    lotText("live_minutes", wallet.live_minutes.lots[1]),
    "48 phút · hết hạn ngày 10/01",
  );
});

test("the banner shows only what expires within 3 days, once per kind", () => {
  const at = (iso: string) => Date.parse(iso);
  assert.equal(expiryWarnings(wallet, at("2026-12-01T00:00:00Z")).length, 0);
  const near = expiryWarnings(wallet, at("2026-12-13T00:00:00Z"));
  assert.deepEqual(
    near.map((warning) => warning.kind),
    ["live_minutes"],
  );
  assert.match(near[0].text, /một phần phút live vào ngày 15\/12/);
  // Already past: no banner (it is gone from the balance, not "about to").
  assert.equal(expiryWarnings(wallet, at("2026-12-16T00:00:00Z")).length, 0);
});

test("after payment: what was added, then the total left", () => {
  assert.equal(
    creditedText({ live: 55, photo: 20, video: 2 }, wallet),
    "Đã cộng 55 phút, 20 lượt ảnh, 2 lượt video. Tổng còn: 60 phút, 2 lượt video.",
  );
  assert.match(creditedText({ live: 0, photo: 10, video: 0 }, null), /^Đã cộng 10 lượt ảnh\./);
  assert.doesNotMatch(creditedText({ live: 5, photo: 0, video: 0 }, wallet), /credit/i);
});

test("the struck-through retail price shows only when it is above the plan price", () => {
  const retail = Object.fromEntries(plans.map((plan) => [plan.code, planRetailPrice(plan)]));
  assert.deepEqual(retail, {
    img10: null,
    img20: 110_000,
    img50: 275_000,
    vid1: null,
    vid3: 172_000,
    vid5: 294_000,
    live30: 279_000,
    live55: 518_000,
    "combo-shop": 617_000,
    "combo-pro": 1_259_000,
  });
  // An unknown code shows nothing; a plan priced at or above its retail value shows nothing.
  assert.equal(planRetailPrice({ code: "new-pack", amount_vnd: 10 }), null);
  assert.equal(planRetailPrice({ code: "img20", amount_vnd: 110_000 }), null);
  assert.equal(planRetailPrice({ code: "img20", amount_vnd: 120_000 }), null);
});
