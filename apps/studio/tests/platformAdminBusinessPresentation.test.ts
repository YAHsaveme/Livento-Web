import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  foundationMetricIDs,
  parseAdminUsers,
  parseDataQuality,
  type AdminCustomerV2,
  type AnalyticsDataQualityV2,
} from "../src/features/platform-admin/contracts.ts";
import {
  businessQueryString,
  feedbackListQueryString,
  surveyContactsQueryString,
} from "../src/features/platform-admin/query.ts";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  PlatformReadError,
  readAdminUsers,
  readFeedbackPage,
  readSurveyContacts,
} from "../src/features/platform-admin/client.ts";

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
  assert.match(source, /Chi phí ước tính và phút live/);
  assert.doesNotMatch(
    source,
    /\bmrr\b[^\n]*\?\?\s*0|\barr\b[^\n]*\?\?\s*0|\brefunds\b[^\n]*\?\?\s*0/,
  );
});

test("customer directory uses approved fields, safe text and independent bounded server search", () => {
  const source = view("UsersView");
  for (const field of [
    "registered_users",
    "new_users",
    "active_users",
    "inactive_users",
    "customers_with_workspace",
  ])
    assert.ok(source.includes(field), `missing aggregate customer field ${field}`);
  assert.match(source, /<DataTable/);
  assert.match(source, /type="search"/);
  assert.doesNotMatch(source, /password|access_token|auth_provider\.id/i);
  const html = renderView("UsersView", {
    state: ready(customerOverview),
    directory: ready({ items: [customer], total: 1, limit: 25, offset: 0 }),
    filters: { search: "", state: "", plan: "" },
    onFiltersChange() {},
    onPageChange() {},
  });
  for (const text of [
    "f***@e***.test",
    "+84***67",
    "Chưa thanh toán",
    "Cờ tài khoản hiện tại",
    "Đăng ký mới theo tuần (giờ Việt Nam)",
    "5/10/2026",
    "Cửa hàng mẫu",
    "Pro",
    "Chủ doanh nghiệp",
  ])
    assert.ok(html.includes(text), `missing ${text}`);
  assert.ok(html.includes("&lt;img"));
  assert.doesNotMatch(html, /<img|1970|fixture-secret|auth-id/);
  assert.match(html, /role="region"[^>]*aria-label=|aria-label="[^"]+"[^>]*role="region"/);
});

test("signup trend distinguishes an empty window from an unavailable read", () => {
  const props = { directory: { kind: "idle" }, filters: {} };
  const empty = renderView("UsersView", {
    ...props,
    state: ready({ ...customerOverview, signup_series: [] }),
  });
  assert.match(empty, /role="status">Chưa có dữ liệu xu hướng đăng ký trong kỳ/);
  const failed = renderView("UsersView", { ...props, state: { kind: "unavailable" } });
  assert.match(failed, /Không tải được số liệu khách hàng và xu hướng đăng ký/);
  assert.doesNotMatch(failed, /Chưa có dữ liệu xu hướng đăng ký trong kỳ/);
});

test("feedback preserves summary trends and renders approved feedback as escaped React text", () => {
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
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  const html = renderView("FeedbackView", {
    summary: ready(feedbackSummary),
    page: ready(feedbackPage),
    filters: {},
    onFiltersChange() {},
    onPageChange() {},
  });
  for (const text of [
    "f***@e***.test",
    "&lt;script&gt;",
    "Nguồn góp ý",
    "Xu hướng góp ý",
    "billing",
    "studio",
    "1 sao",
  ])
    assert.ok(html.includes(text), `missing feedback ${text}`);
  assert.doesNotMatch(html, /<script>|fixture-secret/);
  const unavailable = renderView("FeedbackView", {
    summary: ready({ ...feedbackSummary, availability: "unknown", reason: "summary_missing" }),
    page: ready(feedbackPage),
    filters: {},
    onFiltersChange() {},
    onPageChange() {},
  });
  assert.ok(
    unavailable.includes("f***@e***.test"),
    "summary failure must not hide the independent list",
  );
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(dashboard, /const feedbackPageState = useAdminQuery/);
  assert.match(dashboard, /feedbackListQueryString\(feedbackQuery\)/);
  assert.match(dashboard, /readFeedbackPage\(token, feedbackQuery, signal\)/);
  assert.match(dashboard, /setFeedbackFilters\(filters\);\s*setFeedbackOffset\(0\)/);
});

test("survey candidates show only the chosen channel and paginate evaluated candidates", () => {
  const source = view("SurveyContactsPanel");
  assert.match(source, /survey_email_eligible/);
  assert.match(source, /survey_phone_eligible/);
  for (const channel of ["email", "phone"]) {
    const html = renderView("SurveyContactsPanel", {
      state: ready(customerOverview),
      contacts: ready({
        availability: "available",
        channel,
        cohort: "new_customer",
        items: [
          {
            user_id: "fixture-secret",
            name: "Fixture",
            email_masked: channel === "email" ? "f***@e***.test" : null,
            phone_masked: channel === "phone" ? "+84***67" : null,
            signup_at: "2026-10-01T00:00:00Z",
            consent_updated_at: "2026-10-01T00:00:00Z",
            current_subscriptions: [],
          },
        ],
        limit: 25,
        offset: 25,
        evaluated_candidates: 7,
        has_more_candidates: true,
      }),
      selection: { channel, cohort: "new_customer" },
      onSelectionChange() {},
      onPageChange() {},
    });
    assert.ok(html.includes(channel === "email" ? "f***@e***.test" : "+84***67"));
    assert.ok(!html.includes(channel === "email" ? "+84***67" : "f***@e***.test"));
    assert.ok(html.includes("đã xác minh"));
    assert.doesNotMatch(html, /fixture-secret|download=|>Xuất|>Gửi/);
  }
  assert.match(source, /evaluated_candidates/);
  assert.match(source, /has_more_candidates/);
  assert.match(source, /offset \+ contacts\.data\.limit/);
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(dashboard, /const surveyState = useAdminQuery/);
  assert.match(dashboard, /surveyContactsQueryString\(surveyQuery\)/);
  assert.match(dashboard, /readSurveyContacts\(token, surveyQuery, signal\)/);
  assert.match(dashboard, /setSurveySelection\(selection\);\s*setSurveyOffset\(0\)/);
  assert.match(dashboard, /offset:\s*surveyOffset/);
  assert.doesNotMatch(source, /download=|>\s*Xuất|gửi khảo sát|copy-all|>\s*Gửi\b/i);
});

