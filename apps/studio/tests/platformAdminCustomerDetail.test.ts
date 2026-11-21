import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as client from "../src/features/platform-admin/client.ts";
import {
  parseAdminCustomerDetail,
  parseContactRevealInput,
  parseContactRevealResult,
} from "../src/features/platform-admin/contracts.ts";

const file = (path: string) => new URL(`../${path}`, import.meta.url);
const src = (path: string) => readFileSync(file(`src/features/platform-admin/${path}`), "utf8");
const customerId = "71000000-0000-4000-8000-000000000010";
const tenantId = "71000000-0000-4000-8000-000000000001";
const at = "2026-10-01T00:00:00Z";
const detail = () => ({
  customer: {
    id: customerId,
    name: "<b>Khách</b>",
    email_masked: "k***@e***.invalid",
    active: true,
    signup_at: at,
    phone_masked: "+84***34",
    phone_verified_at: null,
    email_consent: "opted_in",
    phone_consent: "unknown",
    consent_updated_at: null,
    last_paid_at: at,
    workspaces: [
      {
        id: tenantId,
        name: "Cửa hàng A",
        role: "owner",
        joined_at: at,
        subscriptions: [
          {
            tenant_id: tenantId,
            plan_id: customerId,
            plan_code: "pro",
            plan_name: "Pro",
            status: "active",
            current_period_start: at,
            current_period_end: null,
          },
        ],
      },
    ],
    workspaces_has_more: false,
    subscriptions_has_more: false,
    last_activity: {
      availability: "unknown",
      value: null,
      reason: "verified_product_activity_unavailable",
    },
    auth_provider: { availability: "unknown", reason: "unavailable" },
  },
  population: "registered_person",
  account_state_updated_at: at,
  payments: {
    availability: "available",
    population: "paying_account_livento_orders_lifetime",
    transactions: 3,
    paid_orders: 2,
    paid_revenue_vnd: { availability: "available", reason: "recorded_source_value", value: 998000 },
  },
  livestreams: [
    { tenant_id: tenantId, availability: "available", started_sessions: 4, last_started_at: at },
  ],
  usage: {
    availability: "unknown",
    reason: "verified_product_activity_unavailable",
    active_in_window: null,
    window: { from: at, to: "2026-10-02T00:00:00Z" },
  },
  support: {
    availability: "available",
    inquiries: 1,
    conversations: 2,
    feedback: 3,
    cases: { availability: "unknown", reason: "support_case_workflow_not_available" },
  },
});
const token = () =>
  `h.${Buffer.from(JSON.stringify({ role: "platform_admin", token_type: "platform_admin", iss: "livento-platform-admin", aud: "livento-platform-admin-api", sub: tenantId, exp: Date.now() / 1000 + 600 })).toString("base64url")}.s`;

test("customer detail parser accepts the API shape and rejects malformed data", () => {
  assert.equal(parseAdminCustomerDetail(detail()).payments.paid_orders, 2);
  const bad: ((d: any) => void)[] = [
    (d) => (d.customer.id = "not-a-uuid"),
    (d) => (d.payments.paid_orders = 9),
    (d) => (d.payments.paid_revenue_vnd = { availability: "available", reason: "x", value: -1 }),
    (d) => (d.livestreams[0].tenant_id = "x"),
    (d) => (d.usage.window = { from: at }),
    (d) => (d.support.feedback = -1),
    (d) => delete d.support,
    (d) => (d.account_state_updated_at = "yesterday"),
    // a readable contact in a "masked" field is refused before it can be displayed
    (d) => (d.customer.email_masked = "alice@example.com"),
    (d) => (d.customer.phone_masked = "0901234567"),
    (d) => (d.customer.phone_masked = "+84901234567"),
  ];
  for (const mutate of bad) {
    const value = detail();
    mutate(value);
    assert.throws(() => parseAdminCustomerDetail(value), /INVALID_RESPONSE/);
  }
  assert.throws(() => parseAdminCustomerDetail(null));
  // The API's own masking forms are accepted, and unknown customer fields are dropped.
  for (const [email, phone] of [
    ["a***@e***.test", "+84***67"],
    ["***@***.test", "***"],
    ["***", null],
  ]) {
    const value: any = detail();
    value.customer.email_masked = email;
    value.customer.phone_masked = phone;
    value.customer.unexpected_secret = "leak";
    const parsed: any = parseAdminCustomerDetail(value);
    assert.equal(parsed.customer.email_masked, email);
    assert.equal("unexpected_secret" in parsed.customer, false);
  }
});

