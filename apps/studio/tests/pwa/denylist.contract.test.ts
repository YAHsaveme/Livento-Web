import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { servingPolicy } from "../../../../packages/contracts/src/servingPolicy.ts";

// Reuse Site's compiler API, as scripts/ux/lib/semantics.mjs does. Studio's
// native compiler package does not expose the same AST API.
const require = createRequire(new URL("../../../site/package.json", import.meta.url));
const ts = require("typescript");
const source = readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("vite.config.ts", source, ts.ScriptTarget.Latest, true);
const properties: any[] = [];
function visit(node: any) {
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === "navigateFallbackDenylist")
    properties.push(node);
  ts.forEachChild(node, visit);
}
visit(ast);
assert.equal(properties.length, 1, "Exactly one denylist property must exist");
assert(ts.isArrayLiteralExpression(properties[0].initializer), "Use static regex literals");
const actual: RegExp[] = properties[0].initializer.elements.map((node: any) => {
  assert(ts.isRegularExpressionLiteral(node), "Every denylist entry must be a regex literal");
  const literal = node.getText(ast);
  const end = literal.lastIndexOf("/");
  return new RegExp(literal.slice(1, end), literal.slice(end + 1));
});

// Master-plan §14.4 preserves these four byte-for-byte; W2s adds only the
// auth/transactional navigation and crawl-file families named by that section.
const baseline = [/^\/api\//, /^\/healthz$/, /^\/legal\//, /^\/avatars\//];
const disabled = servingPolicy.filter((entry) => entry.swNavigateFallback === false);
const navigationRows = disabled.filter(
  (entry) =>
    ["auth", "transactional"].includes(entry.kind) || entry.testId === "SP-22a/SP-23/SP-24",
);
const rawFamilies = navigationRows.map((entry) => {
  assert.equal(typeof entry.match, "string", `Review new nonliteral navigation row: ${entry.id}`);
  const pathname = entry.match as string;
  // OAuth callbacks reserve their parent family; checkout's result is reduced
  // under checkout below. Paths always come from the accepted policy.
  return entry.referrerPolicy === "no-referrer"
    ? pathname.slice(0, pathname.lastIndexOf("/"))
    : pathname;
});
const families = [...new Set(rawFamilies)].filter(
  (family, _, all) => !all.some((parent) => family.startsWith(`${parent}/`)),
);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Workbox NavigationRoute matches pathname + search (installed source, line 85).
// Include '?' at the boundary so /dang-nhap?returnTo=... cannot use the shell.
const expected = [
  ...baseline,
  ...families.map((family) => new RegExp(`^${escape(family)}(?:/|\\?|$)`)),
];
const key = (pattern: RegExp) => pattern.toString();
const matches = (pathnameAndSearch: string) =>
  actual.some((pattern) => pattern.test(pathnameAndSearch));

test("policy inventory has no silently omitted fallback-disabled rows", (t) => {
  const remaining = disabled.filter((entry) => !navigationRows.includes(entry));
  // Explicit disposition of the rest of the policy. These are not new W2s
  // navigation families under §14.4. In particular unknown:app must never be
  // copied as a catch-all: /studio and /van-hanh-ai require fallback (P5).
  const dispositions = {
    "static:legal:privacy": "existing /legal/ baseline",
    "static:legal:terms": "existing /legal/ baseline",
    "static:legal:data-deletion": "existing /legal/ baseline",
    "static:legal:deletion": "existing /legal/ baseline",
    "recorded:existingInfrastructure": "baseline preserves API/health/avatar; assets unchanged",
    platformAdmin: "outside §14.4 W2s family list",
    "standalone:studioLayout": "standalone renderer; outside W2s family list",
    product: "gated public route; outside W2s family list",
    kolMarketplace: "gated public route; outside W2s family list",
    download: "public noindex route; outside W2s family list",
    "proposed:guide": "proposed route; outside W2s family list",
    "asset:official": "asset serving/precache policy; outside W2s family list",
    "asset:derived": "asset serving/precache policy; outside W2s family list",
    "asset:emailLogo": "asset serving/precache policy; outside W2s family list",
    "asset:pwa": "asset serving/precache policy; outside W2s family list",
    "asset:favicon": "asset serving/precache policy; outside W2s family list",
    "generated:/sw.js": "SW resource; outside W2s navigation family list",
    "generated:/manifest.webmanifest": "manifest resource; outside W2s family list",
    "unknown:app": "soft-404 catch-all; never a blanket navigation denial",
  };
  assert.deepEqual(new Set(remaining.map((entry) => entry.id)), new Set(Object.keys(dispositions)));
  assert(navigationRows.length > 0);
  t.diagnostic(
    JSON.stringify({
      disabledRows: disabled.length,
      navigationRows: navigationRows.map((row) => ({ id: row.id, match: row.match })),
      families,
      dispositions,
    }),
  );
});

test("denylist SET EQUALITY equals preserved baseline plus policy navigation families", (t) => {
  const actualSet = new Set(actual.map(key));
  const expectedSet = new Set(expected.map(key));
  t.diagnostic(
    JSON.stringify({
      actualCount: actual.length,
      expectedCount: expected.length,
      actual: [...actualSet],
      expected: [...expectedSet],
      missing: [...expectedSet].filter((item) => !actualSet.has(item)),
      extra: [...actualSet].filter((item) => !expectedSet.has(item)),
    }),
  );
  assert.equal(actualSet.size, actual.length, "Duplicate patterns are forbidden");
  assert.deepEqual(actualSet, expectedSet, "Missing or extra navigation families");
});

test("baseline four regexes remain exact and match their original cases", (t) => {
  assert.deepEqual(actual.slice(0, baseline.length).map(key), baseline.map(key));
  const cases = [
    "/api/v1/auth",
    "/healthz",
    "/legal/privacy.html",
    "/legal/deletion.html",
    "/avatars/nhat-anh.jpg",
  ];
  for (const pathname of cases) assert(matches(pathname), `Expected baseline match: ${pathname}`);
  t.diagnostic(JSON.stringify({ match: cases }));
});

test("every policy navigation row, descendant, OAuth parent and query matches", (t) => {
  const cases = [
    ...new Set([
      ...navigationRows.map((entry) => entry.match as string),
      ...families.flatMap((family) => [
        family,
        `${family}/`,
        `${family}/contract-child`,
        `${family}?returnTo=%2Fstudio`,
        `${family}/contract-child?state=synthetic`,
      ]),
      "/thanh-toan/ket-qua",
      "/thanh-toan/ket-qua/contract-child?order=synthetic",
      "/tiktok/oauth/callback?code=synthetic",
      "/platforms/oauth/callback?state=synthetic",
    ]),
  ];
  const missing = cases.filter((pathname) => !matches(pathname));
  t.diagnostic(JSON.stringify({ matchCount: cases.length, match: cases, missing }));
  assert.deepEqual(missing, [], "Private-family navigations must not use the shell");
});

test("public/app routes and boundary lookalikes do not match any pattern", (t) => {
  const publicAndApp = servingPolicy
    .filter((entry) => entry.swNavigateFallback && typeof entry.match === "string")
    .map((entry) => entry.match as string);
  const cases = [
    ...new Set([
      ...publicAndApp.flatMap((pathname) => [pathname, `${pathname}?source=contract`]),
      "/studio",
      "/studio/du-an",
      "/studio/du-an?tab=live",
      "/van-hanh-ai/overview",
      "/san-pham",
      "/kol-ai",
      "/tai-ung-dung",
      "/quan-tri-he-thong",
      "/studio-layout.html",
      "/tiktok",
      "/tiktok/oauth-guide",
      "/platforms",
      "/platforms/oauth-guide",
      "/api",
      "/apiary/x",
      "/healthz/status",
      "/healthz-ready",
      "/legal",
      "/legal-guide/x",
      "/avatars",
      "/avatars-guide/x",
      "/robotsXtxt",
      "/sitemapXxml",
      "/robots.txt.bak",
      "/sitemap.xml.bak",
      ...families.flatMap((family) => [`${family}-guide`, `${family}x`, `/tro-giup${family}`]),
    ]),
  ];
  const overmatched = cases.filter(matches);
  t.diagnostic(JSON.stringify({ noMatchCount: cases.length, noMatch: cases, overmatched }));
  assert.deepEqual(overmatched, [], "No pattern may overmatch public/app routes or lookalikes");
});

test("the Studio service worker never answers / (served by the Next.js marketing site)", () => {
  assert.match(source, /directoryIndex:\s*null/);
  const allow = source.match(/navigateFallbackAllowlist:\s*\[(\/.*\/)\]/);
  assert(allow, "navigateFallbackAllowlist must be a static regex literal");
  const pattern = new RegExp(allow[1].slice(1, allow[1].lastIndexOf("/")));
  assert.equal(pattern.test("/"), false);
  assert.equal(pattern.test("/?utm=x"), false);
  for (const route of ["/studio", "/san-pham", "/lien-he", "/kol-ai"]) {
    assert.equal(pattern.test(route), true, route);
  }
});
