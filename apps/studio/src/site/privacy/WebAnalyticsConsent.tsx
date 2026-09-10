import {
  applyWebAnalyticsPreference,
  createWebAnalyticsCollector,
  readWebAnalyticsPreference,
} from "@livento/web-contract/analytics";
import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  WebAnalyticsCollector,
  WebAnalyticsPreference,
} from "@livento/web-contract/analytics";

export function WebAnalyticsConsent({ path }: { path: string }) {
  const [preference, setPreference] = useState<WebAnalyticsPreference>("blocked");
  const collector = useRef<WebAnalyticsCollector | null>(null);
  const initialPath = useRef(path);

  useEffect(() => {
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
      if (effective === "granted") {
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
    if (preference !== "granted") return;
    collector.current ??= createWebAnalyticsCollector();
    collector.current.trackPageView(path);
  }, [path, preference]);

  async function choose(value: "granted" | "denied") {
    const effective = await applyWebAnalyticsPreference(value);
    if (effective === "denied") {
      collector.current?.destroy();
      collector.current = null;
    }
    setPreference(effective);
  }

  if (preference !== "unset") return null;
  return (
    <aside className="analytics-consent" aria-labelledby="analytics-consent-title">
      <span className="analytics-consent-icon" aria-hidden="true">
        <ShieldCheck size={20} />
      </span>
      <div>
        <strong id="analytics-consent-title">Đo lường để cải thiện trải nghiệm</strong>
        <p>
          LIVENTO chỉ ghi lượt xem trang và thao tác chính sau khi bạn đồng ý. Không fingerprint,
          không lưu nội dung biểu mẫu.
        </p>
        <a href="/quyen-rieng-tu">Xem cách bảo vệ dữ liệu</a>
      </div>
      <div className="analytics-consent-actions">
        <button
          type="button"
          className="site-button site-button-outline"
          onClick={() => void choose("denied")}
        >
          Chỉ cookie cần thiết
        </button>
        <button
          type="button"
          className="site-button site-button-primary"
          onClick={() => void choose("granted")}
        >
          Cho phép đo lường
        </button>
      </div>
    </aside>
  );
}
