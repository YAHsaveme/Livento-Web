import type { Dashboard, Metric } from "../contracts";
import { AdminState } from "../components/AdminState";
import { FreshnessBadge } from "../components/FreshnessBadge";
import { MetricCard } from "../components/MetricCard";
import { formatCreditMinutes } from "../creditFormat";

export type LegacyDashboardViewState =
  | { kind: "ready"; data: Dashboard }
  | { kind: "loading" | "forbidden" | "disabled" | "unavailable" };

export interface LegacyMetricDefinition {
  id: string;
  label: string;
  helper?: string;
  /** The source value is minutes; show it as live minutes. */
  credit?: boolean;
}

const units: Record<Metric["unit"], string> = {
  count: "",
  ms: "ms",
  minutes: "phút",
  "USD/minute": "USD/phút",
  USD: "USD",
  percent: "%",
};

export function LegacyOperationalMetricGrid({
  state,
  items,
  unavailableNote,
}: {
  state: LegacyDashboardViewState;
  items: readonly LegacyMetricDefinition[];
  /** Replaces the generic "feature off" block when the aggregate source is simply not available. */
  unavailableNote?: string;
}) {
  if (state.kind !== "ready")
    return unavailableNote && state.kind === "disabled" ? (
      <p role="note">{unavailableNote}</p>
    ) : (
      <AdminState kind={state.kind} />
    );
  const byID = new Map(state.data.metrics.map((metric) => [metric.id, metric]));
  const generatedAt = Date.parse(state.data.generated_at);
  const stale = !Number.isFinite(generatedAt) || Date.now() - generatedAt > 60_000;
  const generatedLabel = Number.isFinite(generatedAt)
    ? new Date(generatedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : undefined;
  return (
    <>
      <FreshnessBadge stale={stale} generatedAt={generatedLabel} />
      <div className="platform-admin__metric-grid">
        {items.map((item) => {
          const metric = byID.get(item.id);
          if (!metric)
            return (
              <MetricCard
                key={item.id}
                label={item.label}
                availability="unknown"
                value={null}
                helper={item.helper}
              />
            );
          return (
            <MetricCard
              key={item.id}
              label={item.label}
              availability={metric.availability}
              value={metric.value}
              unit={item.credit ? "phút live" : units[metric.unit] || undefined}
              format={item.credit ? formatCreditMinutes : undefined}
              helper={item.helper}
            />
          );
        })}
      </div>
    </>
  );
}
