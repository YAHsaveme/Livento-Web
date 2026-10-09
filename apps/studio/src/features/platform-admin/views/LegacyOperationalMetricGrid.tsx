import type { Dashboard, Metric } from "../contracts";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";

export type LegacyDashboardViewState =
  | { kind: "ready"; data: Dashboard }
  | { kind: "loading" | "forbidden" | "disabled" | "unavailable" };

export interface LegacyMetricDefinition {
  id: string;
  label: string;
  helper?: string;
}

const units: Record<Metric["unit"], string> = {
  count: "",
  ms: "ms",
  minutes: "phút",
  "USD/minute": "USD/phút",
  USD: "USD",
  percent: "%",
};

export function LegacyOperationalMetricGrid({ state, items }: {
  state: LegacyDashboardViewState;
  items: readonly LegacyMetricDefinition[];
}) {
  if (state.kind !== "ready") return <AdminState kind={state.kind} />;
  const byID = new Map(state.data.metrics.map((metric) => [metric.id, metric]));
  return <div className="platform-admin__metric-grid">
    {items.map((item) => {
      const metric = byID.get(item.id);
      if (!metric) return <MetricCard key={item.id} label={item.label} availability="unknown" value={null} helper={item.helper} />;
      return <MetricCard key={item.id} label={item.label} availability={metric.availability} value={metric.value} unit={units[metric.unit] || undefined} helper={item.helper} />;
    })}
  </div>;
}
