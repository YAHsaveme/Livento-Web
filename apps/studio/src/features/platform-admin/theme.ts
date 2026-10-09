export type AdminThemePreference = "system" | "light" | "dark";
export type ResolvedAdminTheme = "light" | "dark";

const storageKey = "livento.platform_admin.theme";
const preferences = new Set<AdminThemePreference>(["system", "light", "dark"]);

function isPreference(value: unknown): value is AdminThemePreference {
  return typeof value === "string" && preferences.has(value as AdminThemePreference);
}

export function readAdminThemePreference(): AdminThemePreference {
  try {
    const value = window.localStorage.getItem(storageKey);
    return isPreference(value) ? value : "system";
  } catch {
    return "system";
  }
}

export function setAdminThemePreference(value: AdminThemePreference): void {
  if (!isPreference(value)) throw new Error("INVALID_ADMIN_THEME");
  try {
    window.localStorage.setItem(storageKey, value);
  } catch {
    // Theme still works in-memory at the component layer when storage is unavailable.
  }
}

export function resolveAdminTheme(
  preference: AdminThemePreference,
  systemDark: boolean,
): ResolvedAdminTheme {
  if (preference === "light" || preference === "dark") return preference;
  return systemDark ? "dark" : "light";
}
