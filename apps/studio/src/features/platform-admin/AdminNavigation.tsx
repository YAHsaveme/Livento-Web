import { useState, type RefObject } from "react";
import {
  Bell,
  ChartNoAxesColumn,
  CircleUser,
  Clapperboard,
  Database,
  FileClock,
  Globe,
  Headset,
  KeyRound,
  Layers,
  LayoutDashboard,
  MapPin,
  Mic,
  MonitorPlay,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Receipt,
  Search,
  SearchX,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  TriangleAlert,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import liventoLogo from "./livento-admin-brand";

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
  ["credit-costs", "Số dư ví"],
  ["cost-tenants", "Chi phí theo gói & khách"],
  ["avatars", "Avatar"],
  ["account", "Mật khẩu quản trị"],
  ["authoring-settings", "Cấu hình hệ thống"],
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
// Seven business groups over the same 23 view ids. Every group has a heading, so the sidebar,
// the icon rail and the drawer all read the same way.
export const adminNavigationGroups = [
  { id: "overview", label: "Tổng quan", items: pick("overview") },
  { id: "content", label: "Đơn hàng nội dung", items: pick("media-orders") },
  {
    id: "support",
    label: "Khách hàng & hỗ trợ",
    items: pick("users", "merchants", "customer-care"),
  },
  {
    id: "revenue",
    label: "Doanh thu & thanh toán",
    items: pick("revenue", "plans", "credit-costs", "cost-tenants"),
  },
  {
    id: "analytics",
    label: "Phân tích",
    items: pick("web-analytics", "studio-usage", "geography", "ai-quality"),
  },
  {
    id: "operations",
    label: "Vận hành",
    items: pick("livestream", "live-sessions", "tts-endpoint", "notifications"),
  },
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

const navigationIcons: Record<AdminNavigationItem[0], LucideIcon> = {
  overview: LayoutDashboard,
  revenue: Receipt,
  "media-orders": Clapperboard,
  plans: Layers,
  users: Users,
  merchants: Store,
  "customer-care": Headset,
  "web-analytics": Globe,
  "studio-usage": MonitorPlay,
  geography: MapPin,
  livestream: Radio,
  "ai-quality": Sparkles,
  "live-sessions": TriangleAlert,
  "tts-endpoint": Mic,
  notifications: Bell,
  "credit-costs": Wallet,
  "cost-tenants": ChartNoAxesColumn,
  avatars: CircleUser,
  account: KeyRound,
  "authoring-settings": Settings,
  "data-quality": Database,
  "audit-security": ShieldCheck,
  "audit-rows": FileClock,
};

/** Diacritic-insensitive, so "don anh" finds "Đơn ảnh và video". */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase();

export type AdminNavigationDrawer = {
  open: boolean;
  modal: boolean;
  close: (restoreFocus?: boolean) => void;
  closeRef: RefObject<HTMLButtonElement | null>;
  panelRef: RefObject<HTMLElement | null>;
};

export function AdminNavigation({
  active: activeView,
  onChange,
  items = adminNavigationItems,
  theme = "light",
  drawer,
}: {
  active: AdminViewID;
  onChange: (view: AdminViewID) => void;
  items?: readonly AdminNavigationItem[];
  theme?: "light" | "dark";
  drawer?: AdminNavigationDrawer;
}) {
  const active = navigationOwner(activeView);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const needle = fold(search.trim());
  const visible = adminNavigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(([id]) => items.some(([included]) => included === id)),
    }))
    .filter((group) => group.items.length > 0);
  const groups = visible
    .map((group) => ({
      ...group,
      items: needle ? group.items.filter(([, label]) => fold(label).includes(needle)) : group.items,
    }))
    .filter((group) => group.items.length > 0);
  return (
    <>
      <nav
        aria-label="Khu vực quản trị"
        id="admin-navigation-panel"
        ref={drawer?.panelRef}
        className="platform-admin__navigation"
        data-collapsed={collapsed ? "true" : "false"}
        data-open={drawer?.open ? "true" : "false"}
        role={drawer?.modal ? "dialog" : undefined}
        aria-modal={drawer?.modal ? true : undefined}
      >
        <div className="platform-admin__nav-head">
          <a href="/" className="platform-admin__nav-brand" aria-label="LIVENTO">
            <span className="platform-admin__nav-logo">
              <img src={liventoLogo(theme)} alt="" width={30} height={38} />
            </span>
            <span className="platform-admin__nav-brand-text">
              <strong>LIVENTO</strong>
              <small>Quản trị hệ thống</small>
            </span>
          </a>
          <button
            type="button"
            ref={drawer?.closeRef}
            className="platform-admin__nav-close"
            aria-label="Đóng menu quản trị"
            onClick={() => drawer?.close()}
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <div className="platform-admin__nav-search">
          <Search aria-hidden="true" size={16} />
          <input
            type="search"
            value={search}
            aria-label="Tìm mục quản trị"
            placeholder="Tìm mục quản trị"
            autoComplete="off"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="platform-admin__navigation-groups">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`admin-nav-${group.id}`}>
              <h2 className="platform-admin__navigation-group-label" id={`admin-nav-${group.id}`}>
                {group.label}
              </h2>
              <ul>
                {group.items.map(([id, label]) => {
                  const Icon = navigationIcons[id];
                  return (
                    <li key={id}>
                      <button
                        data-admin-view={id}
                        type="button"
                        title={label}
                        aria-current={active === id ? "page" : undefined}
                        onClick={() => onChange(id)}
                      >
                        <Icon aria-hidden="true" size={20} />
                        <span className="platform-admin__nav-label">{label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {needle && groups.length === 0 ? (
            <p className="platform-admin__nav-empty" role="status">
              <SearchX aria-hidden="true" size={18} />
              Không có mục nào khớp &ldquo;{search.trim()}&rdquo;.
            </p>
          ) : null}
        </div>
        <label className="platform-admin__navigation-compact">
          Khu vực quản trị
          <select value={active} onChange={(event) => onChange(event.target.value as AdminViewID)}>
            {visible.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.items.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="platform-admin__nav-foot">
          <button
            type="button"
            className="platform-admin__nav-collapse"
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" size={20} />
            ) : (
              <PanelLeftClose aria-hidden="true" size={20} />
            )}
            <span className="platform-admin__nav-label">Thu gọn thanh bên</span>
          </button>
        </div>
      </nav>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="platform-admin__nav-backdrop"
        data-open={drawer?.open ? "true" : "false"}
        onClick={() => drawer?.close()}
      />
    </>
  );
}
