import { Moon, Sun } from "lucide-react";
import type { AdminThemePreference, ResolvedAdminTheme } from "./theme";

export function AdminThemeControl({
  theme,
  onChange,
}: {
  theme: ResolvedAdminTheme;
  onChange: (value: AdminThemePreference) => void;
}) {
  const isDark = theme === "dark";
  const label = isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
  return (
    <button
      type="button"
      className="platform-admin__theme-control"
      aria-label={label}
      title={label}
      onClick={() => onChange(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun aria-hidden="true" size={20} /> : <Moon aria-hidden="true" size={20} />}
    </button>
  );
}
