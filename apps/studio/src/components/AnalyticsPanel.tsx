import { ChartNoAxesCombined, DatabaseZap, RefreshCw, RadioTower } from "lucide-react";
import type {
  AnalyticsBreakdownItem,
  AnalyticsCostReport,
  AnalyticsLatencyReport,
  AnalyticsMetric,
  AnalyticsOverview,
  AnalyticsTimeSeries,
  AnalyticsViewerReport,
} from "../types";
import { ActionButton, Panel } from "./common";
import { AnalyticsBreakdown } from "./analytics/AnalyticsBreakdown";
import { AnalyticsKpis } from "./analytics/AnalyticsKpis";
import { AnalyticsOperationalMetrics } from "./analytics/AnalyticsOperationalMetrics";
import { AnalyticsTrend } from "./analytics/AnalyticsTrend";
import { WebTrafficAnalytics } from "./analytics/WebTrafficAnalytics";
import type { WebTrafficReport } from "../types";

export function AnalyticsPanel({
  overview,
  series,
  usage,
  platforms,
  viewers,
  latency,
  cost,
  webTraffic,
  metric,
  busy,
  onMetric,
  onReload,
}: {
  overview: AnalyticsOverview;
  series: AnalyticsTimeSeries;
  usage: AnalyticsBreakdownItem[];
  platforms: AnalyticsBreakdownItem[];
  viewers: AnalyticsViewerReport;
  latency: AnalyticsLatencyReport;
  cost: AnalyticsCostReport;
  webTraffic: WebTrafficReport | "error" | null;
  metric: AnalyticsMetric;
  busy: boolean;
  onMetric: (metric: AnalyticsMetric) => void;
  onReload: () => void;
}) {
  return (
    <div className="analytics-layout">
      <div className="analytics-period">
        <span>7 ngày gần nhất</span>
        <small>
          {new Date(overview.from).toLocaleDateString("vi-VN")} -{" "}
          {new Date(overview.to).toLocaleDateString("vi-VN")}
        </small>
        <ActionButton
          icon={RefreshCw}
          label="Làm mới"
          busy={busy}
          onClick={onReload}
          variant="secondary"
          compact
        />
      </div>
      <WebTrafficAnalytics report={webTraffic} onRetry={onReload} />
      <AnalyticsKpis overview={overview} />
      <AnalyticsOperationalMetrics viewers={viewers} latency={latency} cost={cost} />
      <Panel title="Xu hướng vận hành" icon={ChartNoAxesCombined}>
        <AnalyticsTrend series={series} metric={metric} onMetric={onMetric} />
      </Panel>
      <div className="analytics-breakdown-grid">
        <Panel title="Tương tác theo nền tảng" icon={RadioTower}>
          <AnalyticsBreakdown items={platforms} kind="platform" />
        </Panel>
        <Panel title="Tài nguyên AI đã dùng" icon={DatabaseZap}>
          <AnalyticsBreakdown items={usage} kind="usage" />
        </Panel>
      </div>
    </div>
  );
}