test("remaining tabular non-PII merchant view provides an accessible caption", () => {
  assert.match(view("MerchantsView"), /<DataTable[\s\S]*caption=/);
});

test("dashboard reaches business views with dedicated restricted customer reader", () => {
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
  for (const reader of ["readAdminOverview", "readAdminMerchants", "readFeedbackSummary"])
    assert.ok(dashboard.includes(reader), `dashboard must load ${reader}`);
  assert.match(dashboard, /readAdminUsers/);
  for (const id of ["overview", "revenue", "users", "merchants", "feedback"])
    assert.match(dashboard, new RegExp(`activeView === ["']${id}["']`));
  assert.match(navigation, /items\s*=\s*adminNavigationItems/);
  assert.match(dashboard, /fullNavigationItems/);
});

test("customer query includes filter/page identity and resets the offset on filters", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(dashboard, /const usersState = useAdminQuery/);
  assert.match(dashboard, /offset:\s*userOffset/);
  assert.match(dashboard, /key:\s*`users\|\$\{v2Key\}\|\$\{businessQueryString\(usersQuery\)\}/);
  assert.match(dashboard, /setUserFilters\(filters\);\s*setUserOffset\(0\)/);
  assert.match(dashboard, /load: \(signal\) => readAdminUsers\(token, usersQuery, signal\)/);
  assert.match(dashboard, /directory=\{usersState\}/);
});

test("business detail pagination does not share merchant offsets", () => {
  const dashboard = readFileSync(
    new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
    "utf8",
  );
  const merchants = view("MerchantsView");
  assert.match(dashboard, /merchantOffset/);
  assert.match(merchants, /onPageChange/);
  assert.match(dashboard, /setMerchantOffset\(0\)/);
  assert.match(dashboard, /offset:\s*merchantOffset/);
  assert.match(dashboard, /offset:\s*feedbackOffset/);
});

// Execute the actual TSX and shared primitives without adding a browser/test framework.
const localRequire = createRequire(import.meta.url);
const { transformSync } = localRequire("rolldown/utils");
const babel = localRequire("@babel/core");
const React = localRequire("react");
const { renderToStaticMarkup } = localRequire("react-dom/server");
const modules = new Map<string, { exports: any }>();
function loadTSX(path: string, overrides: Record<string, any> = {}, cache = modules): any {
  if (cache.has(path)) return cache.get(path)!.exports;
  const module = { exports: {} };
  cache.set(path, module);
  const transformed = transformSync(path, readFileSync(path, "utf8"), {
    jsx: { runtime: "automatic" },
  });
  assert.deepEqual(transformed.errors, []);
  const code = babel.transformSync(transformed.code, {
    configFile: false,
    babelrc: false,
    plugins: [localRequire("@babel/plugin-transform-modules-commonjs")],
  }).code;
  new Function("require", "module", "exports", code)(
    (id: string) => {
      if (id in overrides) return overrides[id];
      if (!id.startsWith(".")) return localRequire(id);
      const base = resolve(dirname(path), id);
      for (const suffix of ["", ".tsx", ".ts"]) {
        try {
          readFileSync(base + suffix);
        } catch {
          continue;
        }
        return loadTSX(base + suffix, overrides, cache);
      }
      throw new Error(`Unresolved test import: ${id}`);
    },
    module,
    module.exports,
  );
  return module.exports;
}
function renderView(name: string, props: any) {
  const component = loadTSX(
    fileURLToPath(new URL(`../src/features/platform-admin/views/${name}.tsx`, import.meta.url)),
  )[name];
  return renderToStaticMarkup(React.createElement(component, props));
}
const ready = (data: any) => ({ key: "fixture", kind: "ready", data });
const customerOverview = {
  bucket: "week",
  time_zone: "Asia/Ho_Chi_Minh",
  window: { from: "2026-10-04T17:00:00Z", to: "2026-10-11T17:00:00Z" },
  observed_at: "2026-10-11T17:00:00Z",
  signup_series: [{ at: "2026-10-04T17:00:00Z", users: 7 }],
  registered_users: 1,
  new_users: 7,
  active_users: 1,
  inactive_users: 0,
  customers_with_workspace: 1,
  customers_with_phone: 1,
  survey_email_eligible: 1,
  survey_phone_eligible: 1,
};
const customer = {
  id: "fixture-secret",
  name: '<img src=x onerror="bad">',
  email_masked: "f***@e***.test",
  phone_masked: "+84***67",
  active: true,
  signup_at: "2026-10-01T00:00:00Z",
  phone_verified_at: "2026-10-01T00:00:00Z",
  email_consent: "opted_in",
  phone_consent: "opted_in",
  workspaces: [
    {
      id: "workspace",
      name: "Cửa hàng mẫu",
      role: "owner",
      subscriptions: [{ plan_name: "Pro", status: "active" }],
    },
  ],
  last_activity: {
    availability: "available",
    value: null,
    reason: "no_product_activity_in_window",
  },
  auth_provider: { availability: "unknown", reason: "auth-id" },
};

function renderAcceptedCustomer(patch: Partial<AdminCustomerV2>) {
  const directory = parseAdminUsers({
    items: [
      {
        ...customer,
        id: "71000000-0000-4000-8000-000000000001",
        workspaces: [],
        consent_updated_at: null,
        last_paid_at: null,
        workspaces_has_more: false,
        subscriptions_has_more: false,
        ...patch,
      },
    ],
    total: 1,
    limit: 25,
    offset: 0,
  });
  return renderView("UsersView", {
    state: ready(customerOverview),
    directory: ready(directory),
    filters: {},
    onFiltersChange() {},
    onPageChange() {},
  });
}

function assertSurveyEligibility(html: string, email: boolean, phone: boolean) {
  const labels = html.match(/<span>Email: ([^<]+)<br\/>Điện thoại: ([^<]+)<\/span>/);
  assert.ok(labels, "directory must render separate email and phone eligibility labels");
  assert.equal(labels[1], email ? "Đủ điều kiện" : "Chưa đủ điều kiện", "email eligibility");
  assert.equal(labels[2], phone ? "Đủ điều kiện" : "Chưa đủ điều kiện", "phone eligibility");
}

const eligibilityCases: {
  name: string;
  patch: Partial<AdminCustomerV2>;
  email: boolean;
  phone: boolean;
}[] = [
  {
    name: "inactive opted-in email is not eligible",
    patch: { active: false, phone_consent: "opted_out" },
    email: false,
    phone: false,
  },
  {
    name: "inactive verified opted-in phone is not eligible",
    patch: { active: false, email_consent: "opted_out" },
    email: false,
    phone: false,
  },
  {
    name: "active opted-in email is eligible",
    patch: { active: true, phone_consent: "opted_out" },
    email: true,
    phone: false,
  },
  {
    name: "active verified opted-in phone is eligible",
    patch: { active: true, email_consent: "opted_out" },
    email: false,
    phone: true,
  },
  {
    name: "active unverified opted-in phone is not eligible",
    patch: { active: true, phone_verified_at: null },
    email: true,
    phone: false,
  },
  {
    name: "absent masked email is not eligible",
    patch: { email_masked: null },
    email: false,
    phone: true,
  },
  {
    name: "absent masked contacts are not eligible despite consent",
    patch: { email_masked: null, phone_masked: null },
    email: false,
    phone: false,
  },
  {
    name: "minimal masks preserve channel presence",
    patch: { email_masked: "***", phone_masked: "***" },
    email: true,
    phone: true,
  },
];
for (const { name, patch, email, phone } of eligibilityCases) {
  test(`customer survey eligibility: ${name}`, () => {
    assertSurveyEligibility(renderAcceptedCustomer(patch), email, phone);
  });
}

test("customer survey eligibility preserves optional contacts and unknown or withdrawn consent", () => {
  const missingContact = renderAcceptedCustomer({
    name: null,
    phone_masked: null,
    phone_verified_at: null,
  });
  assertSurveyEligibility(missingContact, true, false);
  assert.ok(missingContact.includes("Chưa có tên"));
  assert.ok(missingContact.includes("f***@e***.test"));
  assert.ok(!missingContact.includes("+84***67"));
  for (const consent of ["unknown", "opted_out"] as const) {
    assertSurveyEligibility(
      renderAcceptedCustomer({ email_consent: consent, phone_consent: consent }),
      false,
      false,
    );
  }
});

const feedbackSummary = {
  availability: "available",
  submissions: 1,
  unique_customers: 1,
  average_rating: 1,
  follow_up_allowed: 1,
  new_unresolved: 1,
  category_distribution: [{ key: "billing", count: 1 }],
  rating_distribution: [{ rating: 1, count: 1 }],
  source_distribution: [{ key: "studio", count: 1 }],
  trend: [{ at: "2026-10-01T00:00:00Z", count: 1 }],
};
const feedbackPage = {
  availability: "available",
  items: [
    {
      id: "fixture-secret",
      submitted_at: "2026-10-01T00:00:00Z",
      category: "billing",
      rating: 1,
      message: "<script>alert('x')</script>",
      allow_follow_up: true,
      status: "new",
      source: "studio",
      customer_name: "Fixture",
      email_masked: "f***@e***.test",
      phone_masked: null,
      workspace_name: "Cửa hàng mẫu",
      plan_summary: [],
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
};

// Deliberately bypass readers to prove views never fall back to raw contact keys.
const rawContacts = { email: "private@example.test", phone: "+84901234567" };
const maskedContacts = { email_masked: "f***@e***.test", phone_masked: "+84***67" };
for (const name of ["UsersView", "FeedbackView", "SurveyContactsPanel"]) {
  for (const channel of name === "SurveyContactsPanel" ? ["email", "phone"] : ["both"]) {
    test(`masked presentation: ${name} ${channel} renders only masked contact strings`, () => {
      const props =
        name === "UsersView"
          ? {
              state: ready(customerOverview),
              directory: ready({
                items: [{ ...customer, ...rawContacts, ...maskedContacts }],
                total: 1,
                limit: 25,
                offset: 0,
              }),
              filters: {},
              onFiltersChange() {},
              onPageChange() {},
            }
          : name === "FeedbackView"
            ? {
                summary: ready(feedbackSummary),
                page: ready({
                  ...feedbackPage,
                  items: [{ ...feedbackPage.items[0], ...rawContacts, ...maskedContacts }],
                }),
                filters: {},
                onFiltersChange() {},
                onPageChange() {},
              }
            : {
                state: ready(customerOverview),
                contacts: ready({
                  availability: "available",
                  items: [
                    {
                      ...customer,
                      ...rawContacts,
                      ...maskedContacts,
                      user_id: "fixture",
                      current_subscriptions: [],
                      consent_updated_at: null,
                    },
                  ],
                  limit: 25,
                  offset: 0,
                  evaluated_candidates: 1,
                  has_more_candidates: false,
                }),
                selection: { channel, cohort: "new_customer" },
                onSelectionChange() {},
                onPageChange() {},
              };
      const html = renderView(name, props);
      for (const value of Object.values(rawContacts))
        assert.ok(!html.includes(value), `${name} leaked raw ${value}`);
      for (const [key, value] of Object.entries(maskedContacts)) {
        assert.equal(
          html.includes(value),
          channel === "both" || key === `${channel}_masked`,
          `${name} selected channel ${key}`,
        );
      }
      assert.doesNotMatch(html, /mailto:|tel:|reveal/i);
      const nullContactProps = structuredClone({
        ...rawContacts,
        email_masked: null,
        phone_masked: null,
      });
      const nullProps =
        name === "UsersView"
          ? {
              ...props,
              directory: ready({
                items: [{ ...customer, ...nullContactProps }],
                total: 1,
                limit: 25,
                offset: 0,
              }),
            }
          : name === "FeedbackView"
            ? {
                ...props,
                page: ready({
                  ...feedbackPage,
                  items: [{ ...feedbackPage.items[0], ...nullContactProps }],
                }),
              }
            : {
                ...props,
                contacts: ready({
                  availability: "available",
                  items: [
                    {
                      ...customer,
                      ...nullContactProps,
                      user_id: "fixture",
                      current_subscriptions: [],
                      consent_updated_at: null,
                    },
                  ],
                  limit: 25,
                  offset: 0,
                  evaluated_candidates: 1,
                  has_more_candidates: false,
                }),
              };
      const nullHtml = renderView(name, nullProps);
      for (const value of [...Object.values(rawContacts), ...Object.values(maskedContacts)])
        assert.ok(!nullHtml.includes(value), `${name} must not infer a missing contact`);
    });
  }
}

const measured = (value: number) => ({ availability: "available", value, reason: "recorded" });
const absent = { availability: "unknown", value: null, reason: "no_evidence" };
const businessWindow = { from: "2026-10-01T00:00:00Z", to: "2026-10-08T00:00:00Z" };
const businessRevenue = {
  window: businessWindow,
  observed_at: businessWindow.to,
  time_zone: "Asia/Ho_Chi_Minh",
  paid_revenue_vnd: measured(400000),
  paid_count: 8,
  aov_vnd: measured(50000),
  mrr: absent,
  arr: absent,
  refunds: absent,
  transactions: 5,
  pending: 1,
  failed: 1,
  cancelled: 0,
  expired: 0,
  payment_success_rate: { ...measured(60), numerator: 3, denominator: 5 },
  first_time_payers: measured(2),
  previous_period: {
    window: { from: "2026-09-24T00:00:00Z", to: businessWindow.from },
    paid_revenue_vnd: measured(800000),
    delta_vnd: measured(-400000),
    delta_percent: measured(-50),
  },
  series: [{ at: businessWindow.from, revenue_vnd: 400000, paid_count: 8 }],
  by_plan: [{ id: "plan-fixture", label: "pro", revenue_vnd: 400000, paid_count: 8 }],
  by_kind: [
    { id: "plan", label: null, revenue_vnd: 300000, paid_count: 5 },
    { id: "topup", label: null, revenue_vnd: 100000, paid_count: 3 },
  ],
  by_merchant: [{ id: "workspace-fixture", revenue_vnd: 400000, paid_count: 8 }],
  offset: 0,
  limit: 25,
};
const signupFunnel = {
  id: "signup_to_first_paid_30d",
  availability: "available",
  reason: "mature_cohort",
  steps: [
    { id: "signup", count: 4 },
    { id: "first_paid", count: 1 },
  ],
  overall_conversion: measured(25),
  drop_off_count: measured(3),
  drop_off_rate: measured(75),
  maturing_signups: measured(2),
  p50_time_to_convert_seconds: measured(3600),
  series: [],
};
test("revenue presents signed comparisons, created-order status and paid-time groups without conflating clocks", () => {
  const html = renderView("RevenueView", { state: ready(businessRevenue) });
  for (const text of [
    "Đơn đã thanh toán / đơn tạo trong kỳ",
    "Người thanh toán lần đầu",
    "-400.000",
    "-50",
    "pro",
    "Nạp thêm phút",
    "Gói dịch vụ",
    "workspace-fixture",
    "Trạng thái giao dịch",
    "kỳ trước",
    "được tạo trong kỳ",
    "60",
    "Chi phí ước tính và phút live",
  ])
    assert.ok(html.includes(text), `missing revenue ${text}`);
  assert.match(
    html,
    /Đã thanh toán<\/td><td[^>]*>3<\/td>/,
    "status count must use created-order numerator, not paid_count=8",
  );
  assert.match(html, /<details[\s\S]*Asia\/Ho_Chi_Minh/);
  const missing = renderView("RevenueView", {
    state: ready({
      ...businessRevenue,
      payment_success_rate: { ...absent, numerator: 0, denominator: 0 },
      first_time_payers: absent,
      previous_period: {
        ...businessRevenue.previous_period,
        delta_vnd: absent,
        delta_percent: absent,
      },
    }),
  });
  assert.match(missing, /Đơn đã thanh toán \/ đơn tạo trong kỳ[\s\S]*?Chưa có dữ liệu/);
  assert.doesNotMatch(missing, /NaN|Infinity|INVALID_VND/);
});

function overviewProps(funnel = signupFunnel) {
  const unavailable = { key: "fixture", kind: "unavailable" };
  return {
    range: businessWindow,
    clockMs: Date.parse(businessWindow.to),
    sources: {
      revenue: ready(businessRevenue),
      overview: ready({
        ...customerOverview,
        observed_at: businessWindow.to,
        time_zone: "Asia/Ho_Chi_Minh",
        signup_series: [{ at: businessWindow.from, users: 7 }],
        signup_payment_funnel: funnel,
      }),
      web: unavailable,
      studio: unavailable,
      realtime: unavailable,
      feedback: ready(feedbackSummary),
      livestreamNow: absent,
    },
  };
}
test("overview shows accessible revenue/signup trends and separates maturing customers from drop-off", () => {
  const html = renderView("OverviewView", overviewProps());
  for (const text of [
    "Xu hướng doanh thu",
    "Xu hướng đăng ký",
    "Đăng ký đến thanh toán đầu tiên trong 30 ngày",
    "Đang chờ đủ 30 ngày",
    "Chưa thanh toán sau đủ 30 ngày",
    "Cờ tài khoản",
    "7",
    "25",
  ])
    assert.ok(html.includes(text), `missing overview ${text}`);
  assert.ok((html.match(/Xem dữ liệu dạng bảng/g) || []).length >= 2);
  assert.match(html, /<details[\s\S]*Asia\/Ho_Chi_Minh/);
});
test("unavailable signup funnel stays missing and never renders eligible or drop-off counts", () => {
  const html = renderView(
    "OverviewView",
    overviewProps({
      ...signupFunnel,
      availability: "unsupported",
      reason: "funnel_not_measured",
      steps: [],
      overall_conversion: absent,
      drop_off_count: absent,
      drop_off_rate: absent,
      maturing_signups: absent,
      p50_time_to_convert_seconds: absent,
    }),
  );
  assert.ok(html.includes("funnel_not_measured"));
  assert.ok(html.includes("Chưa được đo"));
  assert.doesNotMatch(html, /Chưa thanh toán sau đủ 30 ngày|Đang chờ đủ 30 ngày/);
});

const qualitySurfaceFixture = {
  coverage_scope: "consented_events_only",
  latest_ingested_event_at: { availability: "available", value: "2026-10-08T00:00:00Z" },
  latest_occurred_event_at: { availability: "unknown", value: null, reason: "event_time_missing" },
  source_freshness_seconds: measured(41),
  average_ingestion_lag_seconds: measured(7),
  heartbeat_producer_available: { ...absent, reason: "heartbeat_not_available" },
  region_coverage_percent: measured(80),
  consented_event_coverage: absent,
  duplicate_events: absent,
  rejected_events: absent,
};
const qualityCatalog = foundationMetricIDs.map((id, index) => ({
  id,
  category: "operability",
  unit: "count",
  availability: index % 2 ? "unknown" : "unsupported",
  value: null,
  measurement_kind: "unsupported",
  source: "fixture_source",
  source_route: "/api/v1/platform-admin/data-quality",
  coverage_scope: "fixture_coverage",
  producer_gap: `gap_${id}`,
  blocked_cards: [id],
  reason: `reason_${id}`,
  latest_source_event_at: { availability: "unknown", value: null },
  source_freshness_seconds: absent,
  ...(id === "successful_sessions_count" ? { target: 8, target_operator: "gte" } : {}),
  ...(id === "livestream_concurrency" ? { availability: "partial" } : {}),
  ...(id === "configured_provider_rate_per_minute"
    ? {
        availability: "available",
        value: 0.25,
        measurement_kind: "configured_estimate",
        inputs: [
          {
            provider: "gpu",
            ...measured(0.25),
            unit: "USD/minute",
            provenance: "configured_estimate",
            reason: "operator_configured_estimate_not_observed_spend",
          },
        ],
      }
    : {}),
}));
test("data quality renders all 44 catalog IDs, partial states, target-only thresholds and configured inputs", () => {
  const html = renderView("DataQualityView", {
    state: ready({
      website: qualitySurfaceFixture,
      studio: qualitySurfaceFixture,
      contract_version: "1.0",
      window: businessWindow,
      observed_at: businessWindow.to,
      time_zone: "UTC",
      availability: "partial",
      reason: "catalog_contains_missing_or_partial_producers",
      metric_catalog: qualityCatalog,
    }),
  });
  for (const id of foundationMetricIDs) assert.ok(html.includes(id), `missing catalog ID ${id}`);
  for (const text of [
    "partial",
    "unknown",
    "unsupported",
    "TARGET",
    "Ước tính cấu hình",
    "gpu",
    "0,25",
    "Nguồn",
    "fixture_coverage",
    "heartbeat_not_available",
    "event_time_missing",
    "consented_events_only",
  ])
    assert.ok(html.includes(text), `missing quality ${text}`);
  const successRow = html.split("<tr>").find((row) => row.includes("successful_sessions_count"))!;
  assert.match(successRow, /TARGET/);
  assert.match(successRow, /Chưa được đo/);
  assert.doesNotMatch(successRow, /<td[^>]*>8<\/td>/);
  assert.match(html, /role="region"/);
  assert.ok(html.includes("Thời điểm nhận sự kiện gần nhất"));
  assert.ok(html.includes("Thời điểm xảy ra sự kiện gần nhất"));
  assert.doesNotMatch(html, /<td[^>]*>undefined<\/td>|NaN|Invalid Date/);
});
function acceptedConfiguredRates(rate: number | null) {
  const { fixtureResponse } = localRequire("../tools/fixtures/platform-admin-v2.cjs");
  const data = parseDataQuality(fixtureResponse("/api/v1/platform-admin/data-quality"));
  const configured = data.metric_catalog.find(
    (row) => row.id === "configured_provider_rate_per_minute",
  )!;
  if (rate !== null) {
    Object.assign(configured, {
      availability: "available",
      value: rate * 4,
      producer_gap: "",
      blocked_cards: [],
      reason: "configured_estimate_assumes_all_four_provider_rates_per_minute_not_actual_spend",
      inputs: configured.inputs!.map((input) => ({
        ...input,
        availability: "available",
        value: rate,
        reason: "operator_configured_estimate_not_observed_spend",
      })),
    });
  }
  return parseDataQuality(data);
}

function renderedConfiguredRates(data: AnalyticsDataQualityV2) {
  const html = renderView("DataQualityView", { state: ready(data) });
  const row = html
    .split("<tr>")
    .find((row) => row.includes("configured_provider_rate_per_minute"))!;
  assert.ok(row, "configured rate must appear in the rendered catalog");
  const aggregate = row.match(
    /<td[^>]*><span>Ước tính cấu hình: ([^<]+) USD\/minute<\/span><\/td>/,
  )?.[1];
  const inputs = [
    ...row.matchAll(/<li>([^:]+): ([^<]+) USD\/minute · configured_estimate · ([^<]+)<\/li>/g),
  ];
  assert.equal(inputs.length, 4, "all four configured provider inputs must render with provenance");
  return { html, row, aggregate, inputs };
}

for (const rate of [0.000025, Number.MIN_VALUE]) {
  test(`data quality preserves positive configured aggregate for four ${rate} USD/minute inputs`, () => {
    const { aggregate } = renderedConfiguredRates(acceptedConfiguredRates(rate));
    assert.ok(aggregate, "aggregate must retain the configured-estimate label and USD/minute unit");
    assert.ok(
      Number(aggregate.replace(",", ".")) > 0,
      `positive aggregate rendered as ${aggregate}`,
    );
    if (rate === 0.000025) assert.equal(aggregate, "0,0001");
  });

  test(`data quality preserves each positive configured input of ${rate} USD/minute`, () => {
    const { inputs } = renderedConfiguredRates(acceptedConfiguredRates(rate));
    for (const [, provider, value, reason] of inputs) {
      assert.ok(
        Number(value.replace(",", ".")) > 0,
        `${provider} positive rate rendered as ${value}`,
      );
      if (rate === 0.000025) assert.equal(value, "0,000025", provider);
      assert.equal(reason, "operator_configured_estimate_not_observed_spend", provider);
    }
  });
}

test("data quality retains exact configured zero and explicit estimate provenance", () => {
  const { html, aggregate, inputs } = renderedConfiguredRates(acceptedConfiguredRates(0));
  assert.equal(aggregate, "0");
  for (const [, provider, value, reason] of inputs) {
    assert.equal(value, "0", provider);
    assert.equal(reason, "operator_configured_estimate_not_observed_spend", provider);
  }
  assert.match(html, /Ước tính cấu hình không phải chi phí thực tế hay\s+doanh thu\./);
  assert.match(html, /Ước tính cấu hình \(configured_estimate\)/);
});

test("data quality retains unknown configured rates and unsupported observed vendor cost", () => {
  const { html, row, aggregate, inputs } = renderedConfiguredRates(acceptedConfiguredRates(null));
  assert.equal(aggregate, undefined);
  assert.match(row, /<td[^>]*><span>Chưa có dữ liệu \(unknown\)<\/span><\/td>/);
  assert.match(row, /Ước tính cấu hình \(configured_estimate\)/);
  for (const [, provider, value, reason] of inputs) {
    assert.equal(value, "Chưa có dữ liệu", provider);
    assert.equal(reason, "cost_input_not_configured", provider);
  }
  const observed = html.split("<tr>").find((row) => row.includes("provider_cost_per_live_minute"))!;
  assert.match(observed, /<td[^>]*><span>Chưa được đo \(unsupported\)<\/span><\/td>/);
  assert.doesNotMatch(observed, /Ước tính cấu hình:|<span>0 USD\/minute/);
  assert.match(html, /Ước tính cấu hình không phải chi phí thực tế hay\s+doanh thu\./);
});

test("data quality keeps missing provider input unknown alongside configured zero and positive inputs", () => {
  const data = acceptedConfiguredRates(null);
  const configured = data.metric_catalog.find(
    (row) => row.id === "configured_provider_rate_per_minute",
  )!;
  for (const [index, rate] of [0, 0.000025].entries()) {
    Object.assign(configured.inputs![index], {
      availability: "available",
      value: rate,
      reason: "operator_configured_estimate_not_observed_spend",
    });
  }
  const { row, aggregate, inputs } = renderedConfiguredRates(parseDataQuality(data));
  assert.equal(aggregate, undefined, "incomplete configuration must not invent an aggregate");
  assert.match(row, /<td[^>]*><span>Chưa có dữ liệu \(unknown\)<\/span><\/td>/);
  assert.deepEqual(
    inputs.map(([, , value]) => value),
    ["0", "0,000025", "Chưa có dữ liệu", "Chưa có dữ liệu"],
  );
});

test("realtime displays response now and elapsed freshness without inventing an SLO", () => {
  const html = renderView("RealtimeView", {
    state: ready({
      now: businessWindow.to,
      website_active_5m: measured(0),
      website_active_30m: absent,
      studio_online_2m: { ...absent, reason: "heartbeat_missing" },
    }),
    livestreamNow: absent,
    clockMs: Date.parse(businessWindow.to) + 95000,
  });
  for (const text of ["95", "giây", "heartbeat_missing", "giờ Việt Nam", "Thời điểm báo cáo"])
    assert.ok(html.includes(text), `missing realtime ${text}`);
  assert.doesNotMatch(html, /SLO|99\.9|Mới cập nhật/);
});
test("Website and Studio distinguish report assembly time from source freshness and preserve missing explanations", () => {
  const summary = {
    now: businessWindow.to,
    users: absent,
    sessions: absent,
    sessions_per_user: absent,
    average_engaged_seconds: absent,
    active_30m: absent,
    dau: absent,
    wau: absent,
    mau: absent,
    top_routes: { availability: "unknown", items: [] },
    top_features: { availability: "unknown", items: [] },
    retention_d7: { availability: "unknown", rate: null },
  };
  for (const name of ["WebAnalyticsView", "ProductUsageView"]) {
    const html = renderView(name, {
      state: ready({
        summary,
        series: { availability: "unknown", points: [], reason: "series_missing" },
      }),
    });
    for (const text of [
      "Thời điểm tổng hợp",
      "Chất lượng dữ liệu",
      "no_evidence",
      "series_missing",
    ])
      assert.ok(html.includes(text), `${name}: missing ${text}`);
    assert.ok(
      html.includes(
        name === "WebAnalyticsView" ? "Khách truy cập: unknown" : "Người dùng: unknown",
      ),
    );
    assert.ok(html.includes("Nguồn không cung cấp lý do bổ sung."));
  }
});
const restrictedWindow = { from: "2026-10-01T00:00:00.000Z", to: "2026-10-08T00:00:00.000Z" };
function restrictedToken(patch: Record<string, unknown> = {}) {
  return `h.${Buffer.from(
    JSON.stringify({
      role: "platform_admin",
      token_type: "platform_admin",
      iss: "livento-platform-admin",
      aud: "livento-platform-admin-api",
      sub: "fixture-operator",
      exp: Math.floor(Date.now() / 1000) + 600,
      ...patch,
    }),
  ).toString("base64url")}.s`;
}
const restrictedReaders = [
  {
    read: readAdminUsers,
    route: "users",
    query: {
      ...restrictedWindow,
      bucket: "day",
      limit: 25,
      offset: 0,
      search: "fixture +",
      state: "active",
      plan: "pro",
    },
    response: { items: [], total: 0, limit: 25, offset: 0 },
    keys: ["from", "to", "bucket", "limit", "offset", "search", "state", "plan"],
  },
  {
    read: readFeedbackPage,
    route: "feedback",
    query: {
      ...restrictedWindow,
      limit: 25,
      offset: 0,
      category: "billing",
      rating: 1,
      follow_up: true,
    },
    response: {
      availability: "available",
      items: [],
      total: 0,
      limit: 25,
      offset: 0,
      has_more: false,
    },
    keys: ["from", "to", "limit", "offset", "category", "rating", "follow_up"],
  },
  {
    read: readSurveyContacts,
    route: "survey-contacts",
    query: { ...restrictedWindow, limit: 25, offset: 0, channel: "email", cohort: "new_customer" },
    response: {
      availability: "available",
      window: restrictedWindow,
      channel: "email",
      cohort: "new_customer",
      items: [],
      limit: 25,
      offset: 0,
      evaluated_candidates: 0,
      has_more_candidates: false,
    },
    keys: ["from", "to", "limit", "offset", "channel", "cohort"],
  },
];
async function isolatedFetch(run: () => Promise<void>) {
  const original = globalThis.fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

test("restricted readers use only dedicated admin routes and Bearer transport with abort, omit and no-store", async () =>
  isolatedFetch(async () => {
    const token = restrictedToken();
    const signal = new AbortController().signal;
    for (const reader of restrictedReaders) {
      assert.equal(typeof reader.read, "function");
      let requests = 0;
      globalThis.fetch = async (url, init) => {
        requests++;
        const target = new URL(String(url), "https://fixture.invalid");
        assert.equal(target.pathname, `/api/v1/platform-admin/${reader.route}`);
        assert.equal(init?.method, "GET");
        assert.equal(init?.credentials, "omit");
        assert.equal(init?.cache, "no-store");
        assert.equal(init?.signal, signal);
        assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${token}`);
        assert.equal(new Headers(init?.headers).get("Cookie"), null);
        assert.equal(init?.body, undefined);
        return Response.json(reader.response);
      };
      await reader.read(token, reader.query as never, signal);
      assert.equal(requests, 1, "no merchant transport or refresh request");
    }
    const source = readFileSync(
      new URL("../src/features/platform-admin/client.ts", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(
      source,
      /apiRequest|ensureSession|merchantSession|from ["'][^"']*(?:lib\/api|merchant)[^"']*["']/,
    );
  }));