test("reveal input is closed over field, purpose and uuid case id", () => {
  assert.deepEqual(parseContactRevealInput({ field: "email", purpose: "billing_support" }), {
    field: "email",
    purpose: "billing_support",
  });
  for (const value of [
    { field: "address", purpose: "compliance" },
    { field: "email", purpose: "" },
    { field: "email", purpose: "curiosity" },
    { field: "phone", purpose: "compliance", case_id: "a@b.c" },
    { field: "phone", purpose: "compliance", extra: 1 },
  ])
    assert.throws(() => parseContactRevealInput(value), /INVALID_REVEAL_REQUEST/);
  const ok = {
    disclosure_id: tenantId,
    customer_id: customerId,
    field: "email",
    value: "a@example.invalid",
    disclosed_at: at,
  };
  assert.equal(parseContactRevealResult(ok).value, "a@example.invalid");
  assert.throws(() => parseContactRevealResult({ ...ok, value: "" }));
  assert.throws(() => parseContactRevealResult({ ...ok, field: "name" }));
});

test("client reads customer detail on the allowlisted route and reveals with the exact body", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init: any }[] = [];
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push({ url, init });
    const body = String(url).endsWith("/contacts/reveal")
      ? {
          disclosure_id: tenantId,
          customer_id: customerId,
          field: JSON.parse(init.body).field,
          value: "a@example.invalid",
          disclosed_at: at,
        }
      : detail();
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  try {
    const signal = new AbortController().signal;
    const read = await client.readAdminCustomerDetail(token(), customerId, signal);
    assert.equal(read.customer.id, customerId);
    assert.match(calls[0].url, new RegExp(`/platform-admin/customers/${customerId}$`));
    assert.equal(calls[0].init.method, "GET");
    const revealed = await client.revealCustomerContact(
      token(),
      customerId,
      { field: "email", purpose: "customer_support" },
      signal,
    );
    assert.equal(revealed.value, "a@example.invalid");
    assert.match(calls[1].url, new RegExp(`/customers/${customerId}/contacts/reveal$`));
    assert.equal(calls[1].init.method, "POST");
    assert.deepEqual(JSON.parse(calls[1].init.body), {
      field: "email",
      purpose: "customer_support",
    });
    assert.equal(calls[1].init.credentials, "omit");
    const before = calls.length;
    for (const input of [
      { field: "name", purpose: "customer_support" },
      { field: "email", purpose: "" },
      { field: "email", purpose: "customer_support", case_id: "nope" },
    ])
      await assert.rejects(client.revealCustomerContact(token(), customerId, input as any, signal));
    await assert.rejects(
      client.revealCustomerContact(
        token(),
        "../x",
        { field: "email", purpose: "compliance" },
        signal,
      ),
    );
    await assert.rejects(client.readAdminCustomerDetail(token(), "../x", signal));
    assert.equal(calls.length, before, "invalid input must not reach the network");
    globalThis.fetch = (async () => new Response("secret server text", { status: 403 })) as any;
    await assert.rejects(
      client.revealCustomerContact(
        token(),
        customerId,
        { field: "phone", purpose: "compliance" },
        signal,
      ),
      (error: any) => error.status === 403 && !/secret/.test(error.message),
    );
  } finally {
    globalThis.fetch = original;
  }
});

function loadPanel() {
  const require = createRequire(import.meta.url);
  const { transformSync } = require("rolldown/utils");
  const babel = require("@babel/core");
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const cache = new Map<string, any>();
  function load(path: string): any {
    if (cache.has(path)) return cache.get(path).exports;
    const module = { exports: {} };
    cache.set(path, module);
    const transformed = transformSync(path, readFileSync(path, "utf8"), {
      jsx: { runtime: "automatic" },
    });
    assert.deepEqual(transformed.errors, []);
    const code = babel.transformSync(transformed.code, {
      configFile: false,
      babelrc: false,
      plugins: [require("@babel/plugin-transform-modules-commonjs")],
    }).code;
    new Function("require", "module", "exports", code)(
      (name: string) => {
        if (name === "../client") return client;
        if (!name.startsWith(".")) return require(name);
        const base = resolve(dirname(path), name);
        for (const ext of ["", ".tsx", ".ts"]) if (existsSync(base + ext)) return load(base + ext);
        throw Error("UNRESOLVED_TEST_IMPORT");
      },
      module,
      module.exports,
    );
    return module.exports;
  }
  return {
    p: load(fileURLToPath(file("src/features/platform-admin/views/CustomerDetailPanel.tsx"))),
    React,
    renderToStaticMarkup,
  };
}

