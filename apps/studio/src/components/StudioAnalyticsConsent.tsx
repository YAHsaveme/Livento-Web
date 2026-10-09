import { useState } from "react";
import { applyStudioAnalyticsPreference, readStudioAnalyticsPreference } from "../analytics/productUsage";

export function StudioAnalyticsConsent({ onPreferenceChange }: { onPreferenceChange(): void }) {
  const [preference, setPreference] = useState(readStudioAnalyticsPreference);
  const [saving, setSaving] = useState(false);
  if (preference !== "unset") return null;
  const choose = async (value: "granted" | "denied") => {
    setSaving(true);
    await applyStudioAnalyticsPreference(value);
    setPreference(readStudioAnalyticsPreference());
    setSaving(false);
    onPreferenceChange();
  };
  return (
    <aside aria-label="Quyền đo lường Studio">
      <p>Cho phép đo thời gian sử dụng đang hoạt động, màn hình và tính năng trong Studio?
        Chúng tôi không thu thập nội dung biểu mẫu hay nội dung khách hàng.</p>
      <button type="button" disabled={saving} onClick={() => void choose("granted")}>Cho phép</button>
      <button type="button" disabled={saving} onClick={() => void choose("denied")}>Không cho phép</button>
    </aside>
  );
}
