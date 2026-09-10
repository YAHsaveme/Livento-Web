import { CheckCircle2, Loader2, type LucideIcon } from "lucide-react";
import type React from "react";
import type { LiveMetric } from "../types";

export function Panel({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="panel">
      <header className="panel-title">
        <span>
          <Icon size={17} /> {title}
        </span>
        {action}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function ActionButton({
  icon: Icon,
  label,
  busy,
  onClick,
  variant = "primary",
  compact = false,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  busy?: boolean;
  onClick: () => void;
  variant?: "primary" | "secondary" | "danger";
  compact?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`action-button ${variant} ${compact ? "compact" : ""}`}
      disabled={busy || disabled}
      onClick={onClick}
    >
      {busy ? <Loader2 className="spin" size={16} /> : <Icon size={16} />}
      <span>{label}</span>
    </button>
  );
}

export function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "good" | "warn" | "danger" | "info";
}) {
  return <span className={`status-pill ${tone}`}>{label}</span>;
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span />
      {label}
    </label>
  );
}

export function ListRow({
  title,
  subtitle,
  meta,
  icon: Icon,
}: {
  title: string;
  subtitle: string;
  meta: string;
  icon: LucideIcon;
}) {
  return (
    <div className="list-row">
      <Icon size={18} />
      <div>
        <strong>{title}</strong>
        <span>{subtitle}</span>
      </div>
      <small>{meta}</small>
    </div>
  );
}

export function MetricTile({ metric }: { metric: LiveMetric }) {
  return (
    <div className={`metric-tile ${metric.tone}`}>
      <span>{metric.label}</span>
      <strong>{metric.value}</strong>
      <small>{metric.change}</small>
    </div>
  );
}

export function BudgetBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="budget-bar">
      <div>
        <span>{label}</span>
        <strong>{value}%</strong>
      </div>
      <div className="bar-track">
        <span style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <div className="empty-state">
      <Icon size={28} />
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  );
}

export function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <span>
      <CheckCircle2 size={16} />
      {children}
    </span>
  );
}
