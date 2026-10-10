export const adminNavigationItems = [
  ["overview", "Tổng quan"],
  ["revenue", "Doanh thu & giao dịch"],
  ["users", "Khách hàng"],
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
      <div className="platform-admin__navigation-tabs">
        {items.map(([id, label]) => (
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
