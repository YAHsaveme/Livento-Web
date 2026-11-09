import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import {
  Activity,
  Bot,
  ChevronDown,
  LifeBuoy,
  MessageSquareText,
  MoreHorizontal,
  RefreshCcw,
  Wifi,
} from "lucide-react";
import { moduleIcons } from "../icons";
import { connectionLabel } from "../labels";
import { modules } from "../mockData";
import type { BackendModule, BackendModuleKey, ConnectionMode } from "../types";
import { publicSiteHref } from "../site/publicSite";
import { StatusPill } from "./common";

const primaryNavigation: Array<{ key: BackendModuleKey; label: string }> = [
  { key: "live-studio", label: "Studio" },
  { key: "ai-host", label: "Người dẫn AI" },
  { key: "products", label: "Sản phẩm" },
  { key: "analytics", label: "Kết quả" },
  { key: "workspace", label: "Cài đặt" },
];

const primaryKeys = new Set(primaryNavigation.map((item) => item.key));

function dismissDisclosure(event: KeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== "Escape" || !event.currentTarget.open) return;
  event.preventDefault();
  event.stopPropagation();
  event.currentTarget.open = false;
  event.currentTarget.querySelector<HTMLElement>(":scope > summary")?.focus();
}
const advancedModules = modules.filter(
  (item) =>
    !primaryKeys.has(item.key) &&
    !["assets", "audit", "command", "stream", "realtime", "media-orders"].includes(item.key),
);

const moduleHeaderArt: Partial<Record<BackendModuleKey, string>> = {
  "ai-host": "/assets/livento/visual/studio-ai-host-voice.webp",
  products: "/assets/livento/visual/studio-script-products.webp",
  analytics: "/assets/livento/visual/studio-analytics.webp",
  platform: "/assets/livento/visual/studio-operator-commerce.webp",
  moderation: "/assets/livento/visual/studio-operator-commerce.webp",
  workspace: "/assets/livento/visual/studio-fashion-operator.webp",
};

