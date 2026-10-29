import assert from "node:assert/strict";
import test from "node:test";
import * as marketing from "../src/marketing.ts";
import { publicFAQs, publicHomepageSchema } from "../src/marketing.ts";

test("prices are never hard-coded in the contract: they come from the plan API", () => {
  assert.ok(!("publicMinutePacks" in marketing));
});

test("homepage schema describes the visible paid lots without invented reviews or free offers", () => {
  assert.equal(publicHomepageSchema["@type"], "Service");
  // Prices come from the plan API; the SEO schema must not carry a hard-coded copy.
  assert.ok(!("offers" in publicHomepageSchema));
  assert.doesNotMatch(
    JSON.stringify(publicHomepageSchema),
    /aggregateRating|reviewCount|priceValidUntil|Unlimited|TikTok|YouTube|"price"/,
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