test("restricted readers reject merchant, expired and mismatched admin claims before transport", async () =>
  isolatedFetch(async () => {
    globalThis.fetch = async () => {
      assert.fail("unauthorized identity must not reach transport");
    };
    for (const reader of restrictedReaders) {
      for (const patch of [
        { role: "merchant", token_type: "merchant" },
        { exp: 0 },
        { iss: "merchant" },
        { aud: "merchant-api" },
      ]) {
        await assert.rejects(
          () =>
            reader.read(
              restrictedToken(patch),
              reader.query as never,
              new AbortController().signal,
            ),
          (error: Error) =>
            error instanceof PlatformReadError &&
            error.status === 403 &&
            error.message === "PLATFORM_READ_FAILED",
        );
      }
    }
  }));

test("restricted readers serialize bounded allowlisted queries and reject unsafe filters before transport", async () =>
  isolatedFetch(async () => {
    for (const reader of restrictedReaders) {
      globalThis.fetch = async (url) => {
        const params = new URL(String(url), "https://fixture.invalid").searchParams;
        assert.deepEqual([...params.keys()], reader.keys);
        for (const key of reader.keys)
          assert.equal(params.get(key), String((reader.query as Record<string, unknown>)[key]));
        return Response.json(reader.response);
      };
      await reader.read(
        restrictedToken(),
        {
          ...reader.query,
          token: "excluded",
          email: "excluded",
          phone: "excluded",
          tenant_id: "excluded",
        } as never,
        new AbortController().signal,
      );
      globalThis.fetch = async () => {
        assert.fail("invalid query must not reach transport");
      };
      const filters =
        reader.route === "users"
          ? [
              { search: "x".repeat(121) },
              { plan: "x".repeat(121) },
              { state: "all" },
              { bucket: "hour" },
            ]
          : reader.route === "feedback"
            ? [{ category: "raw_comments" }, { rating: 6 }, { follow_up: "true" }]
            : [{ channel: "both" }, { cohort: "all" }];
      for (const patch of [
        { limit: 0 },
        { limit: 101 },
        { offset: -1 },
        { offset: 10001 },
        { from: "2025-10-06T00:00:00Z" },
        { from: reader.query.to },
        ...filters,
      ]) {
        await assert.rejects(
          () =>
            reader.read(
              restrictedToken(),
              { ...reader.query, ...patch } as never,
              new AbortController().signal,
            ),
          /INVALID_QUERY/,
        );
      }
    }
  }));

