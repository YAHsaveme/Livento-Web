import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  analyticsLinkTargetKey,
  browserRequestsPrivacy,
  normalizeAnalyticsPath,
} from "@livento/web-contract/analytics";

describe("first-party web analytics privacy contract", () => {
  it("removes query strings and fragments before an event can be created", () => {
    assert.equal(
      normalizeAnalyticsPath("/san-pham?email=private@example.com#checkout"),
      "/san-pham",
    );
    assert.equal(normalizeAnalyticsPath("https://livento.vn/studio?stream_key=secret"), "/studio");
  });

  it("classifies contact links without retaining contact details", () => {
    assert.equal(
      analyticsLinkTargetKey("tel:+84965258279", "https://livento.vn"),
      "contact:telephone",
    );
    assert.equal(
      analyticsLinkTargetKey("mailto:support@livento.id.vn", "https://livento.vn"),
      "contact:email",
    );
  });

  it("uses bounded semantic keys for internal and external links", () => {
    assert.equal(
      analyticsLinkTargetKey("/studio?tenant=private", "https://livento.vn"),
      "link:/studio",
    );
    assert.equal(
      analyticsLinkTargetKey("https://www.youtube.com/watch?v=private", "https://livento.vn"),
      "external:www.youtube.com",
    );
    assert.equal(analyticsLinkTargetKey("javascript:alert(1)", "https://livento.vn"), null);
  });

  it("honors Global Privacy Control and Do Not Track", () => {
    assert.equal(
      browserRequestsPrivacy({ globalPrivacyControl: true } as Navigator & {
        globalPrivacyControl: boolean;
      }),
      true,
    );
    assert.equal(browserRequestsPrivacy({ doNotTrack: "1" } as Navigator), true);
    assert.equal(browserRequestsPrivacy({ doNotTrack: "0" } as Navigator), false);
  });

  // Website collects page_view and click only: no active-time heartbeat and no geography.
  it("discloses no active-use timing or geography and no fingerprinting", () => {
    // JSX text may be wrapped by the formatter; compare rendered-equivalent single-spaced text.
    const consent = readFileSync("../site/components/WebAnalyticsConsent.tsx", "utf8").replace(
      /\s+/g,
      " ",
    );
    assert.doesNotMatch(consent, /thời gian sử dụng/);
    assert.match(consent, /Không ghi nhận vị trí/);
    assert.doesNotMatch(consent, /khu vực gần đúng/);
    assert.match(consent, /không fingerprint, không lưu nội dung biểu mẫu/);
    assert.doesNotMatch(consent, /GPS chính xác|vị trí chính xác|địa chỉ chính xác/);
  });

  it("keeps the fallback banner and website privacy section aligned with what is collected", () => {
    const consent = readFileSync("src/site/privacy/WebAnalyticsConsent.tsx", "utf8").replace(
      /\s+/g,
      " ",
    );
    const page = readFileSync("src/site/pages/LegalPage.tsx", "utf8").replace(/\s+/g, " ");
    const legal = page.slice(
      page.indexOf('"Đo lường website có chấp thuận"'),
      page.indexOf('"Đo lường sử dụng Studio có chấp thuận"'),
    );
    assert.ok(legal.length > 100);
    for (const source of [consent, legal]) {
      assert.doesNotMatch(source, /thời gian sử dụng/);
      assert.match(source, /loại thiết bị/);
      assert.match(source, /nguồn truy cập/);
      assert.match(source, /không ghi nhận vị trí/i);
      assert.doesNotMatch(source, /khu vực gần đúng/);
      assert.match(source, /không fingerprint/i);
      assert.match(source, /không (?:đọc hoặc )?lưu nội dung biểu mẫu/i);
      assert.doesNotMatch(source, /GPS chính xác|vị trí chính xác|địa chỉ chính xác/);
    }
  });

  it("publishes the occupied consent bottom zone so the AI assistant never overlaps it", () => {
    const consent = readFileSync("src/site/privacy/WebAnalyticsConsent.tsx", "utf8");
    assert.match(consent, /ResizeObserver/);
    assert.match(consent, /--consent-h/);
    assert.match(consent, /banner\.current/);
    assert.match(consent, /node\.offsetHeight/);
    assert.match(consent, /getComputedStyle\(node\)\.bottom/);
  });
  it("shows no banner and makes no analytics call until the collector is configured", () => {
    const next = readFileSync("../site/components/WebAnalyticsConsent.tsx", "utf8");
    const vite = readFileSync("src/site/privacy/WebAnalyticsConsent.tsx", "utf8");
    assert.match(next, /NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS === "enabled"/);
    assert.match(vite, /VITE_LIVENTO_WEB_ANALYTICS === "enabled"/);
    for (const source of [next, vite]) {
      assert.match(source, /webAnalyticsConfigured && shouldCollectWebsiteAnalytics/);
      assert.match(source, /if \(!webAnalyticsConfigured\) return;/);
    }
  });
  it("routes public consent and event ingestion to analytics-service during local development", () => {
    const viteConfig = readFileSync("vite.config.ts", "utf8");
    assert.match(
      viteConfig,
      /"\/api\/v1\/analytics\/web-traffic"\s*:\s*\{\s*target:\s*"http:\/\/127\.0\.0\.1:8009"/,
    );
  });
});
