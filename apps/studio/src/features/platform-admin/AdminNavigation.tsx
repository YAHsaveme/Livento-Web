export const adminNavigationItems = [
  ["overview", "Tổng quan"],
  ["revenue", "Doanh thu & giao dịch"],
  ["users", "Khách hàng"],
  ["merchants", "Doanh nghiệp"],
  ["feedback", "Phản hồi"],
  ["customer-care", "Chăm sóc khách hàng"],
  ["web-analytics", "Website"],
  ["studio-usage", "Mức sử dụng Studio"],
  ["realtime", "Đang hoạt động"],
  ["geography", "Khu vực"],
  ["livestream", "Livestream"],
  ["ai-quality", "Chất lượng AI"],
  ["credit-costs", "Chi phí & tín dụng"],
  ["data-quality", "Chất lượng dữ liệu"],
  ["avatars", "Avatar"],
  ["audit-security", "Nhật ký & bảo mật"],
] as const;

export type AdminNavigationItem = (typeof adminNavigationItems)[number];
export type AdminViewID = AdminNavigationItem[0];
export const businessNavigationItems = adminNavigationItems.slice(
  0,
  6,
) as readonly AdminNavigationItem[];
export const growthNavigationItems = adminNavigationItems.slice(
  0,
  10,
) as readonly AdminNavigationItem[];
export const fullNavigationItems = adminNavigationItems as readonly AdminNavigationItem[];

export const adminNavigationGroups = [
  { id: "business", label: "Kinh doanh", items: adminNavigationItems.slice(0, 6) },
  { id: "growth", label: "Tăng trưởng", items: adminNavigationItems.slice(6, 10) },
  { id: "operations", label: "Sản phẩm & vận hành", items: adminNavigationItems.slice(10, 13) },
  { id: "governance", label: "Quản trị", items: adminNavigationItems.slice(13) },
] as const;

export function AdminNavigation({
  active,
  onChange,
  items = adminNavigationItems,
}: {
  active: AdminViewID;
  onChange: (view: AdminViewID) => void;
  items?: readonly AdminNavigationItem[];
}) {
  return (
    <nav className="platform-admin__navigation" aria-label="Khu vực quản trị">
      <div className="platform-admin__navigation-groups">
        {adminNavigationGroups.map((group) => (
          <section key={group.id} aria-labelledby={`admin-nav-${group.id}`}>
            <h2 className="platform-admin__navigation-group-label" id={`admin-nav-${group.id}`}>
              {group.label}
            </h2>
            <ul>
              {group.items
                .filter(([id]) => items.some(([included]) => included === id))
                .map(([id, label]) => (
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
          {adminNavigationGroups.map((group) => (
            <optgroup key={group.id} label={group.label}>
              {group.items
                .filter(([id]) => items.some(([included]) => included === id))
                .map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
    </nav>
  );
}
