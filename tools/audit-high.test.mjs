import assert from "node:assert/strict";
import test from "node:test";
import { evaluate } from "./audit-high.mjs";

const WAIVED_URL = "https://github.com/advisories/GHSA-vfj7-8cjw-p6xm";

function report(vulnerabilities) {
  return JSON.stringify({ auditReportVersion: 2, vulnerabilities });
}

const waivedChain = {
  braces: {
    name: "braces",
    severity: "high",
    via: [{ source: 1, name: "braces", severity: "high", url: WAIVED_URL }],
  },
  micromatch: { name: "micromatch", severity: "high", via: ["braces"] },
  "fast-glob": { name: "fast-glob", severity: "high", via: ["micromatch"] },
};

test("the waived advisory chain passes before the expiry", () => {
  const result = evaluate(report(waivedChain), new Date("2026-10-03T00:00:00Z"));
  assert.equal(result.ok, true);
  assert.ok(result.waived.length >= 1);
});

test("any other high advisory still fails", () => {
  const other = {
    ...waivedChain,
    lodash: {
      name: "lodash",
      severity: "high",
      via: [
        {
          source: 2,
          name: "lodash",
          severity: "high",
          url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc",
        },
      ],
    },
  };
  const result = evaluate(report(other), new Date("2026-10-03T00:00:00Z"));
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((line) => line.includes("GHSA-aaaa-bbbb-cccc")));
});

test("the waiver stops working after its expiry", () => {
  const result = evaluate(report(waivedChain), new Date("2026-11-16T00:00:00Z"));
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((line) => line.includes("expired")));
});

test("a high vulnerability without an identifiable advisory fails closed", () => {
  const result = evaluate(report({ mystery: { name: "mystery", severity: "high", via: [] } }));
  assert.equal(result.ok, false);
});

test("malformed or error output fails closed", () => {
  assert.equal(evaluate("not json").ok, false);
  assert.equal(evaluate(JSON.stringify({ error: { code: "ENOTFOUND" } })).ok, false);
  assert.equal(evaluate(JSON.stringify({ metadata: {} })).ok, false);
});

test("moderate and low findings do not matter", () => {
  const result = evaluate(report({ x: { name: "x", severity: "moderate", via: [] } }));
  assert.equal(result.ok, true);
});
