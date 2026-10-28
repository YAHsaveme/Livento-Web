import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { outputs, officialRoots, sources, sha } from "./contract.mjs";

// Read-only enumeration of every Livento brand-asset reference across the four frozen repositories.
// Candidates come from `git ls-tree` / `git grep` at each repository's HEAD (tracked, committed bytes only).
// Every candidate is either classified as a Livento brand reference with owners, or classified as NOT a Livento
// brand reference by a named rule. A candidate matching neither blocks (unowned) - nothing is guessed.
const base = "D:/Livento Project/LIVENTO";
export const repositories = [
  { name: "Livento-Web", dir: ".", web: true },
  { name: "Livento-API", dir: `${base}/Livento-API` },
  { name: "livento-product-spec", dir: `${base}/livento-product-spec` },
  { name: "ai-livestream-commerce-vn", dir: `${base}/ai-livestream-commerce-vn` },
];
export const csvPath = "docs/ux/logo-references.csv";
export const columns = [
  "repo",
  "path",
  "line",
  "kind",
  "current_asset",
  "destination",
  "create_owner",
  "switch_owner",
  "delete_owner",
  "status",
  "evidence_rule",
];
export const ownerToken =
  /^(n\/a|n\/a-[a-z-]+|none-external-debt|convention-no-code-ref|per-reference-rows|W\d+[a-z]?(\+W\d+[a-z]?)*)$/;

const linePattern =
  "(?<![A-Za-z])[Ll]ogo(?!ut)|[a-z]Logo(?!ut)|LOGO|brandmark|favicon|apple-touch|apple-icon|opengraph-image|twitter-image|og-image|icon-(192|512|maskable|monochrome)|pwa/icon|livento-admin-brand|brand/official|Brand(Lockup)?\\.tsx|<Brand\\b|icon\\.(svg|png)";
const filePattern =
  /(?<![a-z])logo(?!ut)|brand|favicon|apple-touch|apple-icon|opengraph|twitter-image|og-image|(^|\/)icon[-.]|app-icon|\/pwa\/[^/]+\.(png|ico|svg|webp|jpe?g)$/i;
const git = (dir, ...args) =>
  execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 1 << 28 });

const leaseMap = JSON.parse(fs.readFileSync("docs/ux/lease-map.json"));
const lease = new Map(leaseMap.paths.map((p) => [p.path, p]));
// Ordered-chain / shared files: the plan names the one owner that handles brand references.
const chainOwner = {
  "apps/studio/vite.config.ts": "W2a",
  "apps/studio/src/features/platform-admin/PlatformAdminDashboard.tsx": "W7a",
  "apps/studio/src/features/platform-admin/livento-admin-brand.ts": "W7a",
  "apps/studio/src/features/platform-admin/livento-admin-brand.png": "W7a",
  "apps/site/proxy.ts": "W3a",
};
function switchOwnerFor(file) {
  if (chainOwner[file]) return chainOwner[file];
  const l = lease.get(file);
  if (l && l.owners.length && l.disposition !== "locked") return l.owners.join("+");
  return null;
}

const assetToken =
  /livento-admin-brand\.(png|ts)|livento-logo\.png|livento-logoAsset-\d\.svg|email\/logo\.png|pwa\/[\w-]+\.png|apple-icon\.png|icon\.(svg|png)|favicon[\w.-]*|opengraph-image[\w.-]*|twitter-image[\w.-]*|Brand(Lockup)?\.tsx|livento-tiktok-app-icon-1024\.png|liventoLogo|livento-loader-logo/;
