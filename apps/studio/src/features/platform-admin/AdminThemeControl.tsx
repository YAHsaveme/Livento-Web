import type { AdminThemePreference } from "./theme";

const choices: { value: AdminThemePreference; label: string }[] = [
  { value: "system", label: "Hệ thống" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
];

export function AdminThemeControl({
  preference,
  onChange,
}: {
  preference: AdminThemePreference;
  onChange: (value: AdminThemePreference) => void;
}) {
  return (
    <fieldset className="platform-admin__theme-control" aria-label="Giao diện">
      <legend>Giao diện</legend>
      <div className="platform-admin__theme-options">
        {choices.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={preference === value}
            onClick={() => onChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
