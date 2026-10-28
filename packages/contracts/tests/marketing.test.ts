import assert from "node:assert/strict";
import test from "node:test";
import { publicMinutePacks, publicFAQs, publicHomepageSchema } from "../src/marketing.ts";

test("public pricing lists only the four approved paid minute lots", () => {
  assert.deepEqual(
    publicMinutePacks.map(({ code, minutes, priceVnd, validityHours }) => [
      code,
      minutes,
      priceVnd,
      validityHours,
    ]),
    [
      ["day-30m", 30, 49000, 24],
      ["day-60m", 60, 79000, 24],
      ["week-420m", 420, 499000, 168],
      ["month-1800m", 1800, 1799000, 720],
    ],
  );
});

test("homepage schema describes the visible paid lots without invented reviews or free offers", () => {
  assert.equal(publicHomepageSchema["@type"], "Service");
  assert.deepEqual(
    publicHomepageSchema.offers.map(({ price, priceCurrency }) => [price, priceCurrency]),
    publicMinutePacks.map(({ priceVnd }) => [priceVnd, "VND"]),
  );
  assert.doesNotMatch(
    JSON.stringify(publicHomepageSchema),
    /aggregateRating|reviewCount|priceValidUntil|Unlimited|TikTok|YouTube/,
  );
  assert.ok(
    publicHomepageSchema.offers.every(({ description }) => description.includes("hết hạn")),
  );
});

test("FAQ answers disclose supported channel, single host, expiry and admin-only trial", () => {
  const answers = publicFAQs.map(({ answer }) => answer).join(" ");
  for (const fact of [
    "Facebook Live",
    "một Người dẫn AI",
    "không cộng dồn",
    "không hoàn tiền",
    "10 phút",
    "14 ngày",
    "quản trị",
    "chưa xác định",
  ])
    assert.ok(answers.includes(fact), fact);
  assert.doesNotMatch(answers, /999\.000|không hết hạn|24\/7/);
});
