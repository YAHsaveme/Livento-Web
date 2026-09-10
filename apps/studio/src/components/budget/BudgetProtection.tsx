import { AudioLines, FileText, ImageOff, VideoOff } from "lucide-react";
import type { BudgetPolicy } from "../../types";

export function BudgetProtection({ policy }: { policy: BudgetPolicy }) {
  const profile = policy.downgrade_profile;
  return (
    <div className="budget-protection-grid">
      <ProtectionItem icon={VideoOff} label="Video và khung hình" value="Tắt khi hạ cấp" />
      <ProtectionItem icon={ImageOff} label="Ảnh tạo sinh" value="Tắt khi hạ cấp" />
      <ProtectionItem
        icon={FileText}
        label="Văn bản"
        value={profile.preserve_text ? "Tiếp tục tạo" : "Tắt khi hạ cấp"}
      />
      <ProtectionItem
        icon={AudioLines}
        label="Âm thanh"
        value={profile.preserve_audio ? "Tiếp tục tạo" : "Tắt khi hạ cấp"}
      />
    </div>
  );
}

function ProtectionItem({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof VideoOff;
  label: string;
  value: string;
}) {
  return (
    <div className="budget-protection-item">
      <Icon size={18} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
