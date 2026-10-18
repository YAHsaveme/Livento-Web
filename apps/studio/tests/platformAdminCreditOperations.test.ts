import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import * as client from "../src/features/platform-admin/client.ts";
import { parseAdminRevenue } from "../src/features/platform-admin/contracts.ts";
import { readAdminRevenue } from "../src/features/platform-admin/mockData.ts";

const tenant = "71000000-0000-4000-8000-000000000001",
  id = "71000000-0000-4000-8000-000000000002";
const at = "2026-10-01T00:00:00Z";
const command = {
  id,
  tenant_id: tenant,
  minutes: 5,
  amount_ms: 300000,
  reason: "Manual correction",
  status: "draft",
  created_by: tenant,
  created_at: at,
  updated_at: at,
  grant_key: `admin:${id}`,
};
const balance = { balance_ms: 60000, granted_ms: 60000, used_ms: 0, outstanding_lease_ms: 0 };
const query = {
  from: at,
  to: "2026-10-02T00:00:00Z",
  bucket: "day" as const,
  limit: 25,
  offset: 0,
};
const token = () =>
  `h.${Buffer.from(JSON.stringify({ role: "platform_admin", token_type: "platform_admin", iss: "livento-platform-admin", aud: "livento-platform-admin-api", sub: tenant, exp: Date.now() / 1000 + 600 })).toString("base64url")}.s`;
const source = (name: string) =>
  readFileSync(new URL(`../src/features/platform-admin/${name}`, import.meta.url), "utf8");
async function mod(name: string): Promise<any> {
  const url = new URL(`../src/features/platform-admin/${name}.ts`, import.meta.url);
  assert.ok(existsSync(url), `${name} required`);
  return import(url.href);
}

test("credit contracts match durable backend envelopes and fail closed", async () => {
  const c = await mod("creditContracts");
  assert.deepEqual(c.parseCreditSummary(balance), balance);
  for (const status of [
    "draft",
    "dispatching",
    "granted",
    "replayed",
    "rejected",
    "failed",
    "pending_reconciliation",
  ])
    assert.equal(c.parseCreditCommand({ command: { ...command, status } }).status, status);
  for (const patch of [
    { status: "success" },
    { minutes: 0 },
    { amount_ms: 1 },
    { tenant_id: "private@example.test" },
    { reason: "bad\nreason" },
  ])
    assert.throws(() => c.parseCreditCommand({ command: { ...command, ...patch } }));
  assert.throws(() =>
    c.parseCreditSummary({ ...balance, balance_ms: Number.MAX_SAFE_INTEGER + 1 }),
  );
  for (const minutes of [0, -1, 1.5, Infinity])
    assert.throws(() => c.parseCreditInput({ tenant_id: tenant, minutes, reason: command.reason }));
});

