import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  assert.doesNotMatch(source, /CHECKOUT_PROVIDER|payos|momo/i);
  for (const expected of ["getPaymentCapabilities()", "defaultCheckoutProvider(data)", "availableCheckoutProviders(capabilities)", "<fieldset", "<legend", 'type="radio"', "provider.display_label", "!selectedProvider", "isTrustedCheckoutSession(session, capabilities)", "session.provider !== selectedProvider", "current.provider !== selectedProvider", "provider: selectedProvider", "JSON.stringify([tenantID, plan.code, selectedProvider])", "setCapabilityAttempt"]) assert.ok(source.includes(expected), expected);
});

it("provider radios retain native sizing and inline labels within existing billing styles", () => {
  const source = readFileSync("src/site/billing/CheckoutPage.tsx", "utf8");
  const css = readFileSync("src/site/styles/site-pages.scss", "utf8");
  assert.match(source, /fieldset className="billing-provider-options"/);
  assert.match(css, /\.billing-action \.billing-provider-options input\s*\{[^}]*width:\s*auto;[^}]*height:\s*auto;[^}]*padding:\s*0;[^}]*outline:\s*revert;/);
  assert.match(css, /\.billing-action \.billing-provider-options label\s*\{[^}]*display:\s*flex;[^}]*align-items:\s*center;/);
});
