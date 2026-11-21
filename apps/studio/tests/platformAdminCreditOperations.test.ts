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
  // The shape the API now returns: group labels may be null, and revenue is also split by product kind.
  const withKinds = parseAdminRevenue({
    ...value,
    by_plan: [
      {
        id: "71000000-0000-4000-8000-000000000009",
        label: "topup_60",
        paid_count: 1,
        revenue_vnd: 990000,
      },
    ],
    by_kind: [
      { id: "plan", label: null, paid_count: 2, revenue_vnd: 500000 },
      { id: "topup", label: null, paid_count: 1, revenue_vnd: 990000 },
    ],
  }) as any;
  assert.equal(withKinds.by_kind.length, 2);
  assert.equal(withKinds.by_plan[0].label, "topup_60");
  assert.throws(() =>
    parseAdminRevenue({
      ...value,
      by_kind: [{ id: "plan", label: 5, paid_count: 1, revenue_vnd: 1 }],
    }),
  );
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
    "Đối soát lệnh này",
    "balance",
    "command.id",
    "confirmed",
    "preview",
  ])
    assert.ok(panel.includes(text), text);
  assert.doesNotMatch(panel, /dangerouslySetInnerHTML|autoFocus|setInterval/);
  assert.match(source("views/RevenueView.tsx"), /by_provider/);
  assert.match(source("views/RevenueView.tsx"), /payment_operations/);
  assert.doesNotMatch(source("views/RevenueView.tsx"), /MoMo/); // Livento sells through PayOS only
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

test("returned command must keep id, tenant, amount and reason of the visible command", async () => {
  const { createCreditWorkflow } = await mod("creditWorkflow");
  const altered = [
    { minutes: 6, amount_ms: 360000 },
    { reason: "Changed reason" },
    { id: "71000000-0000-4000-8000-000000000003" },
  ];
  for (const patch of altered) {
    let state: any,
      dispatched = 0;
    const flow = createCreditWorkflow(
      {
        summary: async () => balance,
        create: async () => command,
        dispatch: async () => {
          dispatched++;
          return { ...command, ...patch, status: "pending_reconciliation" };
        },
        reconcile: async () => ({ ...command, status: "granted" }),
        read: async () => ({ ...command, ...patch }),
      },
      (next: any) => {
        state = next;
      },
    );
    await flow.lookup(tenant);
    await flow.create(5, command.reason);
    await flow.refresh();
    assert.deepEqual(state.command, command, "refresh must not accept an altered payload");
    assert.ok(state.error, "refresh with altered payload must surface a safe error");
    assert.doesNotMatch(state.error, /Changed reason|360000|000000000003/);
    await flow.dispatch(true);
    assert.equal(dispatched, 1);
    assert.deepEqual(state.command, command, "dispatch must not accept an altered payload");
    assert.equal(state.uncertain, true, "altered write response stays uncertain and blocked");
    assert.equal(state.after, null);
    await assert.rejects(flow.reconcile());
  }
});

test("known local credit errors map to specific safe guidance without backend detail", async () => {
  const { creditFailure, creditActionError } = await mod("creditWorkflow");
  const generic = creditFailure({ status: 503 });
  const seen = new Set<string>();
  for (const code of [
    "CREDIT_REVIEW_REQUIRED",
    "CREDIT_CONFIRMATION_REQUIRED",
    "CREDIT_RECONCILE_UNAVAILABLE",
    "CREDIT_COMMAND_REQUIRED",
    "CREDIT_COMMAND_UNRESOLVED",
    "CREDIT_SESSION_CHANGED",
    "MISMATCHED_RESPONSE_SCOPE",
    "CREDIT_RESPONSE_SCOPE_CHANGED",
  ]) {
    const message = creditActionError(Error(code));
    assert.ok(message && !message.includes(code), code);
    assert.notEqual(message, generic, code);
    assert.doesNotMatch(message, /UUID, số phút/, code);
    assert.equal(creditFailure(Error(code)), message, code);
    seen.add(message);
  }
  assert.ok(seen.size >= 6, "codes need distinct operator guidance");
  for (const code of ["INVALID_CREDIT_ID", "INVALID_CREDIT_INPUT"])
    assert.match(creditActionError(Error(code)), /không gian làm việc/);
  const leak = creditActionError(Error("private backend detail secret@example.test"));
  assert.doesNotMatch(leak, /private|secret/);
});

