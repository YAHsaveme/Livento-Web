import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createOriginResolvers } from "../../packages/contracts/src/origins.ts";
import {
  assertServingInvariants,
  viteHeaderClasses,
} from "../../packages/contracts/src/servingPolicy.ts";
import { checkGeneratedConfigs, generatedConfigs } from "./generate-serving-configs.mjs";
import {
  indexableNotInSitemap,
  privateCases,
  publicPaths,
  trailingSlashPaths,
} from "./policy-cases.mjs";
import { crawlFiles } from "../seo-interim/generate-crawl-files.mjs";

test("private routes receive noindex, transactional cache protection and callback referrer protection", () => {
  assertServingInvariants();
  const classes = viteHeaderClasses();
  const headers = (pathname) => {
    const matches = classes.filter((c) => new RegExp(`^(?:${c.pattern})$`).test(pathname));
    assert.equal(matches.length, 1, pathname);
    return matches[0].headers;
  };
  for (const row of privateCases)
    for (const pathname of row.paths) {
      const actual = headers(pathname);
      assert.equal(actual["X-Robots-Tag"], row.robots, pathname);
      if (row.cache) assert.equal(actual["Cache-Control"], row.cache, pathname);
      if (row.referrer) assert.equal(actual["Referrer-Policy"], row.referrer, pathname);
    }
  for (const pathname of [...publicPaths, ...indexableNotInSitemap, ...trailingSlashPaths])
    assert.equal(headers(pathname)["X-Robots-Tag"], undefined);
});

test("generated Vercel and nginx policies are current without rewriting routing or CSP mode", () => {
  assert.deepEqual(checkGeneratedConfigs(), []);
  for (const item of generatedConfigs().filter((c) => c.path.endsWith(".json"))) {
    const actual = JSON.parse(readFileSync(new URL(`../../${item.path}`, import.meta.url)));
    const generated = JSON.parse(item.content);
    assert.deepEqual(generated.rewrites, actual.rewrites);
    assert.equal(generated.cleanUrls, actual.cleanUrls);
    assert.ok(
      generated.headers.every((entry) =>
        entry.headers.some((h) => h.key === "Content-Security-Policy"),
      ),
    );
  }
  const nginx = generatedConfigs().find((c) => c.path.endsWith(".conf")).content;
  assert.match(nginx, /Content-Security-Policy-Report-Only/);
  assert.match(nginx, /access_log off/);
  assert.match(nginx, /proxy_pass http:\/\/nginx:8080\/api\//);
});

test("origin injection rejects credentials, remote return paths and returnTo bypasses", () => {
  for (const appOrigin of [
    "https://a.invalid/path",
    "https://user:pass@a.invalid",
    "file:///tmp",
  ]) {
    assert.throws(() => createOriginResolvers({ appOrigin, publicOrigin: "https://a.invalid" }));
  }
  const urls = createOriginResolvers({
    appOrigin: "https://app.example",
    publicOrigin: "https://www.example",
  });
  assert.equal(urls.resolvePublicUrl("/"), "https://www.example/");
  assert.equal(
    urls.resolveAppUrl("/studio", { returnTo: "/studio?project=x" }),
    "https://app.example/studio?returnTo=%2Fstudio%3Fproject%3Dx",
  );
  assert.throws(() => urls.resolveAppUrl("//evil.example"));
  assert.throws(() => urls.resolveAppUrl("/studio", { returnTo: "https://evil.example" }));
  assert.throws(() => urls.resolveAppUrl("/studio", { query: { returnTo: "//evil.example" } }));
});

test("crawl output requires an explicit origin and excludes private and unimplemented pages", () => {
  assert.throws(() => crawlFiles(undefined));
  const files = crawlFiles("https://public.example");
  assert.match(files["robots.txt"], /Sitemap: https:\/\/public.example\/sitemap.xml/);
  for (const pathname of publicPaths)
    assert.ok(files["sitemap.xml"].includes(`https://public.example${pathname}<`));
  assert.doesNotMatch(files["sitemap.xml"], /studio|thanh-toan|dang-nhap|bang-gia|cach-hoat-dong/);
  assert.doesNotMatch(files["robots.txt"], /Disallow: \/(?:studio|dang-nhap)(?:\/|\n)/);
});
