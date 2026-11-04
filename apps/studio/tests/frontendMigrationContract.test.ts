import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  footerNavigation,
  frontendRuntimeContract,
  liventoBrand,
  normalizeRoutePath,
  passwordStrength,
  primaryNavigation,
  readStudioEntryIntent,
  routeManifest,
  routePaths,
  shadowRouteStatus,
} from "@livento/web-contract";
import { publicSiteHref, resolvePublicSiteOrigin } from "../src/site/publicSite.ts";

describe("frontend strangler contract", () => {
  it("keeps dependency review scoped to both frontend apps", () => {
    const policy = readFileSync("../../.github/dependabot.yml", "utf8");
    assert.match(policy, /package-ecosystem: "npm"/);
    assert.match(policy, /"\/apps\/studio"/);
    assert.match(policy, /"\/apps\/site"/);
    assert.doesNotMatch(policy, /automerge|package-ecosystem: "gomod"/);
  });
  it("keeps every route ID and path unique", () => {
    const ids = routeManifest.map((route) => route.id);
    const paths = routeManifest.map((route) => route.path);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(paths).size, paths.length);
    assert.deepEqual(new Set(ids), new Set(Object.keys(routePaths)));
    assert.ok(paths.every((path) => path.startsWith("/") && !path.includes("//")));
  });

  it("keeps Vite as rollback runtime and migrates Studio last", () => {
    assert.equal(frontendRuntimeContract.current, "vite");
    assert.equal(frontendRuntimeContract.target, "next-app-router");
    assert.equal(frontendRuntimeContract.rollbackArtifact, "vite-static");
    assert.equal(frontendRuntimeContract.shadowRuntime, "next-standalone");
    assert.deepEqual(frontendRuntimeContract.standaloneRenderers, ["/studio-layout.html"]);
    assert.equal(routeManifest.find((route) => route.id === "studio")?.wave, "studio-last");
    assert.deepEqual(shadowRouteStatus.studio, {
      status: "partial",
      scope: "project-launcher-only",
    });
    assert.ok(
      routeManifest.every(
        (route) => route.nextTarget.startsWith("app/") && route.nextTarget.endsWith("/page.tsx"),
      ),
    );
  });

  it("only links local navigation to declared routes", () => {
    const declaredPaths = new Set(routeManifest.map((route) => route.path));
    const links = [...primaryNavigation, ...footerNavigation.flatMap((group) => group.links)];
    for (const link of links) {
      const basePath = link.href.split("#", 1)[0] || routePaths.home;
      assert.ok(
        declaredPaths.has(basePath),
        `${link.label} trỏ tới route chưa khai báo: ${link.href}`,
      );
    }
  });

  it("preserves the public LIVENTO support identity", () => {
    assert.equal(liventoBrand.support.hotlineLabel, "0965258279");
    assert.equal(liventoBrand.support.hotlineHref, "tel:+84965258279");
    assert.equal(liventoBrand.support.email, "support@livento.id.vn");
    assert.equal(normalizeRoutePath("/studio///"), routePaths.studio);
    assert.equal(normalizeRoutePath("/"), routePaths.home);
    assert.equal(passwordStrength("Livento!2026Secure"), 4);
  });

  it("keeps the Next launcher handoff scoped to the selected workspace and project", () => {
    assert.deepEqual(
      readStudioEntryIntent("?intent=duplicate&workspace=tenant-01&project=stream-01"),
      {
        intent: "duplicate",
        projectID: "stream-01",
        workspaceID: "tenant-01",
      },
    );
    const app = readFileSync("src/App.tsx", "utf8");
    assert.match(app, /workspace\.id === entryContext\.workspaceID/);
    assert.match(app, /stream\.id === entryContext\.projectID/);
  });

  it("copies the shared package before the reproducible Docker install", () => {
    const dockerfile = readFileSync("../../deployments/studio/Dockerfile", "utf8");
    const sharedCopy = dockerfile.indexOf("COPY packages/contracts/ /app/packages/contracts/");
    const cleanInstall = dockerfile.indexOf("RUN npm ci");
    assert.ok(sharedCopy >= 0, "Docker frontend phải đưa packages/contracts vào build context");
    assert.ok(cleanInstall > sharedCopy, "packages/contracts phải tồn tại trước npm ci");
    assert.match(
      dockerfile,
      /COPY --from=build \/app\/apps\/studio\/dist\/ \/usr\/share\/nginx\/html\//,
    );
  });

  it("bakes analytics flags in only from build args, off by default", () => {
    const dockerfile = readFileSync("../../deployments/studio/Dockerfile", "utf8");
    const build = dockerfile.indexOf("RUN npm run build");
    for (const flag of ["VITE_LIVENTO_WEB_ANALYTICS", "VITE_LIVENTO_PRODUCT_USAGE_ENABLED"]) {
      assert.match(dockerfile, new RegExp(`^ARG ${flag}=$`, "m"));
      const env = dockerfile.indexOf(`ENV ${flag}=\${${flag}}`);
      assert.ok(env >= 0 && env < build, `${flag} phải có trước vite build`);
    }
  });

  it("loads Studio on demand and keeps media in separate chunks", () => {
    const router = readFileSync("src/site/SiteRouter.tsx", "utf8");
    assert.ok(router.includes('const DashboardApp = lazy(() => import("../App"))'));
    assert.ok(router.includes("<Suspense fallback={<LiventoLoader />}>"));
    assert.ok(!router.includes('import DashboardApp from "../App"'));
    assert.ok(!router.includes("window.setTimeout(() => setBooting(false)"));
    const config = readFileSync("vite.config.ts", "utf8");
    for (const chunk of ["livekit-protocol", "livekit-media", "manualChunks"]) {
      assert.ok(config.includes(chunk));
    }
  });

  it("keeps Studio navigation reachable across the tablet breakpoint", () => {
    const tablet = readFileSync(
      "src/components/studio/guided-studio/_media-max-width-980px.scss",
      "utf8",
    );
    const mobile = readFileSync(
      "src/components/studio/guided-studio/_media-max-width-700px.scss",
      "utf8",
    );
    assert.match(tablet, /justify-content:\s*safe center/);
    assert.match(tablet, /overflow-x:\s*auto/);
    assert.match(tablet, /min-height:\s*44px/);
    assert.match(mobile, /width:\s*44px/);
    assert.match(mobile, /min-height:\s*44px/);
  });

  it("serves shared Plus Jakarta Sans assets during Vite development", () => {
    const config = readFileSync("vite.config.ts", "utf8");
    assert.match(config, /fs:\s*\{[\s\S]*allow:\s*\[/);
    assert.match(config, /resolve\(process\.cwd\(\),\s*"\.\.\/\.\."\)/);
  });

  it("uses pinned non-root production images", () => {
    const dockerfile = readFileSync("../../deployments/studio/Dockerfile", "utf8");
    for (const required of [
      "node:24.19.0-alpine3.24@sha256:d32cdf619f63fe0471182d08996dd516c6275bb5fd31ae06e55a570bd9e1ad43",
      "nginx:1.30.5-alpine3.24@sha256:0985e772fb9f729e6fa0980da05fca5d9c468e870eed43071545afa9d2e27d94",
      "USER nginx",
      "s#^pid[[:space:]].*;#pid /tmp/nginx.pid;#",
    ])
      assert.ok(dockerfile.includes(required));
  });
});

it("checkout binds capability, selection, stale state and returned session to provider", () => {
  const source = readFileSync("src/site/billing/CheckoutPage.tsx", "utf8");
  assert.doesNotMatch(source, /CHECKOUT_PROVIDER|momo/i);
  assert.ok(source.includes("isLegacyCapabilitiesError(error)"));
  assert.ok(source.includes("isTrustedLegacyCheckoutSession(session)"));
  for (const expected of [
    "getPaymentCapabilities()",
    "defaultCheckoutProvider(data)",
    "availableCheckoutProviders(capabilities)",
    "<fieldset",
    "<legend",
    'type="radio"',
    "provider.display_label",
    "const checkoutReady = isCheckoutReady({",
    "if (!plan || !checkoutReady) return;",
    "disabled={!checkoutReady}",
    "isTrustedCheckoutSession(session, capabilities)",
    "session.provider !== selectedProvider",
    "current.provider !== selectedProvider",
    "provider: selectedProvider",
    "JSON.stringify([tenantID, plan.code, selectedProvider])",
    "setCapabilityAttempt",
  ])
    assert.ok(source.includes(expected), expected);
});

it("provider radios retain native sizing and inline labels within existing billing styles", () => {
  const source = readFileSync("src/site/billing/CheckoutPage.tsx", "utf8");
  const css = readFileSync("src/site/styles/site-pages.scss", "utf8");
  assert.match(source, /fieldset className="billing-provider-options"/);
  assert.match(
    css,
    /\.billing-action \.billing-provider-options input\s*\{[^}]*width:\s*auto;[^}]*height:\s*auto;[^}]*padding:\s*0;[^}]*outline:\s*revert;/,
  );
  assert.match(
    css,
    /\.billing-action \.billing-provider-options label\s*\{[^}]*display:\s*flex;[^}]*align-items:\s*center;/,
  );
});