test("restricted readers reject mismatched returned page and survey window/channel/cohort scopes", async () =>
  isolatedFetch(async () => {
    for (const reader of restrictedReaders) {
      const scopes =
        reader.route === "survey-contacts"
          ? [
              { window: { ...restrictedWindow, from: "2026-09-30T00:00:00Z" } },
              { window: { ...restrictedWindow, to: "2026-10-07T00:00:00Z" } },
              { channel: "phone" },
              { cohort: "paying_customer" },
            ]
          : [];
      for (const patch of [{ limit: 100 }, { offset: 25 }, ...scopes]) {
        globalThis.fetch = async () => Response.json({ ...reader.response, ...patch });
        await assert.rejects(
          () => reader.read(restrictedToken(), reader.query as never, new AbortController().signal),
          /MISMATCHED_RESPONSE_SCOPE/,
        );
      }
    }
  }));

test("restricted readers keep backend errors generic and propagate transport abort", async () =>
  isolatedFetch(async () => {
    for (const reader of restrictedReaders) {
      for (const status of [401, 403, 503]) {
        globalThis.fetch = async () =>
          new Response("private backend detail must not escape", { status });
        await assert.rejects(
          () => reader.read(restrictedToken(), reader.query as never, new AbortController().signal),
          (error: Error) =>
            error instanceof PlatformReadError &&
            error.status === status &&
            error.message === "PLATFORM_READ_FAILED",
        );
      }
      const controller = new AbortController();
      controller.abort();
      globalThis.fetch = async (_url, init) => {
        assert.equal(init?.signal, controller.signal);
        init!.signal!.throwIfAborted();
        assert.fail("expected abort");
      };
      await assert.rejects(
        () => reader.read(restrictedToken(), reader.query as never, controller.signal),
        { name: "AbortError" },
      );
    }
  }));

