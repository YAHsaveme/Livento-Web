import type { ReactNode } from "react";
import { ChevronDown, MessageSquareText, MoreHorizontal, RefreshCcw, Wifi } from "lucide-react";
import liventoLogo from "../../assets/livento-logo.png";
import { moduleIcons } from "../icons";
import { connectionLabel } from "../labels";
import { modules } from "../mockData";
import type { BackendModule, BackendModuleKey, ConnectionMode } from "../types";
import { StatusPill } from "./common";

const primaryNavigation: Array<{ key: BackendModuleKey; label: string }> = [
  { key: "live-studio", label: "Studio" },
  { key: "ai-host", label: "Người dẫn AI" },
  { key: "products", label: "Sản phẩm" },
  { key: "analytics", label: "Kết quả" },
  { key: "workspace", label: "Cài đặt" },
];

const primaryKeys = new Set(primaryNavigation.map((item) => item.key));
const advancedModules = modules.filter(
  (item) =>
    !primaryKeys.has(item.key) &&
    !["assets", "audit", "command", "stream", "realtime"].includes(item.key),
);

export function Sidebar({
  activeModule,
  onSelect,
  connection,
  canOperate,
}: {
  activeModule: BackendModuleKey;
  onSelect: (key: BackendModuleKey) => void;
  connection: ConnectionMode;
  canOperate: boolean;
}) {
  return (
    <aside className="sidebar">
      <a className="brand-lockup" href="/" aria-label="Trang chủ LIVENTO">
        <span className="brand-mark" aria-hidden="true">
          <img src={liventoLogo} alt="" />
        </span>
        <span>
          LIVENTO<small>AI Livestream Studio</small>
        </span>
      </a>

      <nav className="module-nav" aria-label="Điều hướng Studio LIVENTO">
        {primaryNavigation.map((navigationItem) => {
          const item = modules.find((module) => module.key === navigationItem.key);
          if (!item) return null;
          const Icon = moduleIcons[navigationItem.key];
          return (
            <button
              type="button"
              key={navigationItem.key}
              className={navigationItem.key === activeModule ? "nav-item active" : "nav-item"}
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
        open={
          advancedModules.some((item) => item.key === activeModule) ||
          (canOperate && ["command", "stream", "realtime"].includes(activeModule))
        }
      >
        <summary>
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
            <details open={["command", "stream", "realtime"].includes(activeModule)}>
              <summary>Công cụ vận hành</summary>
              {modules
                .filter((item) => ["command", "stream", "realtime"].includes(item.key))
                .map((item) => (
                  <button
                    type="button"
                    className="nav-item"
                    key={item.key}
                    onClick={() => onSelect(item.key)}
                  >
                    {item.key === "realtime" ? "Hoạt động phiên" : item.label}
                  </button>
                ))}
            </details>
          )}
          {canOperate && (
            <a className="nav-item" href="/van-hanh-ai" target="_blank" rel="noopener">
              Vận hành AI
            </a>
          )}
          <a className="nav-item" href="/tro-giup" target="_blank" rel="noopener">
            Trung tâm trợ giúp
          </a>
        </div>
      </details>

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
    </aside>
  );
}

export function TopBar({
  connection,
  onFeedback,
  onRefresh,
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
        <details className="mobile-topbar-actions">
          <summary aria-label="Thêm thao tác">
            <MoreHorizontal size={20} />
          </summary>
          <div>
            <button type="button" onClick={onFeedback}>
              Góp ý cho LIVENTO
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
  return (
    <div className="module-header">
      <div>
        <div className="eyebrow">
          <Icon size={15} /> Khu vực làm việc
        </div>
        <h1>{module.label}</h1>
        <p>{module.description}</p>
      </div>
    </div>
  );
}
