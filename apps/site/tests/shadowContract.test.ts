import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { frontendRuntimeContract, shadowRouteStatus } from "@livento/web-contract";

const root = process.cwd();

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const target = path.join(directory, name);
    return statSync(target).isDirectory()
      ? sourceFiles(target)
      : /\.(ts|tsx)$/.test(name)
        ? [target]
        : [];
  });
}

describe("Next shadow runtime contract", () => {
  it("keeps the Vite rollback boundary explicit", () => {
    assert.equal(frontendRuntimeContract.current, "vite");
    assert.equal(frontendRuntimeContract.shadowRuntime, "next-standalone");
    assert.deepEqual(shadowRouteStatus.home, { status: "ready", scope: "marketing-home" });
    assert.deepEqual(shadowRouteStatus.login, { status: "ready", scope: "auth-login" });
    assert.deepEqual(shadowRouteStatus.studio, {
      status: "partial",
      scope: "project-launcher-only",
    });
  });

  it("contains every route declared ready in the current wave", () => {
    const required = [
      "app/(marketing)/page.tsx",
      "app/(auth)/dang-nhap/page.tsx",
      "app/(auth)/dang-ky/page.tsx",
      "app/(auth)/quen-mat-khau/page.tsx",
      "app/(studio-launcher)/studio/page.tsx",
    ];
    required.forEach((file) => assert.ok(existsSync(path.join(root, file)), `Thiếu route ${file}`));
  });

  it("pins the researched framework versions", () => {
    const manifest = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
    assert.equal(manifest.dependencies.next, "16.3.3");
    assert.equal(manifest.dependencies.react, "19.2.8");
    assert.equal(manifest.dependencies["react-dom"], "19.2.8");
    assert.equal(manifest.devDependencies.typescript, "6.0.3");
  });

  it("uses a nonce CSP and never proxies API requests through the rendering middleware", () => {
    const proxy = readFileSync(path.join(root, "proxy.ts"), "utf8");
    assert.match(proxy, /nonce-\$\{nonce\}/);
    assert.match(proxy, /'strict-dynamic'/);
    assert.match(proxy, /\(\?!api\|_next\/static/);
    assert.match(proxy, /development \? \[\] : \["upgrade-insecure-requests"\]/);
    assert.doesNotMatch(proxy, /unsafe-inline.*script-src/);
  });

  it("talks only to the Livento gateway and never directly to the AI repository", () => {
    const source = ["app", "components", "lib"]
      .flatMap((directory) => sourceFiles(path.join(root, directory)))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    assert.doesNotMatch(source, /ai-livestream-commerce-vn/i);
    assert.doesNotMatch(source, /\/v1\/avatars|\/v1\/script-sets|\/v1\/render/i);
    assert.match(source, /\/api\/v1/);
  });

  it("mounts consent-aware first-party analytics at the root layout", () => {
    const layout = readFileSync(path.join(root, "app/layout.tsx"), "utf8");
    const consent = readFileSync(path.join(root, "components/WebAnalyticsConsent.tsx"), "utf8");
    assert.match(layout, /<WebAnalyticsConsent \/>/);
    assert.match(consent, /readWebAnalyticsPreference/);
    assert.match(consent, /createWebAnalyticsCollector/);
    assert.match(consent, /\/quyen-rieng-tu/);
    assert.doesNotMatch(consent, /fingerprintjs|canvas\.toDataURL|document\.cookie/i);
  });

  it("builds the shared contract before the standalone application image", () => {
    const dockerfile = readFileSync(path.join(root, "../../deployments/site/Dockerfile"), "utf8");
    assert.ok(dockerfile.indexOf("COPY packages/contracts/") < dockerfile.indexOf("RUN npm ci"));
    assert.match(dockerfile, /\.next\/standalone/);
    assert.match(dockerfile, /USER nextjs/);
  });
});
