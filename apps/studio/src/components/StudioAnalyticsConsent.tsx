import type { WebAnalyticsPreference } from "@livento/web-contract/analytics";
import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  applyStudioAnalyticsPreference,
  productUsageEnabled,
  type ProductUsageClient,
} from "../analytics/productUsage";

export function StudioAnalyticsConsent({
  preference,
  onPreferenceChange,
  client,
  onUnavailable,
  mode = "prompt",
}: {
  preference: WebAnalyticsPreference;
  onPreferenceChange(): void;
  client: ProductUsageClient;
  onUnavailable(): void;
  mode?: "prompt" | "settings";
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const banner = useRef<HTMLElement>(null);
  const enabled = productUsageEnabled();
  const showPrompt = enabled && mode === "prompt" && preference === "unset";

  useEffect(() => {
    const root = document.documentElement.style;
    const node = banner.current;
    if (!showPrompt || !node) return;
    const sync = () => root.setProperty("--consent-h", `${node.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.removeProperty("--consent-h");
    };
  }, [showPrompt]);

  if (!enabled) return null;
  if (preference === "blocked") return null;
  if (mode === "prompt" && preference !== "unset") return null;

  const choose = async (value: "granted" | "denied") => {
    setSaving(true);
    setError("");
    const pending = applyStudioAnalyticsPreference(value, client, undefined, onUnavailable);
    if (value === "denied") onPreferenceChange();
    const result = await pending;
    if (value === "granted" && result !== "granted") setError("Chưa lưu được lựa chọn. Thử lại");
    setSaving(false);
    onPreferenceChange();
  };

  if (mode === "settings") {
    const granted = preference === "granted";
    return (
      <section
        className="studio-analytics-settings"
        aria-labelledby="studio-analytics-settings-title"
      >
        <div>
          <strong id="studio-analytics-settings-title">Quyền riêng tư</strong>
          <p>{granted ? "Đang cho phép đo cách bạn dùng Studio." : "Đo lường Studio đang tắt."}</p>
        </div>
        <button
          type="button"
          className={
            granted ? "site-button site-button-outline" : "site-button site-button-primary"
          }
          disabled={saving}
          onClick={() => void choose(granted ? "denied" : "granted")}
        >
          {saving ? "Đang lưu…" : granted ? "Không cho phép" : "Cho phép"}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
    );
  }

  return (
    <aside
      ref={banner}
      className="analytics-consent studio-analytics-consent"
      aria-labelledby="studio-analytics-consent-title"
    >
      <span className="analytics-consent-icon" aria-hidden="true">
        <ShieldCheck size={20} />
      </span>
      <div>
        <strong id="studio-analytics-consent-title">Giúp cải thiện Studio</strong>
        <p>Cho phép đo cách bạn dùng Studio. Không thu nội dung bạn nhập.</p>
      </div>
      <details>
        <summary>Xem dữ liệu được thu</summary>
        <p>
          Thời gian hoạt động, màn hình, tính năng, loại thiết bị và khu vực gần đúng (quốc
          gia/tỉnh). Không thu nội dung biểu mẫu hay nội dung khách hàng.
        </p>
      </details>
      {error && <p role="alert">{error}</p>}
      <div className="analytics-consent-actions">
        <button
          type="button"
          className="site-button site-button-outline"
          disabled={saving}
          onClick={() => void choose("denied")}
        >
          Không cho phép
        </button>
        <button
          type="button"
          className="site-button site-button-primary"
          disabled={saving}
          onClick={() => void choose("granted")}
        >
          {saving ? "Đang lưu…" : "Cho phép"}
        </button>
      </div>
    </aside>
  );
}
