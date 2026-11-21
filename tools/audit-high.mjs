#!/usr/bin/env node
// Time-boxed, single-advisory waiver for the `npm audit --audit-level=high` gate.
//
// Why: GHSA-vfj7-8cjw-p6xm (braces <= 3.0.3, stack exhaustion on deeply nested
// patterns) has NO patched version (first_patched_version is null) and is reached
// only through the dev-only chain eslint-config-next > @next/eslint-plugin-next >
// fast-glob > micromatch > braces. `npm audit --omit=dev` is clean, so it is not in
// the runtime or the Docker image. Decision: Anh (human owner), 2026-10-03.
//
// Rules: every other high/critical advisory still fails the gate; the waiver stops
// working after WAIVER_EXPIRES; malformed or error output fails closed.
// Remove this script and restore `npm audit --audit-level=high` once braces ships a fix.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const WAIVERS = [
  {
    id: "GHSA-vfj7-8cjw-p6xm",
    expires: "2026-11-15T23:59:59Z",
    reason: "braces dev-only lint chain, no patched version published",
  },
  {
    // picomatch <= 4.0.7 is the newest published release; reached only through dev/build tooling
    // (vite, sass, vite-plugin-pwa); `npm audit --omit=dev` is clean. Decision: Nam (owner), 2026-11-18.
    id: "GHSA-fc5q-39xc-vjpf",
    expires: "2026-12-18T23:59:59Z",
    reason: "picomatch dev/build-only chain, no patched version published",
  },
];

const BLOCKING = new Set(["high", "critical"]);

function advisoryId(via) {
  const text = `${via.url ?? ""} ${via.source ?? ""}`;
  const match = text.match(/GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}/i);
  return match ? match[0] : null;
}

// Collect the root advisories (object `via` entries) reachable from a vulnerability.
function rootAdvisories(vulns, name, seen = new Set()) {
  if (seen.has(name)) return [];
  seen.add(name);
  const vuln = vulns[name];
  if (!vuln || !Array.isArray(vuln.via)) return [];
  const out = [];
  for (const via of vuln.via) {
    if (typeof via === "string") out.push(...rootAdvisories(vulns, via, seen));
    else if (via && typeof via === "object") out.push({ ...via, id: advisoryId(via) });
  }
  return out;
}

/** Pure decision function. Returns { ok, failures[], waived[] }. */
export function evaluate(text, now = new Date()) {
  const failures = [];
  const waived = [];
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    return { ok: false, failures: ["npm audit output is not valid JSON"], waived };
  }
  if (!report || typeof report !== "object") {
    return { ok: false, failures: ["npm audit output is not an object"], waived };
  }
  if (report.error) {
    return {
      ok: false,
      failures: [`npm audit reported an error: ${report.error.code ?? "unknown"}`],
      waived,
    };
  }
  const vulns = report.vulnerabilities;
  if (!vulns || typeof vulns !== "object") {
    return { ok: false, failures: ["npm audit output has no vulnerabilities object"], waived };
  }
  for (const [name, vuln] of Object.entries(vulns)) {
    if (!BLOCKING.has(vuln?.severity)) continue;
    const advisories = rootAdvisories(vulns, name).filter(
      (a) => BLOCKING.has(a.severity) || a.severity === undefined,
    );
    if (advisories.length === 0) {
      failures.push(`${name}: ${vuln.severity} with no identifiable advisory (fail closed)`);
      continue;
    }
    for (const advisory of advisories) {
      const waiver = WAIVERS.find((w) => w.id === advisory.id);
      if (!waiver) {
        failures.push(
          `${name}: ${advisory.id ?? "unknown advisory"} (${advisory.severity ?? vuln.severity}) is not waived`,
        );
      } else if (now > new Date(waiver.expires)) {
        failures.push(`${name}: waiver for ${waiver.id} expired on ${waiver.expires}`);
      } else {
        waived.push(`${name}: ${waiver.id} waived until ${waiver.expires} (${waiver.reason})`);
      }
    }
  }
  return { ok: failures.length === 0, failures, waived };
}

function main() {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  // npm audit exits non-zero when it finds vulnerabilities: read stdout regardless.
  const run = spawnSync(npm, ["audit", "--json"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === "win32", // npm.cmd cannot be spawned directly on Windows
  });
  if (run.error) {
    console.error(`audit-high: could not run npm audit: ${run.error.message}`);
    process.exit(1);
  }
  const { ok, failures, waived } = evaluate(run.stdout);
  for (const line of new Set(waived)) console.log(`audit-high: WAIVED ${line}`);
  for (const line of failures) console.error(`audit-high: FAIL ${line}`);
  if (!ok) process.exit(1);
  console.log("audit-high: no unwaived high or critical advisories");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
