import fs from "node:fs";
import path from "node:path";
import cp from "node:child_process";
import crypto from "node:crypto";

// W0b candidate verifier. `evaluateCandidate` is a pure, injectable, fail-closed contract check;
// the CLI below only gathers read-only Git/filesystem facts, writes the candidate manifest and
// exits nonzero on any failure. It never stages, commits or moves refs.
export const SELF_PATH = "docs/ux/evidence/W0b/candidate-manifest.json";
export const BASELINE_PATH = "docs/ux/evidence/W0b/w0a-preserved-baseline.json";
export const AMENDMENT_AUTHORITY = {
  path: "D:/AI-Orchestrator/state/livento-w0b-v82-bounded-amendment-authority-v2-20261025.json",
  bytes: 4374,
  sha256: "470381b979804bffee4d0149c2107e0630e5cfc631244486a3cc1d269258d460",
};
export const HISTORICAL_SEAL = {
  path: "D:/AI-Orchestrator/state/livento-w0b-v82-historical-evidence-seal-20261025.json",
  bytes: 4172,
  sha256: "d28dc81b5b8e408814c51861d859b2901d0edd2c8624597e2b54e61b34323ff9",
};
export const leaseRules = [
  /^package(-lock)?\.json$/,
  /^brand\/official\//,
  /^brand\/derivatives\.manifest\.json$/,
  /^scripts\/brand\//,
  /^tests\/brand\//,
  /^docs\/ux\/logo-references\.csv$/,
  /^docs\/ux\/baseline\/W0b-base\.md$/,
  /^docs\/ux\/evidence\/W0b\//,
  /^apps\/site\/public\/brand\//,
  /^apps\/studio\/public\/brand\//,
  /^apps\/site\/app\/(icon\.png|apple-icon\.png|opengraph-image\.png|twitter-image\.png|opengraph-image\.alt\.txt|twitter-image\.alt\.txt)$/,
  /^apps\/studio\/public\/(favicon\.ico|favicon-(16|32|48)\.png)$/,
  /^apps\/studio\/public\/pwa\/(icon-192|icon-512|icon-maskable-512|apple-touch-icon|icon-monochrome-512)\.png$/,
  /^apps\/studio\/public\/email\/logo\.png$/,
];
const secret =
  /(sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{30,}|xox[bp]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.)/;
const textExt = /\.(mjs|json|md|csv|txt|svg)$/;
const globIgnoresRule = /globIgnores:\s*\[[^\]]*\]/;
const viteConfig = "apps/studio/vite.config.ts";

export const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
export function encodingClassOf(b) {
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return "UTF-8-BOM";
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return "UTF-16LE-BOM";
  return "UTF-8";
}

function hygiene(p, b) {
  const bad = [];
  if (!textExt.test(p)) return bad;
  let s;
  try {
    s = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    return [`${p}: not utf8`];
  }
  if (s.charCodeAt(0) === 0xfeff) bad.push(`${p}: BOM`);
  if (/[ \t]+$/m.test(s) && !p.endsWith(".svg") && !p.endsWith(".csv") && !p.endsWith(".raw.txt"))
    bad.push(`${p}: trailing whitespace`);
  if (secret.test(s)) bad.push(`${p}: secret pattern`);
  return bad;
}

