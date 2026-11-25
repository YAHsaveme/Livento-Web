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
    assert.equal(manifest.dependencies.next, "16.4.2");
    assert.equal(manifest.dependencies.react, "19.3.1");
    assert.equal(manifest.dependencies["react-dom"], "19.3.1");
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
    const consent = readFileSync(
      path.join(root, "components/WebAnalyticsConsent.tsx"),
      "utf8",
    ).replace(/\s+/g, " ");
    assert.match(layout, /<WebAnalyticsConsent \/>/);
    assert.match(consent, /readWebAnalyticsPreference/);
    assert.match(consent, /createWebAnalyticsCollector/);
    assert.match(consent, /\/quyen-rieng-tu/);
    assert.doesNotMatch(consent, /fingerprintjs|canvas\.toDataURL|document\.cookie/i);
  });

  it("keeps the rebuilt public page semantic, migration-safe and truthful", () => {
    const page = readFileSync(path.join(root, "app/(marketing)/page.tsx"), "utf8");
    const layout = readFileSync(path.join(root, "app/layout.tsx"), "utf8");
    assert.match(
      page,
      /<h1 id="home-title" tabIndex=\{-1\}>\s*Người dẫn AI cho phiên live Facebook\.\s*<\/h1>/,
    );
    assert.match(page, /<DemoSaasMedia mode="hero"/);
    assert.match(page, /<LiventoVisual/);
    assert.match(page, /<PlanCredits \/>/);
    assert.match(page, /migrationHref\(routePaths\.contact\)/);
    assert.equal(page.match(/data-scene=/g)?.length, 7);
    assert.match(layout, /index:\s*false/);
    assert.doesNotMatch(page, /FAQPage|VideoObject|TikTok|Shopee|YouTube|Lazada|Tiki/);
  });

  it("prevents consent collisions without hiding the signature assistant", () => {
    const styles = readFileSync(path.join(root, "app/globals.scss"), "utf8");
    const assistantStyles = readFileSync(
      path.join(root, "../../packages/contracts/styles/_assistant-presentation.scss"),
      "utf8",
    );
    const consent = readFileSync(path.join(root, "components/WebAnalyticsConsent.tsx"), "utf8");
    assert.match(
      styles,
      /body:has\(\.analytics-consent\) \.support-dock\.support-dock-compact:not\(\.livento-assistant\)/,
    );
    assert.match(styles, /display:\s*none/);
    assert.match(assistantStyles, /--assistant-consent-height:\s*var\(--consent-h, 0rem\)/);
    assert.match(consent, /node\.offsetHeight/);
    assert.match(consent, /getComputedStyle\(node\)\.bottom/);
  });

  it("keeps the signature assistant mobile-safe without weakening its accessible contract", () => {
    const support = readFileSync(path.join(root, "components/SupportDock.tsx"), "utf8");
    const styles = readFileSync(
      path.join(root, "../../packages/contracts/styles/_assistant-presentation.scss"),
      "utf8",
    );

    assert.match(support, /aria-label=\{assistantPresentation.identity\}/);
    assert.match(support, /aria-expanded=\{open\}/);
    assert.match(support, /aria-controls="livento-assistant-panel"/);
    assert.match(support, /className="support-trigger-label"/);
    assert.match(styles, /--assistant-edge: var\(--lv-space-16\)/);
    assert.match(
      styles,
      /\.assistant-launcher\s*{[^}]*width:\s*var\(--lv-space-64\);[^}]*height:\s*var\(--lv-space-64\);/s,
    );
    assert.match(
      styles,
      /button,\s*a,\s*textarea\s*{\s*min-width:\s*var\(--assistant-action-size\);\s*min-height:\s*var\(--assistant-action-size\);/s,
    );
    assert.match(styles, /\.support-trigger-label\s*{[^}]*clip-path:\s*inset\(50%\);/s);
    assert.match(styles, /env\(safe-area-inset-bottom\)/);
  });

  it("composes the public hero for a bounded short landscape viewport", () => {
    const styles = readFileSync(
      path.join(root, "../../packages/contracts/styles/_cinematic-home.scss"),
      "utf8",
    );
    const boundary = "@media (min-width: 640px) and (max-height: 500px)";
    const shortViewport = styles.slice(styles.indexOf(boundary));

    assert.ok(styles.includes(boundary), "missing the short-height landscape boundary");
    assert.match(shortViewport, /\.cinematic-hero__content\s*{[^}]*grid-template-columns:/s);
    assert.match(shortViewport, /\.cinematic-hero__copy h1\s*{[^}]*font-size:\s*clamp\(/s);
    assert.match(shortViewport, /\.cinematic-hero__lead\s*{[^}]*margin-top:/s);
    assert.match(shortViewport, /\.cinematic-hero \.hero-actions\s*{[^}]*margin-top:/s);
  });

  it("keeps compact consent informed, readable and operable", () => {
    const consent = readFileSync(
      path.join(root, "components/WebAnalyticsConsent.tsx"),
      "utf8",
    ).replace(/\s+/g, " ");
    const styles = readFileSync(path.join(root, "app/globals/_media-max-width-640px.scss"), "utf8");
    const narrowStart = styles.indexOf("@media (max-width: 620px)");
    const narrowestStart = styles.indexOf("@media (max-width: 359px)");
    const shortStart = styles.indexOf("@media (max-height: 500px)");
    const narrowConsent = styles.slice(narrowStart, narrowestStart);
    const narrowestConsent = styles.slice(narrowestStart, shortStart);
    const shortConsent = styles.slice(shortStart);

    assert.match(consent, /className="analytics-consent-summary"/);
    assert.match(consent, /chỉ khi bạn đồng ý/i);
    assert.match(consent, /lượt xem.*thao tác.*thiết bị.*nguồn/is);
    assert.doesNotMatch(consent, /thời gian sử dụng/);
    assert.match(consent, /Không ghi nhận vị trí/);
    assert.doesNotMatch(consent, /khu vực gần đúng/);
    assert.match(consent, /Không fingerprint.*không lưu nội dung biểu mẫu/is);
    assert.match(styles, /\.analytics-consent-actions \.button\s*{[^}]*min-height:\s*44px;/s);
    assert.match(narrowConsent, /\.analytics-consent-summary\s*{[^}]*display:\s*grid;/s);
    assert.match(narrowConsent, /\.analytics-consent a\s*{[^}]*min-height:\s*44px;/s);
    assert.match(narrowestConsent, /\.analytics-consent a\s*{[^}]*min-height:\s*44px;/s);
    assert.match(shortConsent, /\.analytics-consent-summary\s*{[^}]*display:\s*grid;/s);
    assert.match(shortConsent, /\.analytics-consent a\s*{[^}]*min-height:\s*44px;/s);
    assert.match(styles, /@media \(max-height: 500px\)/);
    assert.match(
      styles,
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.analytics-consent\s*{[^}]*animation:\s*none;/s,
    );
  });

  it("owns intrinsic media, fallback and disclosure geometry rendered by Next", () => {
    const visual = readFileSync(path.join(root, "components/home/LiventoVisual.tsx"), "utf8");
    const media = readFileSync(path.join(root, "components/home/DemoSaasMedia.tsx"), "utf8");
    assert.match(visual, /width=\{asset\.width\}/);
    assert.match(visual, /height=\{asset\.height\}/);
    assert.match(visual, /className="livento-visual__fallback"/);
    assert.match(visual, /asset\.disclosure/);
    assert.match(media, /preload="none"/);
    assert.match(media, /connection\?\.saveData/);
  });

  it("owns three desktop-only scroll storytelling moments in the public stylesheet", () => {
    const styles = readFileSync(
      path.join(root, "../../packages/contracts/styles/_cinematic-home.scss"),
      "utf8",
    );
    const boundary =
      "@media (min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";
    const boundaryIndex = styles.indexOf(boundary);
    const desktopStorytelling = boundaryIndex >= 0 ? styles.slice(boundaryIndex) : "";

    assert.ok(desktopStorytelling, "missing the desktop fine-pointer storytelling boundary");
    for (const selector of [
      ".commerce-world__canvas",
      ".host-stage__media",
      ".workflow-transformation__map",
    ])
      assert.match(
        desktopStorytelling,
        new RegExp(`${selector.replaceAll(".", "\\.")}\\s*\\{[^}]*position:\\s*sticky`, "s"),
      );
  });

  it("builds the shared contract before the standalone application image", () => {
    const dockerfile = readFileSync(path.join(root, "../../deployments/site/Dockerfile"), "utf8");
    assert.ok(dockerfile.indexOf("COPY packages/contracts/") < dockerfile.indexOf("RUN npm ci"));
    assert.match(dockerfile, /\.next\/standalone/);
    assert.match(dockerfile, /USER nextjs/);
  });
});