test("credit transport validates before network, isolates identity and never combines create and dispatch", async () => {
  const api: any = client;
  assert.equal(typeof api.createCreditCommand, "function");
  const original = globalThis.fetch,
    signal = new AbortController().signal,
    jwt = token();
  let calls = 0;
  try {
    globalThis.fetch = (async (url: any, init: any) => {
      calls++;
      assert.equal(String(url), "/api/v1/platform-admin/credit-commands");
      assert.equal(init.method, "POST");
      assert.equal(init.credentials, "omit");
      assert.equal(init.cache, "no-store");
      assert.equal(init.redirect, "error");
      assert.equal(init.signal, signal);
      assert.equal(init.headers.Authorization, `Bearer ${jwt}`);
      assert.deepEqual(JSON.parse(init.body), {
        tenant_id: tenant,
        minutes: 5,
        reason: command.reason,
      });
      return Response.json({ command, created: true });
    }) as any;
    assert.equal(
      (
        await api.createCreditCommand(
          jwt,
          { tenant_id: tenant, minutes: 5, reason: command.reason },
          signal,
        )
      ).id,
      id,
    );
    assert.equal(calls, 1);
    await assert.rejects(
      api.createCreditCommand(
        jwt,
        { tenant_id: "email@example.test", minutes: 5, reason: command.reason },
        signal,
      ),
    );
    await assert.rejects(api.dispatchCreditCommand("local-preview-only", command, signal));
    assert.equal(calls, 1, "invalid tenant and preview must never reach network");
    for (const status of [403, 404, 429, 503]) {
      globalThis.fetch = (async () =>
        Response.json({ secret: "private backend detail" }, { status })) as any;
      await assert.rejects(
        api.dispatchCreditCommand(jwt, command, signal),
        (e: any) => e.status === status && !e.message.includes("private"),
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("credit workflow requires lookup then draft then explicit dispatch; pending is warning and reconcile is separate", async () => {
  const { createCreditWorkflow } = await mod("creditWorkflow");
  const calls: string[] = [];
  let state: any;
  const flow = createCreditWorkflow(
    {
      summary: async () => {
        calls.push("summary");
        return balance;
      },
      create: async () => {
        calls.push("create");
        return command;
      },
      dispatch: async () => {
        calls.push("dispatch");
        return { ...command, status: "pending_reconciliation" };
      },
      reconcile: async () => {
        calls.push("reconcile");
        return { ...command, status: "granted" };
      },
      read: async () => command,
    },
    (next: any) => {
      state = next;
    },
  );
  await assert.rejects(flow.create(5, command.reason));
  await flow.lookup(tenant);
  await flow.create(5, command.reason);
  assert.deepEqual(calls, ["summary", "create"]);
  await assert.rejects(flow.dispatch(false));
  await flow.dispatch(true);
  assert.equal(state.command.status, "pending_reconciliation");
  assert.equal(state.after, null);
  assert.deepEqual(calls, ["summary", "create", "dispatch"]);
  await flow.reconcile();
  assert.deepEqual(calls, ["summary", "create", "dispatch", "reconcile", "summary"]);
  assert.deepEqual(state.after, balance);
});

test("preview and cancelled workflow cannot write or expose a late result", async () => {
  const { createCreditWorkflow } = await mod("creditWorkflow");
  let calls = 0,
    state: any,
    finish: any;
  const api = {
    summary: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
    create: async () => {
      calls++;
      return command;
    },
  };
  const preview = createCreditWorkflow(api, () => {}, true);
  await assert.rejects(preview.lookup(tenant));
  await assert.rejects(preview.create(5, command.reason));
  assert.equal(calls, 0);
  const flow = createCreditWorkflow(api, (next: any) => {
    state = next;
  });
  const pending = flow.lookup(tenant);
  flow.cancel();
  finish(balance);
  await pending;
  assert.equal(state.before, null);
  assert.equal(state.command, null);
});

test("new revenue fields reject malformed counts and preserve measured zero", async () => {
  const revenue: any = await readAdminRevenue("local-preview-only", query);
  const fields = {
    unsettled_orders: 0,
    credit_grant_pending: 1,
    credit_grant_failed: 2,
    paid_after_expiry: 3,
    reconciled_orders: 4,
  };
  const value = {
    ...revenue,
    by_provider: [{ id: "momo", paid_count: 0, revenue_vnd: 0 }],
    payment_operations: fields,
  };
  assert.deepEqual((parseAdminRevenue(value) as any).payment_operations, fields);
  assert.throws(() =>
    parseAdminRevenue({ ...value, by_provider: [{ id: "payos", paid_count: -1, revenue_vnd: 0 }] }),
  );
  assert.throws(() =>
    parseAdminRevenue({ ...value, payment_operations: { ...fields, unsettled_orders: -1 } }),
  );
});

test("communications matches backend measured/unknown shapes, is aggregate only and keeps zero", async () => {
  const c = await mod("operationsContracts");
  const measured = (value: string | null) => ({
    availability: "available",
    value,
    reason: value
      ? "oldest_current_status_in_created_at_window"
      : "no_matching_status_in_created_at_window",
  });
  const value = {
    contract_version: "1.0",
    observed_at: at,
    window: { from: query.from, to: query.to },
    time_zone: "Asia/Ho_Chi_Minh",
    email_outbox: {
      pending: 0,
      sending: 0,
      sent: 0,
      dead: 0,
      cancelled: 0,
      oldest_pending_at: measured(null),
      oldest_dead_at: measured(at),
    },
  };
  assert.deepEqual(c.parseCommunications(value), value);
  assert.equal(c.parseCommunications(value).email_outbox.dead, 0);
  const unknown = {
    availability: "unknown",
    reason: "safe_email_outbox_projection_unavailable",
    value: null,
  };
  const unavailable = {
    ...value,
    email_outbox: {
      pending: null,
      sending: null,
      sent: null,
      dead: null,
      cancelled: null,
      oldest_pending_at: unknown,
      oldest_dead_at: unknown,
    },
  };
  assert.equal(c.parseCommunications(unavailable).email_outbox.dead, null);
  for (const patch of [
    { recipient: "secret@example.test" },
    { dead: -1 },
    { dead: null },
    { oldest_dead_at: at },
    { oldest_dead_at: { availability: "available", value: "yesterday" } },
    { oldest_dead_at: unknown },
  ])
    assert.throws(() =>
      c.parseCommunications({ ...value, email_outbox: { ...value.email_outbox, ...patch } }),
    );
  assert.throws(() =>
    c.parseCommunications({
      ...unavailable,
      email_outbox: { ...unavailable.email_outbox, sent: 1 },
    }),
  );
  assert.throws(() => c.parseCommunications({ ...value, last_error: "private" }));
  assert.equal(typeof (client as any).readCommunications, "function");
});

test("views expose accessible review and separate reconcile, aggregate health and truthful latency", () => {
  const panel = source("views/ManualCreditPanel.tsx");
  for (const text of [
    "htmlFor=",
    "aria-live=",
    "pending_reconciliation",
    "Reconcile",
    "balance",
    "command.id",
    "confirmed",
    "preview",
  ])
    assert.ok(panel.includes(text), text);
  assert.doesNotMatch(panel, /dangerouslySetInnerHTML|autoFocus|setInterval/);
  assert.match(source("views/RevenueView.tsx"), /by_provider/);
  assert.match(source("views/RevenueView.tsx"), /payment_operations/);
  assert.match(source("views/RevenueView.tsx"), /MoMo/);
  assert.match(source("views/RevenueView.tsx"), /PayOS/);
  assert.match(source("PlatformAdminDashboard.tsx"), /CommunicationsPanel/);
  assert.ok(source("PlatformAdminDashboard.tsx").includes("preview={Boolean(mock)}"));
  const communications = source("views/CommunicationsPanel.tsx");
  assert.match(communications, /email_outbox/);
  assert.match(communications, /role="alert"/);
  assert.doesNotMatch(communications, /recipient|payload|email_address|tenant_id|user_id|\.errors/);
  assert.match(source("views/AIQualityView.tsx"), /comment_to_speech_ms/);
  assert.match(source("views/AIQualityView.tsx"), /source_lag_ms.*decision_to_start_ms/);
});
