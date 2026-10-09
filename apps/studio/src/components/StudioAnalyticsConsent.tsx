import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import {
  applyStudioAnalyticsPreference,
  readStudioAnalyticsPreference,
} from "../analytics/productUsage";

export function StudioAnalyticsConsent({
  onPreferenceChange,
  mode = "prompt",
}: {
  onPreferenceChange(): void;
  mode?: "prompt" | "settings";
}) {
  const [preference, setPreference] = useState(readStudioAnalyticsPreference);
  const [saving, setSaving] = useState(false);

  if (preference === "blocked") return null;
  if (mode === "prompt" && preference !== "unset") return null;
  if (mode === "settings" && preference === "unset") return null;

  const choose = async (value: "granted" | "denied") => {
    setSaving(true);
    const pending = applyStudioAnalyticsPreference(value);
    if (value === "denied") {
      setPreference(readStudioAnalyticsPreference());
      onPreferenceChange();
    }
    await pending;
    setPreference(readStudioAnalyticsPreference());
    setSaving(false);
    onPreferenceChange();
  };

  if (mode === "settings") {
    const granted = preference === "granted";
    const denied = preference === "denied";
    return (
      <section className="studio-analytics-settings" aria-labelledby="studio-analytics-settings-title">
        <div>
          <strong id="studio-analytics-settings-title">Đo lường trải nghiệm Studio</strong>
          <p>
            {granted
              ? "Đang cho phép đo thời gian sử dụng đang hoạt động, màn hình và tính năng."
              : denied
                ? "Đo lường Studio đang tắt. LIVENTO không gửi dữ liệu sử dụng sản phẩm."
                : "Chưa có lựa chọn đo lường Studio."}
          </p>
        </div>
        <button
          type="button"
          className={granted ? "site-button site-button-outline" : "site-button site-button-primary"}
          disabled={saving}
          onClick={() => void choose(granted ? "denied" : "granted")}
        >
          {granted ? "Tắt đo lường Studio" : "Cho phép đo lường Studio"}
        </button>
      </section>
    );
  }

  return (
    <aside className="analytics-consent" aria-labelledby="studio-analytics-consent-title">
      <span className="analytics-consent-icon" aria-hidden="true">
        <ShieldCheck size={20} />
      </span>
      <div>
        <strong id="studio-analytics-consent-title">Đo lường để cải thiện Studio</strong>
        <p>
          Khi bạn đồng ý, LIVENTO có thể đo thời gian sử dụng đang hoạt động, màn hình và tính năng trong Studio. Chúng tôi không thu thập nội dung biểu mẫu hay nội dung khách hàng.
        </p>
      </div>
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
          Cho phép
        </button>
      </div>
    </aside>
  );
}
