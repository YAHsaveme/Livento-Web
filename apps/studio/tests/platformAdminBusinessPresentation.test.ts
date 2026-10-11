import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function view(name: string) {
  return readFileSync(
    new URL(`../src/features/platform-admin/views/${name}.tsx`, import.meta.url),
    "utf8",
  );
}

test("business views stay read-only, semantic, and never render raw HTML", () => {
  for (const name of [
    "RevenueView",
    "UsersView",
    "MerchantsView",
    "FeedbackView",
    "SurveyContactsPanel",
  ]) {
    const source = view(name);
    assert.match(source, /<h[23]/, `${name} needs a visible heading`);
    assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(source, /method=["'](?:post|put|patch|delete)/i);
  }
});

test("revenue view preserves paid evidence and missing recurring metrics", () => {
  const source = view("RevenueView");
  for (const field of [
    "paid_revenue_vnd",
    "paid_count",
    "aov_vnd",
    "mrr",
    "arr",
    "refunds",
    "series",
  ])
    assert.ok(source.includes(field), `missing revenue field ${field}`);
  assert.match(source, /TrendChart/);
  assert.match(source, /format=\{vnd\}/);
  assert.match(source, /Chi phí ước tính và Live Credit/);
  assert.doesNotMatch(
    source,
    /\bmrr\b[^\n]*\?\?\s*0|\barr\b[^\n]*\?\?\s*0|\brefunds\b[^\n]*\?\?\s*0/,
  );
});

test("customer view is aggregate-only and PII-free", () => {
  const source = view("UsersView");
  for (const field of [
    "registered_users",
    "new_users",
    "active_users",
    "inactive_users",
    "customers_with_workspace",
  ])
    assert.ok(source.includes(field), `missing aggregate customer field ${field}`);
  assert.doesNotMatch(
    source,
    /<DataTable|row\.|type=["']search["']|onSearchChange|Tìm khách hàng/i,
  );
  assert.doesNotMatch(source, /readAdminUsers|email_verified|phone_verified|password|token/i);
});

test("feedback keeps aggregate evidence but never renders raw comment or customer PII", () => {
  const source = view("FeedbackView");
  assert.match(source, /summary\.kind !== "ready"/);
  for (const field of [
    "submissions",
    "unique_customers",
    "average_rating",
    "follow_up_allowed",
    "new_unresolved",
    "category_distribution",
    "rating_distribution",
  ])
    assert.ok(source.includes(field), `missing feedback summary ${field}`);
  assert.match(source, /BreakdownChart/);
  assert.doesNotMatch(
    source,
    /FeedbackPageV2|page\.|row\.|message|customer_name|dangerouslySetInnerHTML/,
  );
});

test("survey eligibility is aggregate-only and never exposes contact PII or send/export actions", () => {
  const source = view("SurveyContactsPanel");
  assert.match(source, /survey_email_eligible/);
  assert.match(source, /survey_phone_eligible/);
  assert.doesNotMatch(
    source,
    /SurveyContactsV2|<DataTable|row\.|evaluated_candidates|has_more_candidates/,
  );
  assert.doesNotMatch(source, /download=|>\s*Xuất|gửi khảo sát|copy-all|>\s*Gửi\b/i);
});

test("merchant area withholds entity records", () => {
  assert.doesNotMatch(view("MerchantsView"), /DataTable|row\.|state\.data|onPageChange/);
});

test("dashboard reaches aggregate business views without PII readers", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const navigation = readFileSync(
    new URL("../src/features/platform-admin/AdminNavigation.tsx", import.meta.url),
    "utf8",
  );
  for (const name of [
    "RevenueView",
    "UsersView",
    "MerchantsView",
    "FeedbackView",
    "SurveyContactsPanel",
  ])
    assert.ok(dashboard.includes(name), `dashboard must render ${name}`);
  for (const reader of ["readAdminOverview", "readFeedbackSummary"])
    assert.ok(dashboard.includes(reader), `dashboard must load ${reader}`);
  assert.doesNotMatch(dashboard, /readAdminUsers|readFeedbackPage|readSurveyContacts/);
  for (const id of ["overview", "revenue", "users", "merchants", "feedback"])
    assert.match(dashboard, new RegExp(`activeView === ["']${id}["']`));
  assert.match(navigation, /items\s*=\s*adminNavigationItems/);
  assert.match(dashboard, /fullNavigationItems/);
});

test("customer aggregate view never sends free-text identity search or individual pagination", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(dashboard, /userSearch|setUserSearch|userOffset|readAdminUsers/);
  assert.match(dashboard, /<UsersView state=\{overviewState\}/);
});

test("aggregate-only dashboard withholds entity rows and pagination", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(
    dashboard,
    /merchantOffset|readAdminMerchants|merchant_id|business_top_merchants|merchants\.items/,
  );
  assert.doesNotMatch(view("MerchantsView"), /DataTable|row\.|onPageChange/);
});

test("admin client exposes no individual PII reader call surface", () => {
  const client = readFileSync(
    new URL("../src/features/platform-admin/client.ts", import.meta.url),
    "utf8",
  );
  for (const reader of ["readAdminUsers", "readFeedbackPage", "readSurveyContacts"])
    assert.doesNotMatch(client, new RegExp(`export (?:async )?function ${reader}\\b`), reader);
  assert.doesNotMatch(client, /adminRead\(token,\s*"users"/);
  assert.doesNotMatch(client, /adminRead\(token,\s*"feedback"/);
  assert.doesNotMatch(client, /adminRead\(token,\s*"survey-contacts"/);
});

test("revenue view shows the full transaction funnel without fabricating counts", () => {
  const source = view("RevenueView");
  for (const field of ["transactions", "paid_count", "pending", "failed", "cancelled", "expired"])
    assert.ok(source.includes(`state.data.${field}`), `missing transaction metric ${field}`);
  for (const label of [
    "Tổng giao dịch",
    "Đã thanh toán",
    "Đang chờ",
    "Thất bại",
    "Đã hủy",
    "Hết hạn",
  ])
    assert.ok(source.includes(label), `missing transaction label ${label}`);
});

test("admin revenue UX exposes explicit day week month year commercial timeframes", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const revenue = view("RevenueView");
  for (const label of [
    "Ngày · 24 giờ qua",
    "Tuần · 7 ngày qua",
    "Tháng · 31 ngày qua",
    "Năm · 12 tháng qua",
  ])
    assert.ok(dashboard.includes(label), `missing timeframe ${label}`);
  assert.match(
    dashboard,
    /<RevenueView state=\{revenueState\} periodLabel=\{rangeLabels\[rangePreset\]\}/,
  );
  assert.match(revenue, /periodLabel/);
  assert.match(revenue, /Phân tích doanh thu:/);
});