describe("Studio to current Homepage routing", () => {
  it("uses the Next Site dev port instead of the Vite root on loopback", () => {
    assert.equal(
      resolvePublicSiteOrigin({ currentOrigin: "http://127.0.0.1:5173", isDev: true }),
      "http://127.0.0.1:4180",
    );
    assert.equal(
      resolvePublicSiteOrigin({ currentOrigin: "http://localhost:4173", isDev: true }),
      "http://localhost:4180",
    );
  });

  it("prefers an explicit safe Site origin and keeps production on the canonical Homepage", () => {
    assert.equal(
      resolvePublicSiteOrigin({
        currentOrigin: "http://127.0.0.1:5173",
        configuredOrigin: "http://127.0.0.1:4194",
        isDev: true,
      }),
      "http://127.0.0.1:4194",
    );
    assert.equal(
      resolvePublicSiteOrigin({ currentOrigin: "https://studio.livento.id.vn", isDev: false }),
      "https://livento.id.vn",
    );
  });

  it("builds Homepage links on the Site runtime and Brand consumes the helper", () => {
    assert.equal(
      publicSiteHref("/#pricing", {
        currentOrigin: "http://127.0.0.1:5173",
        isDev: true,
      }),
      "http://127.0.0.1:4180/#pricing",
    );
    const brand = readFileSync("src/site/components/Brand.tsx", "utf8");
    const layout = readFileSync("src/components/layout.tsx", "utf8");
    assert.match(brand, /publicSiteHref\(routePaths\.home\)/);
    assert.doesNotMatch(brand, /href=\{routePaths\.home\}/);
    assert.match(layout, /className="brand-lockup" href=\{publicSiteHref\(\)\}/);
    assert.doesNotMatch(layout, /className="brand-lockup" href="\/"/);
  });
});

