import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function view(name: string) {
  return readFileSync(new URL(`../src/features/platform-admin/views/${name}.tsx`, import.meta.url), "utf8");
}

test("business views stay read-only, semantic, and never render raw HTML", () => {
  for (const name of ["RevenueView", "UsersView", "MerchantsView", "FeedbackView", "SurveyContactsPanel"]) {
    const source = view(name);
    assert.match(source, /<h[23]/, `${name} needs a visible heading`);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(source, /method=["'](?:post|put|patch|delete)/i);
  }
});

test("revenue view preserves paid evidence and missing recurring metrics", () => {
  const source = view("RevenueView");
  for (const field of ["paid_revenue_vnd", "paid_count", "aov_vnd", "mrr", "arr", "refunds", "series"])
    assert.ok(source.includes(field), `missing revenue field ${field}`);
  assert.match(source, /TrendChart/);
  assert.match(source, /format=\{vnd\}/);
  assert.match(source, /Chi phí ước tính và Live Credit/);
  assert.doesNotMatch(source, /\bmrr\b[^\n]*\?\?\s*0|\barr\b[^\n]*\?\?\s*0|\brefunds\b[^\n]*\?\?\s*0/);
});

test("customer directory exposes approved contact data but no credential fields", () => {
  const source = view("UsersView");
  assert.match(source, /row\.email/);
  assert.match(source, /row\.phone \?\? "Chưa có số điện thoại"/);
  assert.match(source, /row\.workspaces/);
  assert.match(source, /row\.last_activity/);
  assert.match(source, /row\.email_consent/);
  assert.match(source, /row\.phone_consent/);
  assert.doesNotMatch(source, /row\.(?:password|password_hash|token|refresh_token|auth_provider)/);
  assert.match(source, /platform-admin__wrap-text/);
});

test("feedback summary and list remain independent and message is plain React text", () => {
  const source = view("FeedbackView");
  assert.match(source, /summary\.kind !== "ready"/);
  assert.match(source, /page\.kind !== "ready"/);
  assert.match(source, /\{row\.message\}/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  for (const field of ["submissions", "unique_customers", "average_rating", "follow_up_allowed", "new_unresolved"])
    assert.ok(source.includes(field), `missing feedback summary ${field}`);
  assert.match(source, /row\.email/);
  assert.match(source, /row\.phone \?\? "Chưa có số điện thoại"/);
});

test("survey contacts enforce channel minimization and provide no send or export action", () => {
  const source = view("SurveyContactsPanel");
  assert.match(source, /data\.channel === "email"/);
  assert.match(source, /row\.email \?\? "Chưa có email"/);
  assert.match(source, /row\.phone \?\? "Chưa có số điện thoại"/);
  assert.match(source, /evaluated_candidates/);
  assert.match(source, /has_more_candidates/);
  assert.doesNotMatch(source, /download=|>\s*Xuất|gửi khảo sát|copy-all|>\s*Gửi\b/i);
});

test("all tabular business views provide accessible captions through DataTable", () => {
  for (const name of ["UsersView", "MerchantsView", "FeedbackView", "SurveyContactsPanel"])
    assert.match(view(name), /<DataTable[\s\S]*caption=/, `${name} needs a table caption`);
});


test("dashboard makes all completed business views reachable through bounded navigation", () => {
  const dashboard = readFileSync(new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url), "utf8");
  const navigation = readFileSync(new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url), "utf8");
  for (const name of ["RevenueView", "UsersView", "MerchantsView", "FeedbackView", "SurveyContactsPanel"])
    assert.ok(dashboard.includes(name), `dashboard must render ${name}`);
  for (const reader of ["readAdminUsers", "readAdminMerchants", "readFeedbackPage", "readSurveyContacts"])
    assert.ok(dashboard.includes(reader), `dashboard must load ${reader}`);
  assert.match(dashboard, /activeView/);
  for (const id of ["overview", "revenue", "users", "merchants", "feedback"])
    assert.match(dashboard, new RegExp(`activeView === ["']${id}["']`));
  assert.match(navigation, /items\s*=\s*adminNavigationItems/);
  assert.match(dashboard, /businessNavigationItems/);
});

test("customer search and feedback pagination own separate resettable state", () => {
  const dashboard = readFileSync(new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /userSearch/);
  assert.match(dashboard, /userOffset/);
  assert.match(dashboard, /setUserOffset\(0\)/);
  assert.match(dashboard, /feedbackOffset/);
  assert.match(dashboard, /surveyChannel/);
  assert.match(dashboard, /surveyCohort/);
});


test("merchant, feedback and survey pagination are independently reachable and reset with scope changes", () => {
  const dashboard = readFileSync(new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url), "utf8");
  const merchants = view("MerchantsView");
  const survey = view("SurveyContactsPanel");
  for (const state of ["merchantOffset", "feedbackOffset", "surveyOffset"])
    assert.ok(dashboard.includes(state), `missing ${state}`);
  assert.match(merchants, /onPageChange/);
  assert.match(survey, /onPageChange/);
  assert.match(dashboard, /setMerchantOffset\(0\)/);
  assert.match(dashboard, /setFeedbackOffset\(0\)/);
  assert.match(dashboard, /setSurveyOffset\(0\)/);
  assert.match(dashboard, /offset:\s*merchantOffset/);
  assert.match(dashboard, /offset:\s*surveyOffset/);
});
