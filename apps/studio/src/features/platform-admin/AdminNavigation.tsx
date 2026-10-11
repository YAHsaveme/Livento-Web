export const adminNavigationItems = [
  ["overview", "Tổng quan"],
  ["revenue", "Doanh thu & giao dịch"],
  ["users", "Người dùng"],
  ["merchants", "Doanh nghiệp"],
  ["feedback", "Phản hồi"],
  ["web-analytics", "Website"],
  ["studio-usage", "Mức sử dụng Studio"],
  ["realtime", "Đang hoạt động"],
  ["geography", "Khu vực"],
  ["livestream", "Livestream"],
  ["ai-quality", "Chất lượng AI"],
  ["credit-costs", "Chi phí & tín dụng"],
  ["data-quality", "Chất lượng dữ liệu"],
  ["audit-security", "Nhật ký & bảo mật"],
] as const;

export type AdminNavigationItem = (typeof adminNavigationItems)[number];
export type AdminViewID = AdminNavigationItem[0];
export const businessNavigationItems = adminNavigationItems.slice(0, 5) as readonly AdminNavigationItem[];
export const growthNavigationItems = adminNavigationItems.slice(0, 9) as readonly AdminNavigationItem[];
export const fullNavigationItems = adminNavigationItems as readonly AdminNavigationItem[];

const navigationGroups: { label: string; ids: readonly AdminViewID[] }[] = [
  { label: "Kinh doanh", ids: ["overview", "revenue", "users", "merchants", "feedback"] },
  { label: "Phân tích", ids: ["web-analytics", "studio-usage", "realtime", "geography"] },
  { label: "Vận hành", ids: ["livestream", "ai-quality", "credit-costs"] },
  { label: "Hệ thống", ids: ["data-quality", "audit-security"] },
];

export function AdminNavigation({
  active,
  onChange,
  items = adminNavigationItems,
}: {
  active: AdminViewID;
  onChange: (view: AdminViewID) => void;
  items?: readonly AdminNavigationItem[];
}) {
  const visible = new Map<AdminViewID, string>(items.map(([id, label]) => [id, label]));
  return (
    <nav className="platform-admin__navigation" aria-label="Khu vực quản trị">
      <div className="platform-admin__navigation-groups">
        {navigationGroups.map((group) => {
          const groupItems = group.ids.flatMap((id) => {
            const label = visible.get(id);
            return label ? [[id, label] as const] : [];
          });
          if (!groupItems.length) return null;
          return (
            <section className="platform-admin__navigation-group" key={group.label} aria-label={group.label}>
              <p className="platform-admin__navigation-group-label">{group.label}</p>
              <div className="platform-admin__navigation-tabs">
                {groupItems.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={active === id ? "page" : undefined}
                    onClick={() => onChange(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <label className="platform-admin__navigation-compact">
        Khu vực quản trị
        <select value={active} onChange={(event) => onChange(event.target.value as AdminViewID)}>
          {items.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
