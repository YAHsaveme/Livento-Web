import fs from "node:fs";
import cp from "node:child_process";
import crypto from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";

// W0b v8.2 bounded amendment tests. Read-only: Git is queried only through `git show HEAD:<path>`;
// candidate controls use injected fixtures and never touch refs or the index.
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const headBlob = (p) => cp.execFileSync("git", ["show", `HEAD:${p}`], { maxBuffer: 1 << 26 });
const viteConfig = "apps/studio/vite.config.ts";
const globIgnoresRule = /globIgnores:\s*\[[^\]]*\]/;
const requiredGlobIgnores = ["pwa/*.png", "brand/official/*.svg"];
const requiredPrettierLines = [
  "docs/ux/evidence/W0b/red-command.json",
  "docs/ux/evidence/W0b/install-lock.json",
  "docs/ux/evidence/W0b/install-lock-retry.json",
  "docs/ux/evidence/W0b/install-ci.json",
];

test("PWA exclusion contract: globIgnores is exactly the existing exclusion plus brand/official/*.svg", () => {
  const current = fs.readFileSync(viteConfig, "utf8");
  const preimage = headBlob(viteConfig).toString("utf8");
  const match = current.match(globIgnoresRule);
  assert.ok(match, "workbox.globIgnores property present");
  const list = [...match[0].matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(list, requiredGlobIgnores, "globIgnores contents and order");
  assert.equal(
    current.replace(globIgnoresRule, "globIgnores: []"),
    preimage.replace(globIgnoresRule, "globIgnores: []"),
    "no byte outside the globIgnores property may change",
  );
  assert.match(
    current,
    /globPatterns: \["\*\*\/\*\.\{js,css,html,svg,png,webp,jpg,jpeg,woff2\}"\]/,
  );
});

test(".prettierignore is append-only with exactly the four literal historical-evidence lines", () => {
  const current = fs.readFileSync(".prettierignore");
  const preimage = headBlob(".prettierignore");
  const appended = Buffer.from(requiredPrettierLines.map((l) => `${l}\n`).join(""));
  assert.deepEqual(current, Buffer.concat([preimage, appended]));
  assert.ok(
    !current.toString("utf8").includes("*", preimage.length),
    "no wildcard in appended lines",
  );
});

let candidates = {};
let importError = null;
try {
  candidates = await import("../../scripts/brand/candidates.mjs");
} catch (error) {
  importError = error;
}
const requireVerifier = () => {
  assert.equal(importError, null, "candidate verifier must import cleanly");
  assert.equal(
    typeof candidates.evaluateCandidate,
    "function",
    "candidate verifier must expose an injectable fail-closed evaluateCandidate()",
  );
};

const HEAD = "a".repeat(40);
const BRANCH = "uiux/fixture";
const bom = Buffer.from([0xef, 0xbb, 0xbf]);
const sealBytes = {
  json: Buffer.concat([bom, Buffer.from('{"historical":true}\n')]),
  raw: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("historical raw\n", "utf16le")]),
};
const sealEntry = (path, b, encodingClass) => ({
  path,
  bytes: b.length,
  sha256: sha(b),
  encodingClass,
  immutableHistoricalEvidence: true,
});
const vitePre = 'export default { workbox: { globIgnores: ["pwa/*.png"], x: 1 } };\n';
const vitePost =
  'export default { workbox: { globIgnores: ["pwa/*.png", "brand/official/*.svg"], x: 1 } };\n';
const prettierPre = Buffer.from("**/dist/\n");

function fixture(mutate = () => {}) {
  const files = new Map([
    ["docs/ux/evidence/W0b/h-meta.json", sealBytes.json],
    ["docs/ux/evidence/W0b/h-raw.raw.txt", sealBytes.raw],
    ["scripts/brand/ok.mjs", Buffer.from("export {};\n")],
    ["apps/studio/public/favicon.ico", Buffer.from([0, 0, 1, 0])],
    ["docs/ux/accepted.md", Buffer.from("accepted\n")],
    [
      ".prettierignore",
      Buffer.concat([prettierPre, Buffer.from(requiredPrettierLines.join("\n") + "\n")]),
    ],
    [viteConfig, Buffer.from(vitePost)],
  ]);
  const ctx = {
    contract: {
      head: HEAD,
      branch: BRANCH,
      amendedPaths: [".prettierignore", viteConfig],
      preservedW0aCount: 1,
      prettierignoreAppend: requiredPrettierLines,
      globIgnores: requiredGlobIgnores,
    },
    head: HEAD,
    branch: BRANCH,
    staged: [],
    files,
    recipeOutputs: ["apps/studio/public/favicon.ico"],
    seal: {
      files: [
        sealEntry("docs/ux/evidence/W0b/h-meta.json", sealBytes.json, "UTF-8-BOM"),
        sealEntry("docs/ux/evidence/W0b/h-raw.raw.txt", sealBytes.raw, "UTF-16LE-BOM"),
      ],
    },
    baseline: [{ path: "docs/ux/accepted.md", bytes: 9, sha256: sha(Buffer.from("accepted\n")) }],
    headBlobs: { ".prettierignore": prettierPre, [viteConfig]: Buffer.from(vitePre) },
    existingManifest: null,
  };
  mutate(ctx);
  return ctx;
}
const codes = (result) => result.failures.map((f) => f.code);