describe("Studio mobile primary navigation ownership", () => {
  const customerReady = readFileSync("src/styles/_customer-ready.scss", "utf8");
  const mobile = readFileSync(
    "src/components/studio/guided-studio/_media-max-width-700px.scss",
    "utf8",
  );
  const railSelector = ".app-shell .sidebar-navigation-region .module-nav {";

  it("lets the responsive rail override the base overflow at equal specificity, later in source", () => {
    const base = customerReady.indexOf(railSelector);
    assert.ok(base >= 0, "base rail rule missing");
    assert.match(customerReady.slice(base, base + 120), /overflow:\s*visible/);
    const responsive = customerReady.indexOf(railSelector, base + railSelector.length);
    assert.ok(responsive > base, "responsive rail rule must follow the base rule");
    const block = customerReady.slice(responsive, customerReady.indexOf("}", responsive));
    assert.match(block, /overflow-x:\s*auto/);
    assert.match(block, /overflow-y:\s*hidden/);
    assert.match(block, /min-width:\s*0/);
    assert.doesNotMatch(
      customerReady,
      /\.app-shell \.module-nav \{[^}]*overflow-x:\s*auto/,
      "lower-specificity overflow rule would lose to the base rule",
    );
  });

  it("keeps the rail in its own grid cell with safe scroll padding and 44px tabs", () => {
    assert.match(customerReady, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*auto/);
    assert.match(mobile, /scroll-padding-inline:\s*8px/);
    assert.match(mobile, /padding-inline-end:\s*12px/);
    assert.match(mobile, /min-width:\s*44px/);
    assert.match(
      mobile,
      /@media \(max-width: 359px\)[\s\S]*\.nav-item\.active[\s\S]*width:\s*44px/,
    );
    assert.doesNotMatch(mobile, /z-index:\s*\d+;[^}]*module-nav/);
  });

  it("keeps the Advanced popup inside the viewport and the active tab inside the rail", () => {
    assert.match(mobile, /\.advanced-nav > div \{\s*width:\s*min\(260px,\s*calc\(100vw - 76px\)\)/);
    const layout = readFileSync("src/components/layout.tsx", "utf8");
    assert.match(layout, /ref=\{moduleNavRef\} className="module-nav"/);
    assert.match(layout, /rail\.scrollLeft/);
    assert.match(
      layout,
      /aria-current=\{navigationItem\.key === activeModule \? "page" : undefined\}/,
    );
  });

  it("reflows analytics metric choices instead of hiding them in an off-screen scroller", () => {
    const analytics = readFileSync("src/styles/_analytics-operational-card-header.scss", "utf8");
    const mediaAt = analytics.indexOf("@media (max-width: 700px)");
    assert.ok(mediaAt > 0, "analytics mobile media block missing");
    const media = analytics.slice(mediaAt);
    assert.match(media, /\.analytics-metric-select \{[^}]*display:\s*grid/);
    assert.match(media, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(media, /overflow:\s*visible/);
    assert.match(media, /min-height:\s*44px/);
    assert.match(media, /white-space:\s*normal/);
  });

  it("covers hit-testing in the browser audit and drops the temporary diagnostic", () => {
    const audit = readFileSync("tools/mobile-visibility-audit.cjs", "utf8");
    assert.match(audit, /assertPrimaryNavHitTesting\(page, width\)/);
    assert.match(
      audit,
      /["']Studio["'],\s*["']Người dẫn AI["'],\s*["']Sản phẩm["'],\s*["']Kết quả["'],\s*["']Cài đặt["']/,
    );
    assert.match(audit, /elementFromPoint/);
    assert.match(audit, /assertOpenMenuHitTesting\(\s*page,\s*["']\.advanced-nav > div["']/);
    assert.match(audit, /assertOpenMenuHitTesting\(\s*page,\s*["']\.mobile-topbar-actions["']/);
    assert.equal(existsSync("tools/.debug-nav.cjs"), false);
  });

  it("shows all primary labels in an independent phone row and supports menu Escape", () => {
    const correction = customerReady.slice(customerReady.indexOf("/* Give primary navigation"));
    assert.match(correction, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(correction, /grid-row:\s*2/);
    assert.match(correction, /\.nav-item\.active span\s*\{[^}]*display:\s*block/);
    const layout = readFileSync("src/components/layout.tsx", "utf8");
    assert.match(layout, /event\.key !== "Escape"/);
    assert.match(layout, /event\.currentTarget\.open = false/);
    assert.match(layout, /:scope > summary/);
    assert.equal((layout.match(/onKeyDown=\{dismissDisclosure\}/g) || []).length, 3);
  });
});
