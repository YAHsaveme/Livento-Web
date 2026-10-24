import assert from "node:assert/strict";
import test from "node:test";
import {
  creditPresentation,
  shouldRestoreFocus,
  spokenCredit,
} from "../src/components/creditState.ts";
import { liveCreditForTenant, parseLiveCreditSummary } from "../src/api/liveCredits.ts";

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