test("restricted survey reader accepts only the requested contact channel and rejects opposite-channel PII", async () =>
  isolatedFetch(async () => {
    const reader = restrictedReaders[2];
    for (const channel of ["email", "phone"] as const) {
      const contact = {
        user_id: "71000000-0000-4000-8000-000000000001",
        name: "Fixture",
        email_masked: channel === "email" ? "f***@e***.test" : null,
        phone_masked: channel === "phone" ? "+84***67" : null,
        signup_at: restrictedWindow.from,
        consent_updated_at: restrictedWindow.from,
        current_subscriptions: [],
        last_paid_at: null,
      };
      const response = { ...reader.response, channel, items: [contact], evaluated_candidates: 1 };
      const query = { ...reader.query, channel };
      globalThis.fetch = async () => Response.json(response);
      const parsed = await readSurveyContacts(
        restrictedToken(),
        query as never,
        new AbortController().signal,
      );
      assert.equal(parsed.items[0][`${channel}_masked`], contact[`${channel}_masked`]);
      assert.equal(parsed.items[0][channel === "email" ? "phone_masked" : "email_masked"], null);
      globalThis.fetch = async () =>
        Response.json({
          ...response,
          items: [
            {
              ...contact,
              ...(channel === "email"
                ? { phone_masked: "+84***67" }
                : { email_masked: "l***@e***.test" }),
            },
          ],
        });
      await assert.rejects(
        () => readSurveyContacts(restrictedToken(), query as never, new AbortController().signal),
        /INVALID_RESPONSE/,
      );
    }
  }));

