import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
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

  it("renders the Asset 3 mark bare, with no plate, on the Site and Studio headers", () => {
    const read = (relativePath: string) =>
      readFileSync(path.join(repositoryRoot, relativePath), "utf8");
    const brand = read("apps/site/components/Brand.tsx");
    const publicStyles = read("packages/contracts/styles/public.scss");
    const foundation = read("apps/site/app/globals/_foundation.scss");
    const studioStyles = read("apps/studio/src/styles/_p1-console.scss");
    assert.match(brand, /className="brand-mark lv-logo-treatment"/);
    assert.doesNotMatch(brand, /brand-mark-plate/);
    assert.doesNotMatch(publicStyles, /brand-mark-plate/);
    for (const block of [
      publicStyles.match(/\.public-site-shell \.brand-mark\s*{([^}]*)}/s)?.[1],
      studioStyles.match(/\.brand-mark\s*{([^}]*)}/s)?.[1],
      foundation.match(/\.brand img\s*{([^}]*)}/s)?.[1],
    ]) {
      assert.ok(block, "brand mark rule is missing");
      assert.doesNotMatch(block, /background|border(?!-radius:\s*0)|box-shadow|padding|overflow/);
    }
    assert.match(studioStyles, /\.brand-mark\s*{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
    assert.match(studioStyles, /\.brand-mark img\s*{[^}]*object-fit:\s*contain/s);
    // `cover` in a box narrower than the 33:42 artwork is what crops the top and bottom edge.
    assert.match(foundation, /\.brand img\s*{[^}]*object-fit:\s*contain/s);
    assert.doesNotMatch(
      read("apps/studio/src/features/platform-admin/platform-admin.scss"),
      /__brand img\s*{[^}]*object-fit:\s*cover/s,
    );
  });

  it("gives the bare mark contrast through an alpha halo shared by Site and Studio", () => {
    const brandStyles = readFileSync(
      path.join(repositoryRoot, "packages/contracts/styles/brand.scss"),
      "utf8",
    );
    const site = readFileSync(path.join(repositoryRoot, "apps/site/app/globals.scss"), "utf8");
    assert.match(brandStyles, /\.lv-logo-treatment img[^{]*{[^}]*filter:\s*drop-shadow\(/s);
    assert.doesNotMatch(brandStyles, /background:\s+(?!none)/);
    assert.match(site, /@use "@livento\/web-contract\/brand\.scss";/);
  });

  it("keeps loaders and splash surfaces free of plates around the mark", () => {
    const read = (relativePath: string) =>
      readFileSync(path.join(repositoryRoot, relativePath), "utf8");
    const studioLoader = read("apps/studio/src/site/styles/site-motion/_marketing-root.scss");
    const siteLoader = read("apps/site/app/globals/_platform-rail-span-hover.scss");
    for (const block of [
      studioLoader.match(/\.livento-loader-logo\s*{([^}]*)}/s)?.[1],
      siteLoader.match(/\.shell-loader-mark\s*{([^}]*)}/s)?.[1],
    ]) {
      assert.ok(block, "loader mark rule is missing");
      assert.doesNotMatch(block, /background|border|box-shadow/);
    }
    assert.match(read("apps/studio/src/site/components/LiventoLoader.tsx"), /lv-logo-treatment/);
    assert.match(read("apps/site/app/loading.tsx"), /lv-logo-treatment/);
  });

  it("keeps the Studio auth brand visible on narrow screens where the visual panel is hidden", () => {
    const read = (relativePath: string) =>
      readFileSync(path.join(repositoryRoot, relativePath), "utf8");
    const shell = read("apps/studio/src/site/auth/AuthShell.tsx");
    const responsive = read("apps/studio/src/site/styles/site-responsive.scss");
    assert.match(shell, /className="auth-panel-brand"[\s\S]*<Brand compact \/>/);
    assert.match(
      responsive,
      /\.auth-visual\s*{\s*display:\s*none;\s*}\s*\.auth-panel-brand\s*{\s*display:\s*flex/,
    );
  });

  it("does not ship the generic L site icon beside the Asset 3 favicon", () => {
    assert.equal(existsSync(path.join(repositoryRoot, "apps/site/app/icon.svg")), false);
    for (const relativePath of [
      "apps/site/app/icon.png",
      "apps/studio/public/favicon-32.png",
      "apps/studio/public/favicon.ico",
    ]) {
      assert.ok(statSync(path.join(repositoryRoot, relativePath)).size > 0, relativePath);
    }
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