// Backend invariant (not reimplemented client-side): migration 000055 keeps one unresolved
// (draft/dispatching/pending_reconciliation) command per tenant, and CreateCreditCommand returns
// that existing command on conflict, so a local reset + retry cannot create a second one.
test("ambiguous create can be discarded locally, then lookup + create reuses the unresolved command without dispatch", async () => {
  const { createCreditWorkflow } = await mod("creditWorkflow");
  const calls: string[] = [];
  let state: any,
    attempts = 0;
  const existing = { ...command, status: "dispatching" };
  const flow = createCreditWorkflow(
    {
      summary: async () => {
        calls.push("summary");
        return balance;
      },
      create: async () => {
        calls.push("create");
        if (++attempts === 1) throw Object.assign(Error("network"), { status: 0 });
        return existing;
      },
      dispatch: async () => {
        calls.push("dispatch");
        return existing;
      },
      reconcile: async () => existing,
      read: async () => existing,
    },
    (next: any) => {
      state = next;
    },
  );
  await assert.rejects(flow.discardUncertainCreate(), /CREDIT_COMMAND_UNRESOLVED/);
  await flow.lookup(tenant);
  await flow.create(5, command.reason);
  assert.equal(state.uncertain, true);
  assert.equal(state.command, null);
  await assert.rejects(flow.lookup(tenant), /CREDIT_COMMAND_UNRESOLVED/);
  const before = calls.length;
  await flow.discardUncertainCreate();
  assert.equal(calls.length, before, "local recovery must not issue a network call");
  assert.equal(state.uncertain, false);
  assert.equal(state.command, null);
  await flow.lookup(tenant);
  await flow.create(5, command.reason);
  assert.deepEqual(state.command, existing);
  assert.deepEqual(calls, ["summary", "create", "summary", "create"]);
  await assert.rejects(flow.discardUncertainCreate(), /CREDIT_COMMAND_UNRESOLVED/);
});

test("panel offers local-only recovery for ambiguous create and maps local errors safely", () => {
  const panel = source("views/ManualCreditPanel.tsx");
  assert.match(panel, /creditActionError/);
  assert.match(panel, /workflow\.discardUncertainCreate\(\)/);
  assert.match(panel, /state\.uncertain && !command/);
  assert.doesNotMatch(panel, /\.catch\(\(\) =>\s*setValidation\("Kiểm tra tenant UUID/);
});

test("a finished command can start a new grant with a fresh balance review and no network reset", async () => {
  const { createCreditWorkflow } = await mod("creditWorkflow");
  for (const status of ["granted", "replayed", "rejected", "failed"]) {
    let state: any,
      calls = 0;
    const flow = createCreditWorkflow(
      {
        summary: async () => {
          calls++;
          return balance;
        },
        create: async () => {
          calls++;
          return { ...command, status };
        },
      },
      (next: any) => {
        state = next;
      },
    );
    await flow.lookup(tenant);
    await flow.create(5, command.reason);
    const beforeReset = calls;
    await flow.startNew();
    assert.equal(calls, beforeReset, "reset must be local only");
    assert.equal(state.command, null);
    assert.equal(state.before, null, "a new grant requires fresh balance review");
    assert.equal(state.after, null);
    await assert.rejects(flow.create(5, command.reason), /CREDIT_REVIEW_REQUIRED/);
    await flow.lookup(tenant);
    await flow.create(5, command.reason);
    assert.equal(state.command.status, status);
  }
});

test("new grant stays blocked for unresolved, uncertain and busy commands", async () => {
  const { createCreditWorkflow } = await mod("creditWorkflow");
  for (const status of ["draft", "dispatching", "pending_reconciliation"]) {
    const flow = createCreditWorkflow(
      {
        summary: async () => balance,
        create: async () => ({ ...command, status }),
      },
      () => {},
    );
    await flow.lookup(tenant);
    await flow.create(5, command.reason);
    await assert.rejects(flow.startNew(), /CREDIT_COMMAND_UNRESOLVED/);
  }
  let state: any, finish: any;
  const flow = createCreditWorkflow(
    {
      summary: async () => balance,
      create: async () => ({ ...command, status: "rejected" }),
      read: async () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    },
    (next: any) => {
      state = next;
    },
  );
  await flow.lookup(tenant);
  await flow.create(5, command.reason);
  const reading = flow.refresh();
  await assert.rejects(flow.startNew(), /CREDIT_COMMAND_UNRESOLVED/);
  finish({ ...command, status: "rejected" });
  await reading;
  assert.equal(state.busy, false);
  await flow.startNew();
  const uncertain = createCreditWorkflow(
    {
      summary: async () => balance,
      create: async () => {
        throw Error("network");
      },
    },
    () => {},
  );
  await uncertain.lookup(tenant);
  await uncertain.create(5, command.reason);
  await assert.rejects(uncertain.startNew(), /CREDIT_COMMAND_UNRESOLVED/);
});
