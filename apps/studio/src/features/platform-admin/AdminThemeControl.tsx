import type { AdminThemePreference } from "./theme";

const choices: { value: AdminThemePreference; label: string; description: string }[] = [
  { value: "system", label: "Hệ thống", description: "Theo cài đặt sáng hoặc tối của thiết bị" },
  { value: "light", label: "Sáng", description: "Nền sáng, độ tương phản cao" },
  { value: "dark", label: "Tối", description: "Nền tối, giảm chói trong môi trường thiếu sáng" },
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
        {choices.map(({ value, label, description }) => (
          <button
            key={value}
            type="button"
            aria-pressed={preference === value}
            aria-label={`${label}: ${description}`}
            onClick={() => onChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
