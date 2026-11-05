import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as credit from "../src/credit.ts";
import * as marketing from "../src/marketing.ts";
import { publicFAQs, publicHomepageSchema } from "../src/marketing.ts";

test("pricing and checkout retain approved policy without numeric marketing promises", () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
  for (const file of [
    "../../../apps/studio/src/site/home/HeroSection.tsx",
    "../../../apps/studio/src/site/home/HomePage.tsx",
  ]) {
    assert.doesNotMatch(read(file), /49[.,]000|30 phút|24 giờ/);
  }
  for (const file of [
    "../../../apps/studio/src/customer/TopupPacks.tsx",
    "../../../apps/site/components/PlanCredits.tsx",
    "../../../apps/studio/src/site/billing/CheckoutPage.tsx",
  ]) {
    const source = read(file);
    assert.match(source, /trialPolicyText/);
    assert.match(source, /không cộng dồn, không hoàn tiền/);
    assert.match(source, /(?:packValidityText|validityText|billingPeriodText)\(/);
  }
});

test("public FAQ and Studio consume one neutral trial policy", () => {
  const policy = credit.trialPolicyText;
  assert.equal(typeof policy, "string");
  for (const fact of ["quản trị", "khi cấp", "tài khoản"]) assert.ok(policy.includes(fact), fact);
  assert.doesNotMatch(policy, /\d|10\s*phút|14\s*ngày/);
  assert.equal(publicFAQs.find(({ question }) => question.includes("dùng thử"))?.answer, policy);
});

test("Studio trial copy does not invent quantities and uses the shared policy", () => {
  const chip = readFileSync(
    new URL("../../../apps/studio/src/components/CreditChip.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(chip, /10\s*phút|14\s*ngày/);
  assert.match(chip, /\{free && <p>\{trialPolicyText\}<\/p>\}/);
  assert.match(chip, /import \{[^}]*trialPolicyText[^}]*\} from "@livento\/web-contract"/);
  const visual = readFileSync(
    new URL("../../../apps/studio/tools/visual-check-live-credit.cjs", import.meta.url),
    "utf8",
  );
  assert.match(visual, /import\("\.\.\/\.\.\/\.\.\/packages\/contracts\/src\/credit\.ts"\)/);
  assert.match(visual, /getByText\(trialPolicyText, \{ exact: true \}\)/);
  assert.ok(
    visual.includes(
      String.raw`assert.doesNotMatch(await dialog.innerText(), /10\s*phút|14\s*ngày/)`,
    ),
  );
});

test("Studio no-JavaScript fallback discloses the shared account-specific trial policy", () => {
  const html = readFileSync(new URL("../../../apps/studio/index.html", import.meta.url), "utf8");
  const fallback = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1];
  assert.ok(fallback, "a no-JavaScript fallback must remain available");
  assert.ok(fallback.replace(/\s+/g, " ").includes(credit.trialPolicyText));
  assert.doesNotMatch(fallback, /10\s*phút|14\s*ngày/);
});

test("billing browser fixture proves server CTA and workspace checkout contract", () => {
  const gate = readFileSync(
    new URL("../../../apps/studio/tools/test-review-billing.cjs", import.meta.url),
    "utf8",
  );
  assert.match(gate, /cta_label: serverCtaLabel/);
  assert.match(gate, /const serverPackName = "Nạp 60 phút"/);
  assert.match(gate, /name: serverPackName/);
  assert.ok(gate.includes("const topupAccessibleName = `${serverCtaLabel}: ${serverPackName}`;"));
  assert.match(gate, /name: topupAccessibleName, exact: true/);
  assert.ok(gate.includes("assert.equal(await topup.count(), 1);"));
  assert.ok(gate.includes("assert.equal(await topup.innerText(), serverCtaLabel);"));
  assert.ok(
    gate.includes('assert.equal(await topup.getAttribute("aria-label"), topupAccessibleName);'),
  );
  assert.match(gate, /\/thanh-toan\?plan=day-60m&workspace=\$\{tenantID\}/);
});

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
    "quản trị",
    "chưa xác định",
  ])
    assert.ok(answers.includes(fact), fact);
  assert.doesNotMatch(answers, /999\.000|không hết hạn|24\/7|10\s*phút|14\s*ngày/);
});