// Run the real query hook with a small deterministic React hook host. The dashboard
// query blocks and change handlers are executed verbatim, rather than reimplemented.
function queryHookHost() {
  const cells: any[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  const hooks = {
    useState(initial: any) {
      const slot = cursor++;
      cells[slot] ??= { value: initial };
      return [
        cells[slot].value,
        (value: any) => {
          cells[slot].value = value;
        },
      ];
    },
    useRef(initial: any) {
      const slot = cursor++;
      return (cells[slot] ??= { current: initial });
    },
    useEffect(effect: () => (() => void) | undefined, deps: any[]) {
      const slot = cursor++;
      const previous = cells[slot];
      if (previous && deps.every((value, index) => value === previous.deps[index])) return;
      effects.push(() => {
        previous?.cleanup?.();
        cells[slot] = { deps, cleanup: effect() };
      });
    },
  };
  const path = fileURLToPath(
    new URL("../src/features/platform-admin/useAdminQuery.ts", import.meta.url),
  );
  const hook = loadTSX(path, { react: hooks }, new Map()).useAdminQuery;
  return {
    render(run: (hook: any) => any) {
      cursor = 0;
      effects = [];
      const result = run(hook);
      effects.forEach((effect) => effect());
      return result;
    },
    unmount() {
      cells.forEach((cell) => cell?.cleanup?.());
    },
  };
}
const dashboardSource = readFileSync(
  new URL("../src/features/platform-admin/PlatformAdminDashboard.tsx", import.meta.url),
  "utf8",
);
for (const config of [
  {
    name: "users",
    start: "const usersQuery",
    end: "const overviewState",
    state: "usersState",
    reader: "readAdminUsers",
    change: "changeUserFilters",
    setter: "setUserFilters",
    offsetSetter: "setUserOffset",
    filters: "userFilters",
    offset: "userOffset",
    view: "users",
    initial: { search: "", state: "", plan: "" },
    next: { search: "long fixture", state: "inactive", plan: "pro" },
  },
  {
    name: "feedback",
    start: "const feedbackQuery",
    end: "const surveyQuery",
    state: "feedbackPageState",
    reader: "readFeedbackPage",
    change: "changeFeedbackFilters",
    setter: "setFeedbackFilters",
    offsetSetter: "setFeedbackOffset",
    filters: "feedbackFilters",
    offset: "feedbackOffset",
    view: "feedback",
    initial: {},
    next: { category: "billing", rating: 1, follow_up: true },
  },
  {
    name: "survey",
    start: "const surveyQuery",
    end: "const merchantsQuery",
    state: "surveyState",
    reader: "readSurveyContacts",
    change: "changeSurveySelection",
    setter: "setSurveySelection",
    offsetSetter: "setSurveyOffset",
    filters: "surveySelection",
    offset: "surveyOffset",
    view: "survey",
    initial: { channel: "email", cohort: "feedback_followup" },
    next: { channel: "phone", cohort: "new_customer" },
  },
]) {
  test(`${config.name} actual query cancels and masks old page/filter/channel/identity responses`, async () => {
    const host = queryHookHost();
    const requests: any[] = [];
    const context: any = {
      token: "admin-A",
      authorized: true,
      activeView: config.view,
      v2Range: { ...businessWindow, bucket: "day" },
      v2Key: "range|day|revision-0",
      userFilters: {},
      userOffset: 999,
      feedbackFilters: {},
      feedbackOffset: 999,
      surveySelection: {},
      surveyOffset: 999,
      businessQueryString,
      feedbackListQueryString,
      surveyContactsQueryString,
      [config.filters]: config.initial,
      [config.offset]: 50,
      [config.reader]: (token: string, query: any, signal: AbortSignal) =>
        new Promise((resolve) => requests.push({ token, query, signal, resolve })),
    };
    const start = dashboardSource.indexOf(config.start);
    const end = dashboardSource.indexOf(config.end, start);
    assert.ok(start > 0 && end > start);
    const queryBlock = dashboardSource.slice(start, end);
    const run = () =>
      host.render((useAdminQuery) => {
        const args = { ...context, useAdminQuery };
        return new Function(...Object.keys(args), queryBlock + `;return ${config.state};`)(
          ...Object.values(args),
        );
      });
    assert.equal(run().kind, "loading");
    assert.equal(requests[0].query.offset, 50);
    assert.equal(requests[0].query.limit, 25);
    const handler = dashboardSource
      .slice(dashboardSource.indexOf(`function ${config.change}`))
      .match(/^function [\s\S]*?\n  }/)![0];
    const changed: any = {};
    const executable = handler.replace(/\((filters|selection): typeof \w+\)/, "($1)");
    new Function(
      config.setter,
      config.offsetSetter,
      executable + `;${config.change}(arguments[2]);`,
    )(
      (value: any) => {
        changed.filters = value;
      },
      (value: number) => {
        changed.offset = value;
      },
      config.next,
    );
    assert.deepEqual(changed, { filters: config.next, offset: 0 });
    context[config.filters] = changed.filters;
    context[config.offset] = changed.offset;
    const changedState = run();
    assert.equal(changedState.kind, "loading");
    assert.equal(requests[0].signal.aborted, true);
    assert.equal(requests[1].query.offset, 0);
    assert.deepEqual(
      Object.fromEntries(Object.keys(config.next).map((key) => [key, requests[1].query[key]])),
      config.next,
    );
    requests[1].resolve({ marker: "current" });
    await Promise.resolve();
    assert.equal(run().data.marker, "current");
    requests[0].resolve({ marker: "old private data" });
    await Promise.resolve();
    assert.equal(run().data.marker, "current");
    context.token = "admin-B";
    assert.equal(
      run().kind,
      "loading",
      "identity replacement hides old contact data synchronously",
    );
    assert.equal(requests[1].signal.aborted, true);
    context.v2Key = "range|day|revision-1";
    assert.equal(run().kind, "loading");
    assert.equal(requests[2].signal.aborted, true);
    context.v2Range = { ...context.v2Range, from: "2026-09-30T00:00:00Z" };
    context.v2Key = "new-range|day|revision-1";
    run();
    assert.equal(requests[3].signal.aborted, true);
    context.activeView = "realtime";
    assert.equal(run().kind, "idle");
    assert.equal(requests.at(-1).signal.aborted, true);
    host.unmount();
  });
}
