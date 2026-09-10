import { Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { BudgetPolicy, BudgetPolicyUpdate } from "../../types";
import { ActionButton, Toggle } from "../common";

export function BudgetPolicyForm({
  policy,
  busy,
  onSave,
}: {
  policy: BudgetPolicy;
  busy: boolean;
  onSave: (update: BudgetPolicyUpdate) => void;
}) {
  const [enabled, setEnabled] = useState(policy.enabled);
  const [monthlyLimit, setMonthlyLimit] = useState(Number(policy.monthly_limit_usd));
  const [downgradePercent, setDowngradePercent] = useState(policy.downgrade_threshold_bps / 100);
  const [lockPercent, setLockPercent] = useState(policy.lock_threshold_bps / 100);
  const [ttlMinutes, setTTLMinutes] = useState(policy.reservation_ttl_seconds / 60);
  const [preserveText, setPreserveText] = useState(policy.downgrade_profile.preserve_text);
  const [preserveAudio, setPreserveAudio] = useState(policy.downgrade_profile.preserve_audio);

  useEffect(() => {
    setEnabled(policy.enabled);
    setMonthlyLimit(Number(policy.monthly_limit_usd));
    setDowngradePercent(policy.downgrade_threshold_bps / 100);
    setLockPercent(policy.lock_threshold_bps / 100);
    setTTLMinutes(policy.reservation_ttl_seconds / 60);
    setPreserveText(policy.downgrade_profile.preserve_text);
    setPreserveAudio(policy.downgrade_profile.preserve_audio);
  }, [policy]);

  const validation = useMemo(() => {
    if (!Number.isFinite(monthlyLimit) || monthlyLimit < 0)
      return "Hạn mức phải lớn hơn hoặc bằng 0.";
    if (downgradePercent <= 0 || downgradePercent >= lockPercent)
      return "Ngưỡng hạ cấp phải thấp hơn ngưỡng khóa.";
    if (lockPercent > 100) return "Ngưỡng khóa không được vượt quá 100%.";
    if (ttlMinutes < 1 || ttlMinutes > 1440) return "Thời gian giữ chỗ phải từ 1 đến 1.440 phút.";
    if (!preserveText && !preserveAudio) return "Cần giữ lại đầu ra văn bản hoặc âm thanh.";
    return "";
  }, [downgradePercent, lockPercent, monthlyLimit, preserveAudio, preserveText, ttlMinutes]);

  function submit() {
    if (validation) return;
    onSave({
      enabled,
      monthly_limit_usd: monthlyLimit.toFixed(6),
      downgrade_threshold_bps: Math.round(downgradePercent * 100),
      lock_threshold_bps: Math.round(lockPercent * 100),
      reservation_ttl_seconds: Math.round(ttlMinutes * 60),
      downgrade_profile: {
        ...policy.downgrade_profile,
        disable_video: true,
        disable_images: true,
        disable_frames: true,
        preserve_text: preserveText,
        preserve_audio: preserveAudio,
      },
      expected_version: policy.version,
    });
  }

  return (
    <div className="budget-policy-form">
      <div className="toggle-line">
        <span>Áp dụng chính sách</span>
        <Toggle checked={enabled} onChange={setEnabled} label={enabled ? "Đang bật" : "Đang tắt"} />
      </div>
      <div className="form-grid">
        <label>
          Hạn mức tháng (USD)
          <input
            type="number"
            min="0"
            step="1"
            value={monthlyLimit}
            onChange={(event) => setMonthlyLimit(event.target.valueAsNumber)}
          />
        </label>
        <label>
          Giữ chỗ (phút)
          <input
            type="number"
            min="1"
            max="1440"
            step="1"
            value={ttlMinutes}
            onChange={(event) => setTTLMinutes(event.target.valueAsNumber)}
          />
        </label>
        <label>
          Ngưỡng hạ cấp (%)
          <input
            type="number"
            min="1"
            max="99"
            step="1"
            value={downgradePercent}
            onChange={(event) => setDowngradePercent(event.target.valueAsNumber)}
          />
        </label>
        <label>
          Ngưỡng khóa (%)
          <input
            type="number"
            min="2"
            max="100"
            step="1"
            value={lockPercent}
            onChange={(event) => setLockPercent(event.target.valueAsNumber)}
          />
        </label>
      </div>
      <div className="budget-preserve-row">
        <Toggle checked={preserveText} onChange={setPreserveText} label="Giữ văn bản" />
        <Toggle checked={preserveAudio} onChange={setPreserveAudio} label="Giữ âm thanh" />
      </div>
      <div className="budget-form-footer">
        <span className={validation ? "form-error" : "form-version"}>
          {validation || `Phiên bản chính sách ${policy.version}`}
        </span>
        <ActionButton
          icon={Save}
          label="Lưu chính sách"
          busy={busy}
          disabled={Boolean(validation)}
          onClick={submit}
        />
      </div>
    </div>
  );
}
