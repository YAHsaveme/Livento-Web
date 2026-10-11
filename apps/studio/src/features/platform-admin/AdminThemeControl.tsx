import { Moon, Sun, type LucideIcon } from "lucide-react";
import type { AdminThemePreference } from "./theme";

const choices: {
  value: AdminThemePreference;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  { value: "light", label: "Sáng", description: "Nền sáng, độ tương phản cao", icon: Sun },
  {
    value: "dark",
    label: "Tối",
    description: "Nền tối, giảm chói trong môi trường thiếu sáng",
    icon: Moon,
  },
];

export function AdminThemeControl({
  preference,
  onChange,
}: {
  preference: AdminThemePreference;
  onChange: (value: AdminThemePreference) => void;
}) {
  return (
    <fieldset className="platform-admin__theme-control">
      <legend>Giao diện</legend>
      <div className="platform-admin__theme-options">
        {choices.map(({ value, label, description, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={preference === value}
            aria-label={`${label}: ${description}`}
            title={`${label}: ${description}`}
            onClick={() => onChange(value)}
          >
            <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}
