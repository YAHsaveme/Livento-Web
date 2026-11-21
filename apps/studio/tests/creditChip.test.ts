import assert from "node:assert/strict";
import test from "node:test";
import {
  creditPresentation,
  shouldRestoreFocus,
  spokenCredit,
  needsTrialMinutes,
} from "../src/components/creditState.ts";
import { liveCreditForTenant, parseLiveCreditSummary } from "../src/api/liveCredits.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("trial notice requires a known empty balance and no active plan", () => {
  for (const balance of [0, -1, 1, 60000, null]) {
    const state = {
      kind: "ready" as const,
      summary: parseLiveCreditSummary({ unit: "ms", balance_ms: balance }),
    };
    assert.equal(needsTrialMinutes(state, false), balance !== null && balance <= 0);
    assert.equal(needsTrialMinutes(state, true), false);
    assert.equal(needsTrialMinutes(state, null), false);
  }
  for (const kind of ["loading", "unavailable", "forbidden", "off"] as const)
    assert.equal(needsTrialMinutes({ kind }, false), false);
  assert.equal(
    needsTrialMinutes(
      liveCreditForTenant(
        {
          tenantID: "old",
          state: { kind: "ready", summary: parseLiveCreditSummary({ unit: "ms", balance_ms: 0 }) },
        },
        "new",
      ),
      false,
    ),
    false,
  );
});

test("preparation shows a nonblocking contact notice using existing tenant-scoped data", () => {
  const app = readFileSync(join(process.cwd(), "src/App.tsx"), "utf8");
  assert.match(app, /active: plan.plan_code !== "free" && plan.status === "active"/);
  assert.match(
    app,
    /needsTrialMinutes\(\s*liveCredit,\s*creditPlan\?\.tenantID === activeTenantID \? creditPlan\.active : null,?\s*\)/,
  );
  assert.match(
    app,
    /Không gian làm việc của bạn chưa có phút live\.\s+Liên hệ Livento để nhận gói dùng\s+thử\./,
  );
  assert.match(app, /<a href="\/lien-he">Liên hệ Livento<\/a>/);
  assert.ok(
    app.indexOf("Không gian làm việc của bạn chưa có phút live") <
      app.lastIndexOf("{renderActiveModule()}"),
  );
});

test("credit lots tolerate old API and never turn an unknown expiry into unlimited minutes", () => {
  const old = parseLiveCreditSummary({ unit: "ms", balance_ms: 60000 });
  assert.deepEqual(old.lots, []);
  assert.equal(old.nearest_expires_at, null);
  const lot = { id: "lot", remaining_ms: 60000, available_at: "2026-10-25T00:00:00Z" };
  const parsed = parseLiveCreditSummary({
    unit: "ms",
    lots: [lot, { ...lot, expires_at: "bad" }, { ...lot, expires_at: null }],
  });
  assert.equal(parsed.lots?.length, 1);
  assert.equal(parsed.lots?.[0].expires_at, null);
});

test("chip distinguishes loading, outage, permissions and disabled without inventing zero", () => {
  for (const kind of ["loading", "unavailable", "forbidden", "off"] as const) {
    const view = creditPresentation({ kind });
    assert.notEqual(view.amount, "0");
    assert.ok(view.message);
  }
});
test("chip thresholds use exact ledger balance, never subtract leases", () => {
  for (const [balance, tone, amount] of [
    [300000, "normal", "5"],
    [299999, "low", "4,9"],
    [1, "low", "<0,1"],
    [0, "empty", "0"],
    [-1, "empty", "−<0,1"],
    [null, "error", "—"],
  ] as const) {
    const summary = parseLiveCreditSummary({
      unit: "ms",
      balance_ms: balance,
      outstanding_lease_ms: 999999,
    });
    const view = creditPresentation({ kind: "ready", summary });
    assert.equal(view.tone, tone);
    assert.equal(view.amount, amount);
  }
});
test("workspace switches never expose previous balance; Vietnamese accessible number", () => {
  const entry = {
    tenantID: "a",
    state: {
      kind: "ready" as const,
      summary: parseLiveCreditSummary({ unit: "ms", balance_ms: 270000 }),
    },
  };
  assert.equal(creditPresentation(liveCreditForTenant(entry, "b")).tone, "loading");
  assert.equal(creditPresentation(liveCreditForTenant(entry, "a")).amount, "4,5");
  assert.equal(spokenCredit("1.250,4"), "1250 phẩy 4");
  assert.equal(spokenCredit("−<0,1"), "âm dưới 0 phẩy 1");
});
test("outside click returns focus to chip unless it hits another interactive element", () => {
  const plain = { closest: () => null };
  const button = { closest: () => ({}) };
  assert.equal(shouldRestoreFocus(plain, true), true);
  assert.equal(shouldRestoreFocus(button, true), false);
  assert.equal(shouldRestoreFocus(plain, false), false);
  assert.equal(shouldRestoreFocus(null, true), true);
});