function destinationFor(asset) {
  if (/livento-logo\.png|liventoLogo|livento-loader-logo/.test(asset))
    return "exact official SVG (asset-3 on light, asset-6 on dark)";
  if (/livento-admin-brand/.test(asset)) return "exact official SVG (asset-3 light, asset-6 dark)";
  if (/^Brand\.tsx$|Brand(Lockup)?\.tsx/.test(asset))
    return "BrandLockup rendering the exact official SVG";
  if (/email\/logo\.png/.test(asset))
    return "same path, bytes replaced in place by W0b (76x96, asset-3)";
  if (/pwa\//.test(asset))
    return "same path, bytes replaced in place by W0b (asset-3; asset-5 for monochrome)";
  if (/^icon\.svg$/.test(asset)) return "apps/site/app/icon.png + apple-icon.png (W0b derivatives)";
  if (/icon\.png|apple-icon\.png|favicon/.test(asset))
    return "W0b derivative path (unchanged name)";
  return "exact official SVG or W0b derivative, per the owning consumer wave";
}
const kindFor = (file, text) => {
  if (/\.(png|svg|ico|jpe?g|webp)$/i.test(file)) return "asset-file";
  if (/\.(md|log)$/.test(file)) return /\.log$/.test(file) ? "build-log-evidence" : "doc-prose";
  if (/(^|\/)tests?\/|\.test\./.test(file) || /tools\//.test(file)) return "test-or-tool-assertion";
  if (/vite\.config|index\.html|proxy\.ts/.test(file)) return "config-reference";
  if (/\.scss$/.test(file)) return "css-class";
  if (/^\s*import\b|\bfrom\s+["']/.test(text ?? "")) return "import";
  if (/<img|src=/.test(text ?? "")) return "markup-reference";
  return "source-reference";
};

// Ordered non-brand rules. Each is evidence-based and limited to path and/or text.
const notBrand = [
  [
    "third-party-logo-vendor-inventory",
    (r, f) => r.name === "Livento-API" && /^docs\/architecture\/source-reviews\//.test(f),
  ],
  [
    "third-party-heygen-fixture-text",
    (r, f, t) => r.name === "ai-livestream-commerce-vn" && /logo/i.test(t ?? f),
  ],
  [
    "tenant-profile-logo-field-customer-data",
    (r, f, t) =>
      r.name === "Livento-API" &&
      /logo_url|LogoURL|Mức tùy chỉnh logo|tùy chỉnh logo|logo, màu|Full branding: logo/.test(
        t ?? "",
      ) &&
      !/emailkit/.test(f),
  ],
  [
    "tenant-profile-brief-customer-data",
    (r, f) => r.name === "livento-product-spec" && /FINISH_M2_ACCOUNT_TENANT_BRIEF\.md$/.test(f),
  ],
  [
    "customer-branding-feature-copy",
    (r, f, t) => r.web && /PricingSection\.tsx$/.test(f) && /Logo, màu/.test(t),
  ],
  [
    "css-contrast-constant-name-not-asset",
    (r, f, t) => r.web && /platformAdminTheme\.test\.ts$/.test(f) && /logo cyan/.test(t),
  ],
  [
    "historical-review-prose-no-asset-path",
    (r, f) => r.web && /^docs\/reviews\/platform-admin-v3-codex-review\.md$/.test(f),
  ],
  [
    "brand-text-constants-not-an-image-asset",
    (r, f) => r.web && f === "packages/contracts/src/brand.ts",
  ],
  [
    "admin-token-contrast-test-not-an-image-asset",
    (r, f) => r.web && f === "apps/studio/tests/platformAdminBrand.test.ts",
  ],
  [
    "plan-catalog-branding-feature-copy",
    (r, f) => r.name === "Livento-API" && /^migrations\/000024_/.test(f),
  ],
];

function classify(repo, file, line, text, isFile, headFiles) {
  for (const [id, test] of notBrand) if (test(repo, file, text)) return { excluded: id };
  const asset =
    (text ?? file).match(assetToken)?.[0] ??
    (isFile ? path.posix.basename(file) : "logo-reference (asset not named on the line)");
  const row = {
    repo: repo.name,
    path: file,
    line: isFile ? 0 : line,
    kind: kindFor(file, text),
    current_asset: asset,
    destination: asset ? destinationFor(asset) : null,
    create_owner: null,
    switch_owner: null,
    delete_owner: "n/a",
    status: null,
    evidence_rule: null,
  };
  if (!repo.web) {
    // Non-Web repositories are read-only: Livento brand references go to the external-debt register, never edited.
    const livento =
      /emailkit|email\/logo\.png|livento-tiktok-app-icon|livento-logo|\/icon\.svg|preview_test/.test(
        `${file} ${text ?? ""}`,
      );
    if (!livento) return { unclassified: true, row };
    return {
      row: {
        ...row,
        destination: "unchanged (read-only external debt; Web W0b owns the served asset bytes)",
        create_owner: "none-external-debt",
        switch_owner: "none-external-debt",
        delete_owner: "none-external-debt",
        status: "EXTERNAL_DEBT_READONLY",
        evidence_rule: "non-web-read-only-external-debt",
      },
    };
  }
  const sw = switchOwnerFor(file);
  if (isFile) {
    const map = {
      "apps/site/app/icon.svg": [
        "W0b",
        "convention-no-code-ref",
        "W3a",
        "PLANNED_DELETE_W3A",
        "plan-13.1-A-row-4",
      ],
      "apps/site/components/Brand.tsx": [
        "W3b",
        "W3b",
        "W3b+W9a",
        "PLANNED_MOVE_W3B",
        "plan-13.1-A-row-2-and-R-MOVE",
      ],
      "apps/studio/src/site/components/Brand.tsx": [
        "W0b",
        "W2d",
        "n/a",
        "PLANNED_EDIT_IN_PLACE_W2D",
        "plan-13.1-A-row-12",
      ],
      "apps/studio/assets/livento-logo.png": [
        "W0b",
        "per-reference-rows",
        "W9a",
        "LEGACY_DELETE_W9A",
        "plan-13.1-digest-C-and-row-12",
      ],
      "apps/studio/src/features/platform-admin/livento-admin-brand.png": [
        "W0b",
        "W7a",
        "W9a",
        "LEGACY_DELETE_W9A",
        "plan-13.1-A-row-13",
      ],
      "apps/studio/src/features/platform-admin/livento-admin-brand.ts": [
        "W0b",
        "W7a",
        "n/a",
        "PLANNED_EDIT_IN_PLACE_W7A",
        "plan-13.1-A-row-13",
      ],
    }[file];
    if (map)
      return {
        row: {
          ...row,
          create_owner: map[0],
          switch_owner: map[1],
          delete_owner: map[2],
          status: map[3],
          evidence_rule: map[4],
        },
      };
    if (/^apps\/studio\/public\/(pwa\/|email\/)/.test(file))
      return {
        row: {
          ...row,
          create_owner: "W0b",
          switch_owner: /email/.test(file) ? "n/a-api-template-external" : "W2a",
          delete_owner: "n/a",
          status: "W0B_REPLACED_IN_PLACE",
          evidence_rule: "plan-13.1-A-rows-6-8",
        },
      };
    return { unclassified: true, row };
  }
  // Line reference inside a Web file.
  if (/^apps\/studio\/public\//.test(file)) return { unclassified: true, row };
  if (sw)
    return {
      row: {
        ...row,
        create_owner:
          /Brand\.tsx$/.test(file) && /site\/components/.test(file)
            ? "W0b"
            : /apps\/site\/components\/Brand\.tsx$/.test(file)
              ? "W3b"
              : "W0b",
        switch_owner: sw,
        status: "PLANNED_SWITCH",
        evidence_rule: chainOwner[file]
          ? "plan-owner-for-ordered-chain-file"
          : "lease-map-owned-path",
      },
    };
  if (/^apps\/studio\/tools\/validate-pwa\.cjs$/.test(file))
    return {
      row: {
        ...row,
        create_owner: "W0b",
        switch_owner: "n/a-paths-and-dimensions-unchanged",
        status: "LOCKED_NO_CHANGE_REQUIRED",
        evidence_rule: "locked-file-asserts-unchanged-path-and-dimensions",
      },
    };
  return { unclassified: true, row };
}

export function enumerate() {
  const rows = [],
    excluded = {},
    unclassified = [],
    commits = {};
  for (const repo of repositories) {
    commits[repo.name] = git(repo.dir, "rev-parse", "HEAD").trim();
    const headFiles = new Set(
      git(repo.dir, "ls-tree", "-r", "--name-only", "HEAD").split("\n").filter(Boolean),
    );
    const take = (c) => {
      if (c.excluded) {
        excluded[repo.name] ??= {};
        excluded[repo.name][c.excluded] = (excluded[repo.name][c.excluded] ?? 0) + 1;
      } else if (c.unclassified) unclassified.push(`${c.row.repo}:${c.row.path}:${c.row.line}`);
      else rows.push(c.row);
    };
    const r = { ...repo };
    for (const f of headFiles)
      if (filePattern.test(f)) take(classify(r, f, 0, null, true, headFiles));
    let out = "";
    try {
      out = git(repo.dir, "grep", "-I", "-n", "-P", linePattern, "HEAD");
    } catch (e) {
      if (e.status !== 1) throw e;
    }
    for (const l of out.split("\n").filter(Boolean)) {
      const m = l.match(/^HEAD:(.+?):(\d+):(.*)$/s);
      take(classify(r, m[1], +m[2], m[3], false, headFiles));
    }
    // Files that are both a file candidate and a line candidate are kept as separate (file, line) rows.
    if (!repo.web) continue;
  }
  // Web assets created or replaced by W0b itself (official copies and derivative outputs).
  const web = repositories[0];
  const headWeb = new Set(
    git(".", "ls-tree", "-r", "--name-only", "HEAD").split("\n").filter(Boolean),
  );
  for (const s of sources)
    for (const dir of officialRoots)
      rows.push({
        repo: web.name,
        path: `${dir}/${s.name}`,
        line: 0,
        kind: "official-copy",
        current_asset: s.name,
        destination: `${dir}/${s.name} (byte-identical official SVG, sha256 ${s.sha256})`,
        create_owner: "W0b",
        switch_owner: "per-reference-rows",
        delete_owner: "n/a",
        status: "W0B_CREATED",
        evidence_rule: "plan-13.1-A-row-1",
      });
  for (const o of outputs) {
    const exists = headWeb.has(o.path);
    const switchOwner = o.path.startsWith("apps/site/app/")
      ? /alt\.txt$|opengraph|twitter/.test(o.path)
        ? "W3a"
        : "convention-no-code-ref"
      : /email/.test(o.path)
        ? "n/a-api-template-external"
        : "W2a";
    rows.push({
      repo: web.name,
      path: o.path,
      line: 0,
      kind: "derivative-output",
      current_asset: o.source ? `livento-logoAsset-${o.source.slice(1)}.svg` : "generated",
      destination: `${o.path} (W0b deterministic output, sha256 ${o.sha256})`,
      create_owner: "W0b",
      switch_owner: switchOwner,
      delete_owner: "n/a",
      status: exists ? "W0B_REPLACED_IN_PLACE" : "W0B_CREATED",
      evidence_rule: "frozen-generation-recipe",
    });
  }
  const order = repositories.map((r) => r.name);
  const key = (r) => `${r.repo}|${r.path}|${r.line}`;
  const seen = new Map();
  for (const r of rows) {
    const k = key(r);
    if (seen.has(k)) {
      // a file reached by both the file rule and a W0b output row keeps the W0b row
      if (r.kind === "derivative-output" || r.kind === "official-copy") seen.set(k, r);
    } else seen.set(k, r);
  }
  const unique = [...seen.values()].sort(
    (a, b) =>
      order.indexOf(a.repo) - order.indexOf(b.repo) ||
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
      a.line - b.line,
  );
  return { rows: unique, excluded, unclassified, commits };
}

const esc = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
export const toCsv = (rows) =>
  [columns.join(","), ...rows.map((r) => columns.map((c) => esc(r[c])).join(","))].join("\n") +
  "\n";
export function parseCsv(text) {
  const recs = [];
  let cur = [],
    f = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        f += '"';
        i++;
      } else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      cur.push(f);
      f = "";
    } else if (c === "\n") {
      cur.push(f);
      recs.push(cur);
      cur = [];
      f = "";
    } else f += c;
  }
  const [head, ...body] = recs;
  return body.map((b) => Object.fromEntries(head.map((h, i) => [h, b[i]])));
}

export function verifyInventory() {
  const { rows: expected, unclassified, commits } = enumerate();
  const actual = parseCsv(fs.readFileSync(csvPath, "utf8"));
  const key = (r) => `${r.repo}|${r.path}|${r.line}`;
  const a = new Map(actual.map((r) => [key(r), r])),
    e = new Map(expected.map((r) => [key(r), r]));
  const missing = [...e.keys()].filter((k) => !a.has(k)).length;
  const extra = [...a.keys()].filter((k) => !e.has(k)).length;
  const bad = actual.filter(
    (r) =>
      ["create_owner", "switch_owner", "delete_owner"].some((c) => !ownerToken.test(r[c] ?? "")) ||
      !r.status ||
      !r.destination,
  );
  const drift = [...e.entries()].filter(
    ([k, r]) => a.has(k) && columns.some((c) => String(r[c] ?? "") !== (a.get(k)[c] ?? "")),
  ).length;
  return {
    rows: actual.length,
    unowned: bad.length + unclassified.length,
    unclassified: unclassified.length,
    missing,
    extra,
    drift,
    repositories: Object.keys(commits).length,
    commits,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const { rows, excluded, unclassified, commits } = enumerate();
  if (process.argv.includes("--write")) {
    if (unclassified.length) {
      console.error("BLOCKED_W0B unowned/unclassified references:\n" + unclassified.join("\n"));
      process.exit(2);
    }
    fs.writeFileSync(csvPath, toCsv(rows));
    fs.mkdirSync("docs/ux/evidence/W0b", { recursive: true });
    const csvBytes = fs.readFileSync(csvPath);
    fs.writeFileSync(
      "docs/ux/evidence/W0b/references-enumeration.json",
      JSON.stringify(
        {
          method:
            "git ls-tree + git grep -P at each repository HEAD (read-only); Web untracked W0a/W0b files are not source references",
          linePattern,
          filePattern: filePattern.source,
          commits,
          rows: rows.length,
          csvSha256: sha(csvBytes),
          csvBytes: csvBytes.length,
          byRepo: Object.fromEntries(
            repositories.map((r) => [r.name, rows.filter((x) => x.repo === r.name).length]),
          ),
          excludedAsNotLiventoBrand: excluded,
          unclassified: unclassified.length,
        },
        null,
        2,
      ) + "\n",
    );
  }
  console.log(JSON.stringify({ rows: rows.length, unclassified, excluded, commits }, null, 1));
  if (!process.argv.includes("--write")) console.log(JSON.stringify(verifyInventory()));
}