test("candidate verifier positive control accepts a fully conforming fixture", () => {
  requireVerifier();
  const result = candidates.evaluateCandidate(fixture());
  assert.deepEqual(result.failures, []);
  assert.equal(result.ok, true);
  assert.equal(result.historicalExceptions.length, 2);
  const self = result.rows.find((r) => r.path === candidates.SELF_PATH);
  assert.equal(self.integrityMode, "EXTERNAL_COORDINATOR_SEAL");
  assert.equal(self.bytes, null);
  assert.equal(self.sha256, null);
  for (const r of result.rows.filter((r) => r.path !== candidates.SELF_PATH)) {
    assert.equal(r.integrityMode, "BYTES_SHA256", r.path);
    assert.equal(typeof r.sha256, "string", r.path);
  }
});

const controls = {
  "historical seal drift (bytes)": [
    (c) =>
      c.files.set(
        "docs/ux/evidence/W0b/h-meta.json",
        Buffer.concat([sealBytes.json, Buffer.from(" ")]),
      ),
    "SEAL_DRIFT",
  ],
  "historical seal drift (encoding class)": [
    (c) => (c.seal.files[0].encodingClass = "UTF-8"),
    "SEAL_DRIFT",
  ],
  "historical seal file missing": [
    (c) => c.files.delete("docs/ux/evidence/W0b/h-raw.raw.txt"),
    "SEAL_DRIFT",
  ],
  "unexplained hygiene violation": [
    (c) => c.files.set("scripts/brand/bad.mjs", Buffer.from("const a = 1; \n")),
    "HYGIENE_VIOLATION",
  ],
  "non-seal BOM file is not exempt": [
    (c) => c.files.set("scripts/brand/bom.mjs", Buffer.concat([bom, Buffer.from("export {};\n")])),
    "HYGIENE_VIOLATION",
  ],
  "missing recipe output": [
    (c) => c.recipeOutputs.push("apps/studio/public/favicon-16.png"),
    "RECIPE_OUTPUT_MISSING",
  ],
  "unauthorized path": [
    (c) => c.files.set("apps/studio/src/app.tsx", Buffer.from("x")),
    "UNAUTHORIZED_PATH",
  ],
  "staged-file state": [(c) => c.staged.push("scripts/brand/ok.mjs"), "STAGED_STATE"],
  "HEAD drift": [(c) => (c.head = "b".repeat(40)), "HEAD_DRIFT"],
  "branch drift": [(c) => (c.branch = "main"), "BRANCH_DRIFT"],
  "wrong amended-path set (missing)": [(c) => c.files.delete(viteConfig), "AMENDED_PATH_SET"],
  "wrong amended content": [
    (c) => c.files.set(viteConfig, Buffer.from(vitePost.replace("x: 1", "x: 2"))),
    "AMENDED_CONTENT",
  ],
  "accepted W0a path drift": [
    (c) => c.files.set("docs/ux/accepted.md", Buffer.from("changed\n")),
    "W0A_PRESERVED_DRIFT",
  ],
  "accepted W0a path missing": [
    (c) => c.files.delete("docs/ux/accepted.md"),
    "W0A_PRESERVED_MISSING",
  ],
  "recursive self-hash": [
    (c) =>
      (c.existingManifest = {
        paths: [
          {
            path: candidates.SELF_PATH,
            integrityMode: "BYTES_SHA256",
            bytes: 10,
            sha256: "f".repeat(64),
          },
        ],
      }),
    "SELF_HASH",
  ],
};
for (const [name, [mutate, code]] of Object.entries(controls)) {
  test(`candidate verifier fails closed: ${name}`, () => {
    requireVerifier();
    const result = candidates.evaluateCandidate(fixture(mutate));
    assert.equal(result.ok, false, "must reject");
    assert.ok(codes(result).includes(code), `expected ${code}, got ${codes(result).join(",")}`);
  });
}

test("candidate verifier fails closed: unauthorized extra amended-surface path", () => {
  requireVerifier();
  const result = candidates.evaluateCandidate(
    fixture((c) => c.files.set("apps/studio/package.json", Buffer.from("{}"))),
  );
  assert.equal(result.ok, false);
  assert.ok(codes(result).includes("UNAUTHORIZED_PATH"));
});