export function evaluateCandidate(ctx) {
  const { contract, files, recipeOutputs, seal, baseline, headBlobs, existingManifest } = ctx;
  const failures = [];
  const fail = (code, detail) => failures.push({ code, detail });
  if (ctx.head !== contract.head) fail("HEAD_DRIFT", `${ctx.head} != ${contract.head}`);
  if (ctx.branch !== contract.branch) fail("BRANCH_DRIFT", `${ctx.branch} != ${contract.branch}`);
  if (ctx.staged.length) fail("STAGED_STATE", ctx.staged.join(", "));

  const sealByPath = new Map(seal.files.map((f) => [f.path, f]));
  const baselineByPath = new Map(baseline.map((r) => [r.path, r]));
  const historicalExceptions = [];
  const rows = [];
  const amendedSeen = [];

  for (const p of [...files.keys()].sort()) {
    if (p === SELF_PATH) continue;
    const b = files.get(p);
    const row = {
      path: p,
      integrityMode: "BYTES_SHA256",
      bytes: b.length,
      sha256: sha(b),
      inW0bLease: leaseRules.some((r) => r.test(p)),
    };
    if (contract.amendedPaths.includes(p)) {
      row.kind = "w0b-amendment";
      amendedSeen.push(p);
    } else if (row.inW0bLease) {
      row.kind = "w0b";
      const exception = sealByPath.get(p);
      if (exception) {
        const exact =
          b.length === exception.bytes &&
          row.sha256 === exception.sha256 &&
          encodingClassOf(b) === exception.encodingClass;
        if (exact) historicalExceptions.push(p);
        else fail("SEAL_DRIFT", `${p}: bytes/sha/encodingClass differ from external seal`);
      } else for (const v of hygiene(p, b)) fail("HYGIENE_VIOLATION", v);
    } else if (baselineByPath.has(p)) {
      row.kind = "preserved-w0a";
      const base = baselineByPath.get(p);
      if (base.bytes !== row.bytes || base.sha256 !== row.sha256) fail("W0A_PRESERVED_DRIFT", p);
    } else {
      row.kind = "unauthorized";
      fail("UNAUTHORIZED_PATH", p);
    }
    rows.push(row);
  }
  rows.push({
    path: SELF_PATH,
    integrityMode: "EXTERNAL_COORDINATOR_SEAL",
    bytes: null,
    sha256: null,
    inW0bLease: true,
    kind: "w0b",
  });

  for (const s of seal.files)
    if (!files.has(s.path)) fail("SEAL_DRIFT", `${s.path}: historical evidence file missing`);
  if (baseline.length !== contract.preservedW0aCount)
    fail("W0A_PRESERVED_MISSING", `baseline has ${baseline.length} paths`);
  for (const r of baseline) if (!files.has(r.path)) fail("W0A_PRESERVED_MISSING", r.path);
  for (const o of recipeOutputs) if (!files.has(o)) fail("RECIPE_OUTPUT_MISSING", o);
  const wantAmended = [...contract.amendedPaths].sort().join("\n");
  if (amendedSeen.sort().join("\n") !== wantAmended)
    fail("AMENDED_PATH_SET", `observed ${amendedSeen.join(", ")}`);

  if (headBlobs) {
    const prettier = files.get(".prettierignore");
    const prettierPre = headBlobs[".prettierignore"];
    const appended = Buffer.from(contract.prettierignoreAppend.map((l) => `${l}\n`).join(""));
    if (prettier && !prettier.equals(Buffer.concat([prettierPre, appended])))
      fail("AMENDED_CONTENT", ".prettierignore is not preimage + exact four appended lines");
    const vite = files.get(viteConfig);
    if (vite) {
      const current = vite.toString("utf8");
      const preimage = headBlobs[viteConfig].toString("utf8");
      const list = [...(current.match(globIgnoresRule)?.[0] ?? "").matchAll(/"([^"]*)"/g)].map(
        (m) => m[1],
      );
      if (
        current.replace(globIgnoresRule, "globIgnores: []") !==
          preimage.replace(globIgnoresRule, "globIgnores: []") ||
        JSON.stringify(list) !== JSON.stringify(contract.globIgnores)
      )
        fail("AMENDED_CONTENT", `${viteConfig} differs beyond workbox.globIgnores`);
    }
  }

  if (existingManifest)
    for (const r of existingManifest.paths ?? [])
      if (
        r.path === SELF_PATH &&
        (r.integrityMode !== "EXTERNAL_COORDINATOR_SEAL" || r.bytes !== null || r.sha256 !== null)
      )
        fail("SELF_HASH", "candidate manifest must not claim a recursive self-hash");

  const count = (k) => rows.filter((r) => r.kind === k).length;
  return {
    ok: failures.length === 0,
    failures,
    rows,
    historicalExceptions,
    counts: {
      candidateTotal: rows.length,
      w0b: count("w0b"),
      w0bAmendment: count("w0b-amendment"),
      preservedW0a: count("preserved-w0a"),
      unauthorized: count("unauthorized"),
    },
  };
}

function pinned(pin) {
  const b = fs.readFileSync(pin.path);
  if (b.length !== pin.bytes || sha(b) !== pin.sha256) throw new Error(`pin mismatch: ${pin.path}`);
  return JSON.parse(b);
}
const git = (a) =>
  cp
    .execFileSync("git", a, { encoding: "buffer", maxBuffer: 1 << 28 })
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((p) => p.replaceAll("\\", "/"));
const gitText = (a) => cp.execFileSync("git", a, { encoding: "utf8" }).trim();

