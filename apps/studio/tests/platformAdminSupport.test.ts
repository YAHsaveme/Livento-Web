import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import * as client from "../src/features/platform-admin/client.ts";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

// Locates the start of the Customer Care view's returned <section>, tolerating formatter layout
// (e.g. `return (` with the section and its className on separate lines).
const careSectionReturn =
  /\n {2}return \(?\s*<section\s+className="platform-admin__business-data platform-admin__care"/;
function careSectionReturnAt(source: string, from = 0) {
  const match = careSectionReturn.exec(source.slice(from));
  return match ? from + match.index : -1;
}

const id = "71000000-0000-4000-8000-000000000001";
const other = "71000000-0000-4000-8000-000000000002";
const at = "2026-10-01T20:30:00Z";
const item = {
  id,
  requester_id: other,
  tenant_id: null,
  category: "support",
  status: "new",
  priority: "normal",
  assignee: null,
  version: 1,
  created_at: at,
  updated_at: at,
  resolved_at: null,
};
const page = { availability: "available", items: [item], limit: 25, offset: 0 };
const detail = {
  id,
  requester_id: other,
  category: "support",
  status: "new",
  priority: "normal",
  title: "Hỗ trợ thử nghiệm",
  summary: "Thông tin đã che",
  internal_context: "",
  version: 1,
  created_at: at,
  updated_at: at,
  resolved_at: null,
  resolution_code: "",
  resolution_summary: "",
};
const event = {
  case_id: id,
  version: 1,
  kind: "create",
  operator_subject: other,
  status: "new",
  priority: "normal",
  resolution_code: "",
  created_at: at,
};
const summary = {
  availability: "available",
  total: 1,
  new: 1,
  open: 0,
  pending: 0,
  resolved: 0,
  closed: 0,
};
const result = { id, version: 2, status: "open", updated_at: at };
const command = {
  action: "status",
  purpose: "support_request",
  expected_version: 1,
  status: "open",
};
const file = (path: string) => new URL(`../${path}`, import.meta.url);
async function contracts(): Promise<any> {
  assert.ok(
    existsSync(file("src/features/platform-admin/supportContracts.ts")),
    "support contract must be implemented",
  );
  return import(file("src/features/platform-admin/supportContracts.ts").href);
}
async function queries(): Promise<any> {
  assert.ok(
    existsSync(file("src/features/platform-admin/supportQuery.ts")),
    "support queries must be implemented",
  );
  return import(file("src/features/platform-admin/supportQuery.ts").href);
}
const jwt = () =>
  `h.${Buffer.from(JSON.stringify({ role: "platform_admin", token_type: "platform_admin", iss: "livento-platform-admin", aud: "livento-platform-admin-api", sub: other, exp: Math.floor(Date.now() / 1000) + 600 })).toString("base64url")}.s`;

test("support parsers accept only bounded schema-approved metadata", async () => {
  const c = await contracts();
  for (const [name, value] of [
    ["QueueItem", item],
    ["Page", page],
    ["Summary", summary],
    ["Case", detail],
    ["Event", event],
    ["History", { ...page, items: [event] }],
    ["Command", command],
    ["CommandResult", result],
  ] as const) {
    assert.deepEqual(c[`parseSupport${name}`](value), value);
    assert.throws(
      () => c[`parseSupport${name}`]({ ...value, raw_messages: [] }),
      /INVALID_SUPPORT/,
    );
  }
  for (const patch of [
    { status: "deleted" },
    { priority: "critical" },
    { category: "email" },
    { id: "bad" },
    { id: "00000000-0000-0000-0000-000000000000" },
    { version: 0 },
    { version: 1.2 },
    { version: Number.MAX_SAFE_INTEGER + 1 },
    { created_at: "2026-02-30T00:00:00Z" },
    { updated_at: "tomorrow" },
    { assignee: "" },
    { resolved_at: "bad" },
  ])
    assert.throws(() => c.parseSupportQueueItem({ ...item, ...patch }));
  for (const patch of [
    { availability: "unknown" },
    { limit: 101 },
    { limit: 0 },
    { offset: 10001 },
    { offset: -1 },
    { items: Array(26).fill(item) },
  ])
    assert.throws(() => c.parseSupportPage({ ...page, ...patch }));
  assert.throws(() => c.parseSupportSummary({ ...summary, total: -1 }));
  assert.throws(() => c.parseSupportSummary({ ...summary, total: 2 }));
  for (const patch of [
    { title: "x".repeat(161) },
    { summary: "x".repeat(1001) },
    { tenant_id: null },
    { resolution_code: "magic" },
  ])
    assert.throws(() => c.parseSupportCase({ ...detail, ...patch }));
  assert.throws(() => c.parseSupportEvent({ ...event, kind: "message" }));
  assert.throws(() => c.parseSupportCommand({ ...command, priority: "high" }));
  assert.throws(() => c.parseSupportCommand({ ...command, status: "resolved" }));
  assert.throws(() =>
    c.parseSupportCommand({
      ...command,
      status: "resolved",
      resolution_code: "solved",
      resolution_summary: "<script>",
    }),
  );
  for (const action of [
    {
      ...command,
      status: "resolved",
      resolution_code: "solved",
      resolution_summary: "Đã kiểm tra",
    },
    { action: "assign", purpose: "support_request", expected_version: 1, assignee: "" },
    { action: "priority", purpose: "support_request", expected_version: 1, priority: "high" },
  ])
    assert.deepEqual(c.parseSupportCommand(action), action);
});

test("support queries enforce allowlists and route-specific bounded scopes", async () => {
  const q = await queries();
  assert.equal(
    q.supportQueryString({
      limit: 25,
      offset: 0,
      status: "new",
      priority: "high",
      assignee: id,
      requester_id: other,
      tenant_id: id,
    }),
    `limit=25&offset=0&status=new&priority=high&assignee=${id}&requester_id=${other}&tenant_id=${id}`,
  );
  assert.equal(q.supportSummaryQueryString({ status: "new" }), "status=new");
  assert.equal(q.supportHistoryQueryString({ limit: 25, offset: 0 }), "limit=25&offset=0");
  for (const patch of [
    { limit: 101 },
    { offset: -1 },
    { status: "" },
    { priority: "critical" },
    { assignee: "bad" },
    { requester_id: "" },
    { search: "private" },
  ])
    assert.throws(() => q.supportQueryString({ limit: 25, offset: 0, ...patch }));
  assert.throws(() => q.supportSummaryQueryString({ limit: 25 }));
  assert.throws(() => q.supportHistoryQueryString({ limit: 25, offset: 0, status: "new" }));
});

test("support reads use exact isolated admin routes, pagination and identity checks", async () => {
  const api: any = client;
  assert.equal(typeof api.readSupportPage, "function", "support queue reader required");
  const original = globalThis.fetch,
    token = jwt(),
    signal = new AbortController().signal;
  const history = { ...page, items: [event] };
  try {
    for (const [method, args, path, body] of [
      ["readSupportPage", [{ limit: 25, offset: 0 }], "support-cases?limit=25&offset=0", page],
      ["readSupportSummary", [{}], "support-cases/summary", summary],
      ["readSupportCase", [id], `support-cases/${id}`, detail],
      [
        "readSupportHistory",
        [id, { limit: 25, offset: 0 }],
        `support-cases/${id}/history?limit=25&offset=0`,
        history,
      ],
    ] as const) {
      globalThis.fetch = (async (url: any, init: any) => {
        assert.equal(String(url), `/api/v1/platform-admin/${path}`);
        assert.equal(init.headers.Authorization, `Bearer ${token}`);
        assert.equal(init.credentials, "omit");
        assert.equal(init.cache, "no-store");
        assert.equal(init.signal, signal);
        assert.equal(init.method, "GET");
        return Response.json(body);
      }) as any;
      assert.deepEqual(await api[method](token, ...args, signal), body);
    }
    globalThis.fetch = (async () => Response.json({ ...page, offset: 25 })) as any;
    await assert.rejects(api.readSupportPage(token, { limit: 25, offset: 0 }, signal));
    globalThis.fetch = (async () => Response.json({ ...detail, id: other })) as any;
    await assert.rejects(api.readSupportCase(token, id, signal));
    globalThis.fetch = (async () =>
      Response.json({ ...history, items: [{ ...event, case_id: other }] })) as any;
    await assert.rejects(api.readSupportHistory(token, id, { limit: 25, offset: 0 }, signal));
    globalThis.fetch = (async () => {
      throw Error("must not fetch merchant identity");
    }) as any;
    await assert.rejects(
      api.readSupportPage("merchant", { limit: 25, offset: 0 }, signal),
      (e: any) => e instanceof client.PlatformReadError && e.status === 403,
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("support commands send JSON/current version and canonical idempotency, hide 409 details", async () => {
  const api: any = client;
  assert.equal(typeof api.commandSupportCase, "function", "support command transport required");
  const original = globalThis.fetch,
    token = jwt();
  try {
    globalThis.fetch = (async (url: any, init: any) => {
      assert.equal(String(url), `/api/v1/platform-admin/support-cases/${id}/commands`);
      assert.equal(init.method, "POST");
      assert.equal(init.credentials, "omit");
      assert.equal(init.cache, "no-store");
      assert.equal(init.redirect, "error");
      assert.equal(init.headers.Authorization, `Bearer ${token}`);
      assert.equal(init.headers["Content-Type"], "application/json");
      assert.equal(init.headers["Idempotency-Key"], other);
      assert.deepEqual(JSON.parse(init.body), command);
      return Response.json(result);
    }) as any;
    assert.deepEqual(await api.commandSupportCase(token, id, command, other), result);
    await assert.rejects(api.commandSupportCase(token, id, command, "BAD"));
    globalThis.fetch = (async () => Response.json({ ...result, id: other })) as any;
    await assert.rejects(api.commandSupportCase(token, id, command, other));
    globalThis.fetch = (async () =>
      Response.json({ private: "secret backend detail" }, { status: 409 })) as any;
    await assert.rejects(
      api.commandSupportCase(token, id, command, other),
      (e: any) =>
        e instanceof client.PlatformReadError &&
        e.status === 409 &&
        e.message === "PLATFORM_READ_FAILED",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("Customer Care is one business menu entry whose tabs hold support, feedback and survey", () => {
  const nav = readFileSync(file("src/features/platform-admin/AdminNavigation.tsx"), "utf8");
  assert.match(nav, /\["merchants", "Cửa hàng"\],\s*\["customer-care", "Chăm sóc khách hàng"\]/);
  assert.match(nav, /label: "Khách hàng & hỗ trợ"[\s\S]*?"customer-care"/);
  assert.doesNotMatch(nav, /Doanh nghiệp/);
  assert.match(
    readFileSync(file("src/features/platform-admin/PlatformAdminDashboard.tsx"), "utf8"),
    /Hồ sơ hỗ trợ[\s\S]*Góp ý[\s\S]*Khảo sát/,
  );
  assert.match(
    readFileSync(file("src/features/platform-admin/PlatformAdminDashboard.tsx"), "utf8"),
    /activeView === "customer-care"[\s\S]*?<CustomerCareView/,
  );
});

test("Customer Care view and visual matrix cover metadata, Vietnam time and conflict refresh", () => {
  const path = file("src/features/platform-admin/views/CustomerCareView.tsx");
  assert.ok(existsSync(path), "dedicated Customer Care view required");
  const source = readFileSync(path, "utf8");
  assert.match(source, /Asia\/Ho_Chi_Minh/);
  assert.match(source, /vi-VN/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML|support_messages|mailto:|tel:/);
  for (const field of [
    "expected_version",
    "resolution_code",
    "resolution_summary",
    "randomUUID",
    "409",
    "readSupportHistory",
    "readSupportCase",
  ])
    assert.ok(source.includes(field), field);
  const visual = readFileSync(file("tools/visual-check-platform-admin.cjs"), "utf8");
  assert.match(visual, /"customer-care"/);
  assert.match(visual, /customerCareChecks/);
  assert.match(visual, /\[320, 390, 768, 1024, 1280, 1440, 1920, 2560\]/);
  assert.match(visual, /\["light", "dark"\]/);
});

test("Customer Care visual time check derives the exact fixture instant in browser HCM locale", async () => {
  const visual = readFileSync(file("tools/visual-check-platform-admin.cjs"), "utf8");
  const start = visual.indexOf(
    '    await page.getByText("Hỗ trợ thử nghiệm", { exact: true }).waitFor();',
    visual.indexOf("async function customerCareChecks("),
  );
  const end = visual.indexOf(
    '    await page.getByText("Quản lý hồ sơ", { exact: true }).click();',
    start,
  );
  assert.ok(start >= 0 && end > start, "Customer Care detail time check must exist");
  const check = visual.slice(start, end);
  assert.ok(!check.includes("/02.*10.*2026/"), "locale day padding must not be hardcoded");
  assert.match(check, /page\.evaluate\(/, "derive expected time inside the browser");
  assert.match(check, /timeZone:\s*"Asia\/Ho_Chi_Minh"/);
  const { fixtureResponse } = createRequire(import.meta.url)(
    "../tools/fixtures/platform-admin-v2.cjs",
  );
  assert.equal(fixtureResponse(`/api/v1/platform-admin/support-cases/${id}`).created_at, at);
  for (const localized of ["03:30:00 2/10/2026", "03:30:00 02/10/2026"]) {
    async function exercise(rendered: string) {
      let evaluated = false;
      const run = runInNewContext(`(async () => { ${check} })`, {
        assert,
        fixtureResponse,
        supportID: id,
        page: {
          getByText: () => ({ waitFor: async () => {} }),
          evaluate: async (fn: Function, value: string) => {
            assert.equal(value, at, "use the exact support fixture instant");
            evaluated = true;
            // Execute the delivered browser callback; native Chromium remains host-owned.
            return runInNewContext(`(${fn.toString()})(value)`, {
              value,
              Date: class {
                constructor(value: string) {
                  assert.equal(value, at);
                }
                toLocaleString(locale: string, options: { timeZone: string }) {
                  assert.equal(locale, "vi-VN");
                  assert.equal(options.timeZone, "Asia/Ho_Chi_Minh");
                  return localized;
                }
              },
            });
          },
          locator: (selector: string) => {
            assert.equal(selector, "#admin-content");
            return { innerText: async () => `Chi tiết hồ sơ\n${rendered}\n` };
          },
        },
      });
      await run();
      assert.ok(evaluated, "expected time must be evaluated in the browser");
    }
    await exercise(localized);
    for (const wrong of [
      "20:30:00 1/10/2026",
      "03:30:00 1/10/2026",
      "04:30:00 2/10/2026",
      "10/2026",
    ])
      await assert.rejects(exercise(wrong), { code: "ERR_ASSERTION" });
  }
});

function loadCustomerCare() {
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
    // Expose the private component only to the test; execute its unchanged body.
    const source =
      readFileSync(path, "utf8") +
      (path.endsWith("CustomerCareView.tsx") ? "\nexport { Management };" : "");
    const transformed = transformSync(path, source, { jsx: { runtime: "automatic" } });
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
    c: load(fileURLToPath(file("src/features/platform-admin/views/CustomerCareView.tsx"))),
    React,
    renderToStaticMarkup,
  };
}

test("C3 closed support case renders every management mutation control inside a disabled fieldset", () => {
  const { c, React, renderToStaticMarkup } = loadCustomerCare();
  function render(status: string, busy = false, denied = false) {
    return renderToStaticMarkup(
      React.createElement(c.Management, {
        data: { ...detail, status },
        busy,
        denied,
        open: true,
        onOpenChange() {},
        submit() {
          assert.fail("rendering management must not submit a mutation");
        },
      }),
    );
  }
  const html = render("closed");
  assert.ok(html.includes("Hồ sơ đã đóng; không thể chuyển trạng thái tiếp."));
  const fieldset = html.match(/<fieldset\b([^>]*)>([\s\S]*?)<\/fieldset>/);
  assert.ok(fieldset, "management fieldset must render");
  assert.match(
    fieldset[1],
    /\bdisabled=""/,
    "closed management fieldset must disable all descendant mutation controls",
  );
  // Native disabled fieldsets disable descendant controls, except in the legend.
  assert.doesNotMatch(
    fieldset[2].match(/<legend>[\s\S]*?<\/legend>/)?.[0] ?? "",
    /<(?:select|input|button)\b/,
  );
  for (const control of [
    /Ưu tiên mới<select\b/,
    /Mã người phụ trách mới<input\b/,
    />Lưu ưu tiên<\/button>/,
    />Lưu phân công<\/button>/,
  ])
    assert.match(fieldset[2], control, "mutation control must inherit the disabled fieldset");
  assert.equal(
    (html.match(/<(?:select|input|button)\b/g) ?? []).length,
    4,
    "no mutation control may escape the fieldset",
  );
  assert.doesNotMatch(html, /<button[^>]*>Chuyển sang/);
  assert.doesNotMatch(render("open"), /<fieldset[^>]*disabled/, "active cases remain editable");
  for (const [busy, denied] of [
    [true, false],
    [false, true],
  ])
    assert.match(
      render("open", busy, denied),
      /<fieldset[^>]*disabled/,
      "busy and denied cases stay disabled",
    );
});

test("C3 closed support case submit handler cannot issue priority or assignee mutations", async () => {
  const source = readFileSync(
    file("src/features/platform-admin/views/CustomerCareView.tsx"),
    "utf8",
  );
  const start = source.indexOf("    if (busy || denied || detail.kind");
  const end = careSectionReturnAt(source, start);
  assert.ok(start >= 0 && end > start, "extract delivered submit handler");
  const body = source.slice(start, end);
  const writes: unknown[] = [];
  const handler = runInNewContext(
    `(async function(command) {${body.slice(0, body.lastIndexOf("  }"))}})`,
    {
      busy: false,
      denied: false,
      detail: { kind: "ready", data: { data: { ...detail, status: "closed" } } },
      selected: id,
      token: "synthetic-identity",
      selectionEpoch: { current: 1 },
      alive: { current: true },
      pendingSuccess: { current: null },
      crypto: { randomUUID: () => other },
      PlatformReadError: client.PlatformReadError,
      setBusy() {},
      setNotice() {},
      setHistoryOffset() {},
      setRefresh() {},
      setDenied() {},
      commandSupportCase: async (...args: unknown[]) => {
        writes.push(args);
        return result;
      },
    },
  );
  for (const mutation of [
    { action: "priority", priority: "high" },
    { action: "assign", assignee: other },
    { action: "status", status: "open" },
  ])
    await handler({ purpose: "support_request", expected_version: 1, ...mutation });
  assert.equal(writes.length, 0, "closed cases must never reach commandSupportCase");
});

test("Customer Care renders approved summary, queue, detail and history as inert text in Vietnam time", () => {
  const { c, React, renderToStaticMarkup } = loadCustomerCare();
  const ready = (data: any) => ({ kind: "ready", key: "synthetic", data });
  const html =
    renderToStaticMarkup(
      React.createElement(c.CustomerCareQueue, {
        summary: ready(summary),
        queue: ready(page),
        busy: false,
        select() {},
      }),
    ) +
    renderToStaticMarkup(
      React.createElement(c.CustomerCareDetail, {
        data: {
          ...detail,
          title: "<script>inert</script>",
          raw_email: "prohibited@example.invalid",
          phone: "PROHIBITED_CONTACT",
        },
        history: { ...page, items: [event] },
        historyOffset: 0,
        changeHistory() {},
      }),
    );
  for (const text of [
    "Tổng hồ sơ",
    "Hàng đợi chăm sóc khách hàng",
    "Chi tiết hồ sơ",
    "Lịch sử hồ sơ",
    "Người yêu cầu",
    "Phiên bản 1",
    "&lt;script&gt;inert&lt;/script&gt;",
    "03:30:00 2/10/2026",
  ])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /<script>|prohibited@example|PROHIBITED_CONTACT/);
  assert.equal(c.supportTime(null), "Chưa có");
});

test("synthetic Customer Care routes satisfy the exact support schema", async () => {
  const require = createRequire(import.meta.url),
    c = await contracts();
  const { fixtureResponse } = require("../tools/fixtures/platform-admin-v2.cjs");
  for (const [path, parser] of [
    ["support-cases", "Page"],
    ["support-cases/summary", "Summary"],
    [`support-cases/${id}`, "Case"],
    [`support-cases/${id}/history`, "History"],
  ])
    assert.ok(c[`parseSupport${parser}`](fixtureResponse(`/api/v1/platform-admin/${path}`)));
});

test("delivered management handler uses current version, refreshes conflicts, keeps denial separate and ignores unmounted results", async () => {
  const source = readFileSync(
    file("src/features/platform-admin/views/CustomerCareView.tsx"),
    "utf8",
  );
  const body = source.slice(
    source.indexOf("    if (busy || denied || detail.kind"),
    careSectionReturnAt(source),
  );
  assert.ok(body.trimEnd().endsWith("  }"), "extract complete delivered submit function");
  async function run(status = 200, mounted = true, returnedVersion = 2) {
    const log: any = { busy: [], notices: [], refresh: 0, history: -1, denied: false, writes: [] };
    const handler = runInNewContext(
      `(async function(command) {${body.slice(0, body.lastIndexOf("  }"))}})`,
      {
        busy: false,
        denied: false,
        detail: { kind: "ready", data: { data: detail } },
        selected: id,
        token: "synthetic-identity",
        selectionEpoch: { current: 1 },
        alive: { current: mounted },
        pendingSuccess: { current: false },
        crypto: { randomUUID: () => other },
        PlatformReadError: client.PlatformReadError,
        setBusy: (v: boolean) => log.busy.push(v),
        setNotice: (v: string) => log.notices.push(v),
        setHistoryOffset: (v: number) => (log.history = v),
        setRefresh: (f: (n: number) => number) => (log.refresh = f(log.refresh)),
        setDenied: (v: boolean) => (log.denied = v),
        commandSupportCase: async (...args: any[]) => {
          log.writes.push(args);
          if (status !== 200) throw new client.PlatformReadError(status);
          return { ...result, version: returnedVersion };
        },
      },
    );
    await handler(command);
    return log;
  }
  const ok = await run();
  assert.equal(ok.writes[0][2].expected_version, 1);
  assert.equal(ok.writes[0][3], other);
  assert.equal(ok.refresh, 1);
  const conflict = await run(409);
  assert.equal(conflict.refresh, 1);
  assert.equal(conflict.history, 0);
  assert.ok(conflict.notices.some((v: string) => v.includes("Hồ sơ đã thay đổi")));
  assert.ok(!conflict.notices.some((v: string) => v.includes("Đã cập nhật")));
  const forbidden = await run(403);
  assert.equal(forbidden.denied, true);
  assert.equal(forbidden.refresh, 0);
  const stale = await run(200, true, 1);
  assert.ok(stale.notices.some((v: string) => v.includes("Không xác nhận")));
  const unmounted = await run(200, false);
  assert.equal(unmounted.refresh, 0);
  assert.equal(unmounted.notices.length, 1);
});
