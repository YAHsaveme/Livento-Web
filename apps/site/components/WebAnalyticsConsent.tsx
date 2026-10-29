"use client";

import {
  applyWebAnalyticsPreference,
  createWebAnalyticsCollector,
  readWebAnalyticsPreference,
  shouldCollectWebsiteAnalytics,
} from "@livento/web-contract/analytics";
import type {
  WebAnalyticsCollector,
  WebAnalyticsPreference,
} from "@livento/web-contract/analytics";
import { ShieldCheck } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Website analytics is off until the backend collector is configured. While off: no banner, no consent or event calls.
// Build with NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS=enabled once analytics-service web traffic is enabled.
const webAnalyticsConfigured = process.env.NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS === "enabled";

export function WebAnalyticsConsent() {
  const pathname = usePathname();
  const [preference, setPreference] = useState<WebAnalyticsPreference>("blocked");
  const websiteAnalyticsEnabled = webAnalyticsConfigured && shouldCollectWebsiteAnalytics(pathname);
  const collector = useRef<WebAnalyticsCollector | null>(null);
  const initialPath = useRef(pathname);

  useEffect(() => {
    if (!webAnalyticsConfigured) return;
    let active = true;
    async function initialize() {
      await Promise.resolve();
      const stored = readWebAnalyticsPreference();
      const effective =
        stored === "granted" || stored === "denied"
          ? await applyWebAnalyticsPreference(stored)
          : stored;
      if (!active) return;
      setPreference(effective);
      if (effective === "granted" && shouldCollectWebsiteAnalytics(initialPath.current)) {
        collector.current ??= createWebAnalyticsCollector();
        collector.current.trackPageView(initialPath.current);
      }
    }
    void initialize();
    return () => {
      active = false;
      collector.current?.destroy();
      collector.current = null;
    };
  }, []);

  useEffect(() => {
    if (!websiteAnalyticsEnabled) {
      collector.current?.destroy();
      collector.current = null;
      return;
    }
    if (preference !== "granted") return;
    collector.current ??= createWebAnalyticsCollector();
    collector.current.trackPageView(pathname);
  }, [pathname, preference, websiteAnalyticsEnabled]);

  const banner = useRef<HTMLElement>(null);
  const showBanner = preference === "unset" && websiteAnalyticsEnabled;
  useEffect(() => {
    // Keep the LIVENTO AI assistant above the consent banner instead of overlapping it.
    const root = document.documentElement.style;
    const node = banner.current;
    if (!showBanner || !node) return;
    const sync = () => {
      const bottomOffset = Number.parseFloat(getComputedStyle(node).bottom) || 0;
      const occupiedBottomZone = node.offsetHeight + bottomOffset;
      root.setProperty("--consent-h", `${Math.ceil(occupiedBottomZone)}px`);
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    window.addEventListener("resize", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", sync);
      root.removeProperty("--consent-h");
    };
  }, [showBanner]);

  async function choose(value: "granted" | "denied") {
    const effective = await applyWebAnalyticsPreference(value);
    if (effective === "denied") {
      collector.current?.destroy();
      collector.current = null;
    }
    setPreference(effective);
  }

  if (preference !== "unset" || !websiteAnalyticsEnabled) return null;
  return (
    <aside ref={banner} className="analytics-consent" aria-labelledby="analytics-consent-title">
      <span className="analytics-consent-icon" aria-hidden="true">
        <ShieldCheck size={20} />
      </span>
      <div className="analytics-consent-summary">
        <strong id="analytics-consent-title">Đo lường tùy chọn</strong>
        <p>
          Chỉ khi bạn đồng ý, LIVENTO đo lượt xem, thao tác chính, thời gian sử dụng đang hoạt động,
          loại thiết bị, nguồn truy cập và khu vực gần đúng (tỉnh/thành phố khi có dữ liệu). Không
          fingerprint, không lưu nội dung biểu mẫu.
        </p>
        <a href="/quyen-rieng-tu">Chi tiết quyền riêng tư</a>
      </div>
      <div className="analytics-consent-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={() => void choose("denied")}
        >
          Chỉ cookie cần thiết
        </button>
        <button
          type="button"
          className="button button-primary"
          onClick={() => void choose("granted")}
        >
          Cho phép đo lường
        </button>
      </div>
    </aside>
  );
}