export function Sidebar({
  activeModule,
  onSelect,
  connection,
  canOperate,
  accountControls,
  showMediaOrders = false,
}: {
  activeModule: BackendModuleKey;
  onSelect: (key: BackendModuleKey) => void;
  connection: ConnectionMode;
  canOperate: boolean;
  accountControls?: ReactNode;
  /** Only when the API says media orders are on (GET .../media-orders/config). */
  showMediaOrders?: boolean;
}) {
  const navigation = showMediaOrders
    ? [
        ...primaryNavigation.slice(0, 3),
        { key: "media-orders" as const, label: "Đặt ảnh/video" },
        ...primaryNavigation.slice(3),
      ]
    : primaryNavigation;
  const moduleNavRef = useRef<HTMLElement>(null);

  // On narrow screens the primary tabs live in a horizontal scroller; keep the active tab inside
  // it (scrollLeft only, so the page never jumps vertically).
  useEffect(() => {
    const rail = moduleNavRef.current;
    const active = rail?.querySelector<HTMLElement>(".nav-item.active");
    if (!rail || !active || rail.scrollWidth <= rail.clientWidth) return;
    const railBox = rail.getBoundingClientRect();
    const tabBox = active.getBoundingClientRect();
    const inset = 8;
    if (tabBox.left < railBox.left + inset) rail.scrollLeft -= railBox.left + inset - tabBox.left;
    else if (tabBox.right > railBox.right - inset)
      rail.scrollLeft += tabBox.right - (railBox.right - inset);
  }, [activeModule]);

  return (
    <aside className="sidebar">
      <a className="brand-lockup" href={publicSiteHref()} aria-label="Trang chủ LIVENTO">
        <span className="brand-mark lv-logo-treatment" aria-hidden="true">
          <img src="/brand/official/livento-logoAsset-3.svg" alt="" width={33} height={42} />
        </span>
        <span>
          LIVENTO<small>AI Livestream Studio</small>
        </span>
      </a>

      <div className="sidebar-navigation-region">
        <nav ref={moduleNavRef} className="module-nav" aria-label="Điều hướng Studio LIVENTO">
          {navigation.map((navigationItem) => {
            const item = modules.find((module) => module.key === navigationItem.key);
            if (!item) return null;
            const Icon = moduleIcons[navigationItem.key];
            return (
              <button
                type="button"
                key={navigationItem.key}
                className={navigationItem.key === activeModule ? "nav-item active" : "nav-item"}
                aria-current={navigationItem.key === activeModule ? "page" : undefined}
                aria-label={navigationItem.label}
                title={item.description}
                onClick={() => onSelect(navigationItem.key)}
              >
                <Icon size={18} />
                <span>{navigationItem.label}</span>
              </button>
            );
          })}
        </nav>

        <details
          className="advanced-nav"
          onKeyDown={dismissDisclosure}
          open={
            advancedModules.some((item) => item.key === activeModule) ||
            (canOperate && ["command", "stream", "realtime"].includes(activeModule))
          }
        >
          <summary aria-label="Quản lý nâng cao">
            <MoreHorizontal size={18} />
            <span>Quản lý nâng cao</span>
            <ChevronDown size={15} />
          </summary>
          <div>
            {advancedModules.map((item) => {
              const Icon = moduleIcons[item.key];
              return (
                <button
                  type="button"
                  key={item.key}
                  className={item.key === activeModule ? "nav-item active" : "nav-item"}
                  onClick={() => onSelect(item.key)}
                  title={item.description}
                >
                  <Icon size={17} />
                  <span>{item.key === "moderation" ? "Bình luận cần duyệt" : item.label}</span>
                </button>
              );
            })}
            {canOperate && (
              <details
                className="advanced-nav-group"
                onKeyDown={dismissDisclosure}
                open={["command", "stream", "realtime"].includes(activeModule)}
              >
                <summary>
                  <MoreHorizontal size={17} />
                  <span>Công cụ vận hành</span>
                  <ChevronDown size={15} />
                </summary>
                {modules
                  .filter((item) => ["command", "stream", "realtime"].includes(item.key))
                  .map((item) => {
                    const Icon = moduleIcons[item.key];
                    const label = item.key === "realtime" ? "Hoạt động phiên" : item.label;
                    return (
                      <button
                        type="button"
                        className="nav-item"
                        key={item.key}
                        aria-label={label}
                        title={item.description}
                        onClick={() => onSelect(item.key)}
                      >
                        <Icon size={17} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
              </details>
            )}
            {canOperate && (
              <a className="nav-item" href="/van-hanh-ai" target="_blank" rel="noopener">
                <Activity size={17} aria-hidden="true" />
                <span>Vận hành AI</span>
              </a>
            )}
            <a className="nav-item" href="/tro-giup" target="_blank" rel="noopener">
              <LifeBuoy size={17} aria-hidden="true" />
              <span>Trung tâm trợ giúp</span>
            </a>
          </div>
        </details>
      </div>

      <div className="sidebar-footer">
        <div className={`connection-tile ${connection}`}>
          <Wifi size={18} />
          <span>
            {connection === "connected"
              ? "LIVENTO đang hoạt động"
              : connection === "checking"
                ? "Đang kiểm tra kết nối"
                : connection === "mock"
                  ? "Chế độ xem thử"
                  : "Chưa thể kết nối"}
          </span>
        </div>
        {accountControls}
      </div>
    </aside>
  );
}

export function TopBar({
  connection,
  onFeedback,
  onRefresh,
  onSupport,
  notifications,
  accountControls,
  credit,
}: {
  connection: ConnectionMode;
  notifications?: ReactNode;
  accountControls?: ReactNode;
  credit?: ReactNode;
  onFeedback: () => void;
  onRefresh: () => void;
  onSupport: () => void;
}) {
  return (
    <header className="topbar">
      <div className="search-shell">Studio</div>
      <div className="top-actions">
        <button
          className="feedback-topbar-action"
          type="button"
          onClick={onFeedback}
          aria-label="Góp ý cho LIVENTO"
          title="Góp ý cho LIVENTO"
        >
          <MessageSquareText size={17} />
          <span>Góp ý cho LIVENTO</span>
        </button>
        <button
          className="icon-action"
          type="button"
          aria-label="Làm mới trạng thái hệ thống"
          onClick={onRefresh}
          title="Làm mới trạng thái hệ thống"
        >
          <RefreshCcw size={18} />
        </button>
        {credit}
        {notifications}
        {accountControls}
        <details className="mobile-topbar-actions" onKeyDown={dismissDisclosure}>
          <summary aria-label="Thêm thao tác">
            <MoreHorizontal size={20} />
          </summary>
          <div>
            <button type="button" onClick={onFeedback}>
              Góp ý cho LIVENTO
            </button>
            <button type="button" onClick={onSupport}>
              <Bot size={17} aria-hidden="true" /> Trợ lý AI LIVENTO
            </button>
            <button type="button" onClick={onRefresh}>
              Làm mới trạng thái
            </button>
          </div>
        </details>
        <StatusPill
          label={connectionLabel(connection)}
          tone={connection === "connected" ? "good" : "warn"}
        />
      </div>
    </header>
  );
}

export function ModuleHeader({ module }: { module: BackendModule }) {
  const Icon = moduleIcons[module.key];
  const art = moduleHeaderArt[module.key];
  return (
    <div className="module-header">
      <div>
        <div className="module-header-heading">
          <span className="module-header-icon" aria-hidden="true">
            <Icon size={20} />
          </span>
          <h1>{module.label}</h1>
        </div>
        <p>{module.description}</p>
      </div>
      {art ? (
        <img
          className="module-header-art"
          src={art}
          width={720}
          height={480}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
        />
      ) : null}
    </div>
  );
}
