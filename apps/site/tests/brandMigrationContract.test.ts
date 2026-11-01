import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const repositoryRoot = path.resolve(process.cwd(), "../..");
const productionRoots = [
  "apps/site/app",
  "apps/site/components",
  "apps/studio/src",
  "packages/contracts/styles",
];
const sourceExtensions = new Set([".css", ".html", ".js", ".jsx", ".mjs", ".scss", ".ts", ".tsx"]);
const bannedBrandAssets =
  /livento-logoAsset-(?:1|2|4|5|6)\.svg|(?:assets\/)?livento-logo\.png|livento-admin-brand\.png/i;
const bannedLegacyColors = /#(?:5ce1e6|050b17|071a33|a9bdd4)\b/i;
const asset3Sha256 = "a18406c370a7b51fa9bfad26c1e647faa785ac1938d559ab89da969035e7811a";

function filesBelow(relativeRoot: string): string[] {
  const absoluteRoot = path.join(repositoryRoot, relativeRoot);
  return readdirSync(absoluteRoot).flatMap((entry) => {
    const target = path.join(absoluteRoot, entry);
    if (statSync(target).isDirectory()) return filesBelow(path.relative(repositoryRoot, target));
    return sourceExtensions.has(path.extname(target)) ? [target] : [];
  });
}

function productionSources() {
  return productionRoots.flatMap(filesBelow).map((file) => ({
    file: path.relative(repositoryRoot, file).replaceAll("\\", "/"),
    source: readFileSync(file, "utf8"),
  }));
}

describe("LIVENTO customer-facing brand migration", () => {
  it("uses only Asset 3 in production source", () => {
    const violations = productionSources()
      .filter(({ source }) => bannedBrandAssets.test(source))
      .map(({ file }) => file);
    assert.deepEqual(violations, []);
  });

  it("removes the legacy cyan and black palette from production surfaces", () => {
    const violations = productionSources()
      .filter(({ source }) => bannedLegacyColors.test(source))
      .map(({ file }) => file);
    assert.deepEqual(violations, []);
  });

  it("keeps the header Asset 3 on a contrast-safe plate without altering the approved bytes", () => {
    const brand = readFileSync(path.join(repositoryRoot, "apps/site/components/Brand.tsx"), "utf8");
    const styles = readFileSync(
      path.join(repositoryRoot, "packages/contracts/styles/public.scss"),
      "utf8",
    );
    assert.match(brand, /className="brand-mark-plate lv-logo-treatment"/);
    assert.match(styles, /\.brand-mark-plate\s*{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
    assert.match(styles, /\.brand-mark-plate\s*{[^}]*background:\s*var\(--lv-white\)/s);
    assert.match(styles, /\.brand-mark-plate img\s*{[^}]*object-fit:\s*contain/s);
    const studioStyles = readFileSync(
      path.join(repositoryRoot, "apps/studio/src/styles/_p1-console.scss"),
      "utf8",
    );
    assert.match(studioStyles, /\.brand-mark\s*{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
    assert.match(studioStyles, /\.brand-mark\s*{[^}]*background:\s*var\(--lv-white\)/s);
    assert.match(studioStyles, /\.brand-mark img\s*{[^}]*object-fit:\s*contain/s);
  });

  it("pins both public Asset 3 copies to the approved bytes", () => {
    for (const relativePath of [
      "apps/site/public/brand/official/livento-logoAsset-3.svg",
      "apps/studio/public/brand/official/livento-logoAsset-3.svg",
    ]) {
      const digest = createHash("sha256")
        .update(readFileSync(path.join(repositoryRoot, relativePath)))
        .digest("hex");
      assert.equal(digest, asset3Sha256, relativePath);
    }
  });

  it("keeps the Asset 3 loader accessible and motion-safe", () => {
    const loader = readFileSync(
      path.join(repositoryRoot, "apps/studio/src/site/components/LiventoLoader.tsx"),
      "utf8",
    );
    const motion = readFileSync(
      path.join(
        repositoryRoot,
        "apps/studio/src/site/styles/site-motion/_keyframes-download-signal.scss",
      ),
      "utf8",
    );
    assert.match(loader, /role="status"/);
    assert.match(loader, /aria-live="polite"/);
    assert.match(loader, /livento-logoAsset-3\.svg/);
    assert.match(loader, /livento-loader-ribbon/);
    assert.match(
      motion,
      /prefers-reduced-motion: reduce[\s\S]*\.livento-loader-ribbon[\s\S]*animation:\s*none/,
    );
  });
});
