export const adminNavigationItems = [
  ["overview", "Tổng quan"],
  ["revenue", "Doanh thu & giao dịch"],
  ["media-orders", "Đơn ảnh và video"],
  ["plans", "Gói"],
  ["users", "Khách hàng"],
  ["merchants", "Cửa hàng"],
  ["customer-care", "Chăm sóc khách hàng"],
  ["web-analytics", "Website"],
  ["studio-usage", "Studio"],
  ["geography", "Khu vực"],
  ["livestream", "Livestream"],
  ["ai-quality", "Chất lượng AI"],
  ["live-sessions", "Phiên live treo"],
  ["tts-endpoint", "Máy chủ giọng nói"],
  ["notifications", "Thông báo"],
  ["credit-costs", "Ví & chi phí"],
  ["cost-tenants", "Chi phí theo gói & khách"],
  ["avatars", "Avatar"],
  ["account", "Mật khẩu quản trị"],
  ["authoring-settings", "Cấu hình kịch bản"],
  ["data-quality", "Chất lượng dữ liệu"],
  ["audit-security", "Nhật ký quản trị"],
  ["audit-rows", "Nhật ký chi tiết"],
] as const;

export type AdminNavigationItem = (typeof adminNavigationItems)[number];
/** Views reached from "Chăm sóc khách hàng" (tabs), not from the menu. */
export type AdminSubViewID = "feedback" | "survey";
export type AdminViewID = AdminNavigationItem[0] | AdminSubViewID;
export const fullNavigationItems = adminNavigationItems as readonly AdminNavigationItem[];

/** The menu entry that owns a view (tabs live under their parent). */
export const navigationOwner = (view: AdminViewID): AdminNavigationItem[0] =>
  view === "feedback" || view === "survey" ? "customer-care" : view;

/**
 * Views whose data producer may not exist yet. They stay out of the menu until the API actually
 * answers (see PlatformAdminDashboard), so a missing producer is never shown as an error.
 */
export const capabilityGatedViews = ["studio-usage", "geography"] as const;
export type CapabilityGatedView = (typeof capabilityGatedViews)[number];

const pick = (...ids: AdminNavigationItem[0][]) =>
  ids.map((id) => adminNavigationItems.find(([item]) => item === id)!);
// A null label is a single top-level entry: its own name is the heading.
export const adminNavigationGroups = [
  { id: "overview", label: null, items: pick("overview") },
  {
    id: "business",
    label: "Kinh doanh",
    items: pick("revenue", "media-orders", "plans", "users", "merchants", "customer-care"),
  },
  {
    id: "analytics",
    label: "Phân tích",
    items: pick("web-analytics", "studio-usage", "geography"),
  },
  {
    id: "operations",
    label: "Vận hành",
    items: pick("livestream", "live-sessions", "tts-endpoint", "ai-quality", "notifications"),
  },
  { id: "credit", label: null, items: pick("credit-costs", "cost-tenants") },
  {
    id: "system",
    label: "Hệ thống",
    items: pick(
      "avatars",
      "account",
      "authoring-settings",
      "data-quality",
      "audit-security",
      "audit-rows",
    ),
  },
] as const;

export function AdminNavigation({
  active: activeView,
  onChange,
  items = adminNavigationItems,
}: {
  active: AdminViewID;
  onChange: (view: AdminViewID) => void;
  items?: readonly AdminNavigationItem[];
}) {
  const active = navigationOwner(activeView);
  const groups = adminNavigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(([id]) => items.some(([included]) => included === id)),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <nav className="platform-admin__navigation" aria-label="Khu vực quản trị">
      <div className="platform-admin__navigation-groups">
        {groups.map((group) => (
          <section
            key={group.id}
            aria-labelledby={group.label ? `admin-nav-${group.id}` : undefined}
            aria-label={group.label ? undefined : group.items[0][1]}
          >
            {group.label ? (
              <h2 className="platform-admin__navigation-group-label" id={`admin-nav-${group.id}`}>
                {group.label}
              </h2>
            ) : null}
            <ul>
              {group.items.map(([id, label]) => (
                <li key={id}>
                  <button
                    data-admin-view={id}
                    type="button"
                    aria-current={active === id ? "page" : undefined}
                    onClick={() => onChange(id)}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <label className="platform-admin__navigation-compact">
        Khu vực quản trị
        <select value={active} onChange={(event) => onChange(event.target.value as AdminViewID)}>
          {groups.map((group) =>
            group.label ? (
              <optgroup key={group.id} label={group.label}>
                {group.items.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ) : (
              group.items.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))
            ),
          )}
        </select>
      </label>
    </nav>
  );
}