const side = (unit: string, balance: number) => ({
  unit,
  balance,
  nearest_expires_at: null,
  lots_truncated: false,
  lots: [],
});
const wallets = {
  tenant_id: tenantId,
  observed_at: "2026-11-09T00:00:00Z",
  minutes: side("ms", 90 * 60000),
  photo_units: side("units", 12),
  video_units: side("units", 0),
};

test("panel renders every section as inert text and never a raw contact before reveal", () => {
  const { p, React, renderToStaticMarkup } = loadPanel();
  const data = parseAdminCustomerDetail(detail());
  const html = renderToStaticMarkup(
    React.createElement(p.CustomerDetailBody, {
      data,
      credits: { [tenantId]: { kind: "ready", data: wallets } },
      reveal() {
        assert.fail("rendering must not reveal");
      },
      onOpenCredit() {},
    }),
  );
  for (const text of [
    "Thông tin khách hàng",
    "Thanh toán",
    "Cửa hàng, gói và ví",
    "Hoạt động sử dụng",
    "Hỗ trợ và phản hồi",
    "998.000",
    "90 phút live",
    "12 lượt ảnh",
    "4 lượt bắt đầu",
    "Sao chép mã không gian làm việc",
    "Cấp ví cho không gian làm việc này",
    "ghi nhật ký kiểm toán",
    "k***@e***.invalid",
  ])
    assert.ok(html.includes(text), text);
  assert.ok(!html.includes("<b>Khách"), "untrusted names are escaped");
  assert.ok(html.includes("&lt;b&gt;Khách"));
  assert.match(html, /<option value="" selected="">Chọn mục đích<\/option>/);
  assert.equal((html.match(/<button[^>]*disabled=""[^>]*>Xem /g) ?? []).length, 2);
  assert.ok(!/@example\.invalid/.test(html.replace("k***@e***.invalid", "")));
});

test("panel source keeps revealed values local, cleared and accessible", () => {
  const panel = src("views/CustomerDetailPanel.tsx");
  assert.match(panel, /aria-labelledby="customer-detail-title"/);
  assert.match(panel, /title\.current\?\.focus\(\)/);
  assert.match(panel, /event\.key === "Escape"/);
  assert.match(panel, />\s*Đóng\s*</);
  assert.match(panel, /aria-live="polite"/);
  assert.match(panel, /role="alert"/);
  assert.match(panel, /Bạn chưa có quyền xem liên hệ\./);
  // Cleared on unmount/customer change, aborts in-flight reveal, kept in no storage or log.
  assert.match(panel, /controller\.current\?\.abort\(\);\s*setValue\(""\)/);
  assert.match(panel, /\[customerId\]/);
  assert.doesNotMatch(
    panel,
    /localStorage|sessionStorage|console\.|history\.|location\.|dangerouslySetInnerHTML/,
  );
  // Only the reveal control ever reads the value; the dashboard receives no revealed value.
  const dashboard = src("PlatformAdminDashboard.tsx");
  assert.match(dashboard, /key=\{`\$\{token\}\|\$\{selectedCustomer\}`\}/);
  assert.doesNotMatch(dashboard, /\.value\b.*reveal|reveal.*\.value\b/);
  assert.match(
    src("views/UsersView.tsx"),
    /onClick=\{\(event\) => onSelectCustomer\(row\.id, event\.currentTarget\)\}/,
  );
  // Closing returns keyboard focus to the customer button that opened the panel.
  assert.match(dashboard, /customerOpener\.current/);
  assert.match(dashboard, /opener\?\.isConnected\) opener\.focus\(\)/);
  assert.match(src("client.ts"), /customers\\\/\[0-9a-f\]\{8\}/);
});