function gather() {
  const authority = pinned(AMENDMENT_AUTHORITY);
  const seal = pinned(HISTORICAL_SEAL);
  const [prettierMutation, viteMutation] = authority.allowedAmendmentMutations;
  const contract = {
    head: authority.head,
    branch: authority.branch,
    amendedPaths: authority.candidateContract.amendedLeasePaths,
    preservedW0aCount: authority.candidateContract.preservedW0aCount,
    prettierignoreAppend: prettierMutation.exactLines,
    globIgnores: [viteMutation.requiredExisting, viteMutation.exactAddition],
  };
  const staged = git(["diff", "--cached", "--name-only", "-z"]);
  const names = new Set([
    ...staged,
    ...git(["diff", "--name-only", "-z"]),
    ...git(["ls-files", "-o", "--exclude-standard", "-z"]),
    ...git([
      "ls-files",
      "-o",
      "-i",
      "--exclude-standard",
      "-z",
      "--",
      "docs/ux/evidence/W0b",
      "brand",
      "scripts/brand",
      "tests/brand",
    ]),
  ]);
  const files = new Map();
  for (const p of names) if (fs.existsSync(p)) files.set(p, fs.readFileSync(p));
  const headBlobs = Object.fromEntries(
    contract.amendedPaths.map((p) => [
      p,
      cp.execFileSync("git", ["show", `HEAD:${p}`], { maxBuffer: 1 << 26 }),
    ]),
  );
  return {
    authority,
    seal,
    ctx: {
      contract,
      head: gitText(["rev-parse", "HEAD"]),
      branch: gitText(["branch", "--show-current"]),
      staged,
      files,
      recipeOutputs: JSON.parse(fs.readFileSync("brand/derivatives.manifest.json")).outputs.map(
        (o) => o.path,
      ),
      seal,
      baseline: JSON.parse(fs.readFileSync(BASELINE_PATH)).paths,
      headBlobs,
      existingManifest: null,
    },
  };
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const { authority, ctx } = gather();
  let result = evaluateCandidate(ctx);
  const manifest = {
    schemaVersion: 2,
    wave: "W0b",
    head: ctx.head,
    branch: ctx.branch,
    stagedCount: ctx.staged.length,
    amendmentAuthority: { ...AMENDMENT_AUTHORITY, revision: authority.revision },
    historicalEvidenceSeal: HISTORICAL_SEAL,
    selfIntegrity: {
      path: SELF_PATH,
      mode: "EXTERNAL_COORDINATOR_SEAL",
      bytes: null,
      sha256: null,
    },
    ...result.counts,
    amendedPaths: ctx.contract.amendedPaths,
    historicalExceptions: result.historicalExceptions,
    recipeOutputsMissingFromCandidates: result.failures
      .filter((f) => f.code === "RECIPE_OUTPUT_MISSING")
      .map((f) => f.detail),
    hygieneViolations: result.failures
      .filter((f) => f.code === "HYGIENE_VIOLATION")
      .map((f) => f.detail),
    failures: result.failures,
    paths: result.rows,
  };
  if (checkOnly) {
    const written = JSON.parse(fs.readFileSync(SELF_PATH));
    const strip = (rows) => JSON.stringify(rows.filter((r) => r.path !== SELF_PATH));
    result = evaluateCandidate({ ...ctx, existingManifest: written });
    if (strip(written.paths) !== strip(manifest.paths))
      result.failures.push({ code: "MANIFEST_STALE", detail: "rows differ from current tree" });
  } else {
    // Written Prettier-stable so the manifest never needs a post-write rewrite.
    const prettier = await import("prettier");
    const options = { ...(await prettier.resolveConfig(SELF_PATH)), parser: "json" };
    fs.writeFileSync(SELF_PATH, await prettier.format(JSON.stringify(manifest), options));
    result = evaluateCandidate({
      ...ctx,
      existingManifest: JSON.parse(fs.readFileSync(SELF_PATH)),
    });
  }
  const ok = result.failures.length === 0;
  console.log(
    JSON.stringify({
      ok,
      mode: checkOnly ? "check" : "write",
      head: ctx.head,
      branch: ctx.branch,
      stagedCount: ctx.staged.length,
      ...result.counts,
      historicalExceptions: result.historicalExceptions.length,
      failures: result.failures,
    }),
  );
  process.exitCode = ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename))
  await main();
