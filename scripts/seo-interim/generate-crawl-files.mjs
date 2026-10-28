import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createOriginResolvers } from "../../packages/contracts/src/origins.ts";
import {
  assertServingInvariants,
  servingPolicy,
} from "../../packages/contracts/src/servingPolicy.ts";

const publicDirectory = new URL("../../apps/studio/public/", import.meta.url);
const escapeXml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

export function crawlFiles(origin) {
  // H1 is open. The caller supplies the interim app origin; no hostname default.
  const { resolveAppUrl } = createOriginResolvers({ appOrigin: origin, publicOrigin: origin });
  const absolute = (pathname) => new URL(resolveAppUrl(pathname), origin).href;
  assertServingInvariants();
  const routes = servingPolicy.filter(
    (entry) =>
      entry.source !== "proposed" &&
      ["public", "legal"].includes(entry.kind) &&
      entry.exposure === "public-indexable" &&
      ["app", "both"].includes(entry.hostInterim) &&
      entry.status === 200 &&
      entry.sitemap &&
      entry.canonical !== null &&
      !/noindex/.test(`${entry.robotsMeta} ${entry.xRobotsTag}`),
  );
  const pathFor = (id) => {
    const entry = servingPolicy.find((entry) => entry.id === id);
    assert.equal(typeof entry?.match, "string", `Expected a literal serving path for ${id}`);
    return entry.match;
  };
  // SP-23: other private families must remain crawlable to expose their noindex headers.
  const disallow = [
    "/api/",
    pathFor("standalone:studioLayout"),
    pathFor("tikTokOAuthCallback").replace(/[^/]+$/, ""),
    pathFor("platformOAuthCallback").replace(/[^/]+$/, ""),
  ];
  return {
    "robots.txt": [
      "User-agent: *",
      ...disallow.map((pathname) => `Disallow: ${pathname}`),
      `Sitemap: ${absolute("/sitemap.xml")}`,
      "",
    ].join("\n"),
    "sitemap.xml": [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...routes.map((entry) => `  <url><loc>${escapeXml(absolute(entry.canonical))}</loc></url>`),
      "</urlset>",
      "",
    ].join("\n"),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const options = args.filter((arg) => arg !== "--check");
  assert(
    options.length === 2 &&
      options[0] === "--origin" &&
      args.filter((a) => a === "--check").length <= 1,
    "Usage: node scripts/seo-interim/generate-crawl-files.mjs --origin <interim-app-origin> [--check]",
  );
  const files = crawlFiles(options[1]);
  for (const [name, content] of Object.entries(files)) {
    const output = new URL(name, publicDirectory);
    if (check) assert.equal(fs.readFileSync(output, "utf8"), content, `Generated drift: ${name}`);
    else fs.writeFileSync(output, content);
    console.log(`${check ? "CHECK" : "GENERATED"} ${fileURLToPath(output)}`);
  }
}
