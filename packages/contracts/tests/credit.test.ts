import assert from "node:assert/strict";
import test from "node:test";
import { formatCredit, formatCreditAmount } from "../src/credit.ts";

test("credit display truncates at exact millisecond boundaries and preserves sign", () => {
  for (const [ms, expected] of [
    [0, "0"],
    [-0, "0"],
    [1, "<0,1"],
    [5999, "<0,1"],
    [6000, "0,1"],
    [6001, "0,1"],
    [59999, "0,9"],
    [60000, "1"],
    [270000, "4,5"],
    [299999, "4,9"],
    [300000, "5"],
    [75000000, "1.250"],
    [75024000, "1.250,4"],
    [-1, "−<0,1"],
    [-5999, "−<0,1"],
    [-6000, "−0,1"],
    [-299999, "−4,9"],
  ] as const)
    assert.equal(formatCredit(ms), expected, String(ms));
  for (const input of [null, undefined, NaN, Infinity, -Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(formatCredit(input), "—");
});

test("catalog amounts and ledger grants share the same policy", () => {
  for (const amount of [0, 0.01, 0.1, 0.29, 4.5, 4.999, 5, 60, 180, 720, 1250, -0.01, -4.999])
    assert.equal(formatCreditAmount(amount), formatCredit(Math.round(amount * 60000)));
  for (const amount of [null, undefined, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER])
    assert.equal(formatCreditAmount(amount), "—");
});
