import type { AnalyticsMetric, AnalyticsTimeSeries } from "../../types";

const metricLabels: Record<AnalyticsMetric, string> = {
  streams_started: "Phiên bắt đầu",
  engagements: "Tương tác",
  ai_requests: "Lượt AI",
  ai_failures: "Lỗi AI",
  gpu_seconds: "Thời lượng người dẫn AI",
  tokens: "Lượt xử lý nội dung",
  moderation_flags: "Nội dung cần kiểm tra",
  usage: "Mức sử dụng",
};

export function AnalyticsTrend({
  series,
  metric,
  onMetric,
}: {
  series: AnalyticsTimeSeries;
  metric: AnalyticsMetric;
  onMetric: (metric: AnalyticsMetric) => void;
}) {
  const maximum = Math.max(1, ...series.points.map((point) => point.value));
  return (
    <div className="analytics-trend">
      <div className="analytics-metric-select" role="group" aria-label="Chỉ số biểu đồ">
        {(
          ["engagements", "ai_requests", "gpu_seconds", "moderation_flags"] as AnalyticsMetric[]
        ).map((item) => (
          <button
            type="button"
            className={item === metric ? "active" : ""}
            key={item}
            onClick={() => onMetric(item)}
          >
            {metricLabels[item]}
          </button>
        ))}
      </div>
      <div className="analytics-bars">
        {series.points.map((point) => (
          <div
            className="analytics-bar-column"
            key={point.timestamp}
            title={`${metricLabels[metric]}: ${point.value.toLocaleString("vi-VN")}`}
          >
            <strong>
              {point.value.toLocaleString("vi-VN", {
                notation: "compact",
                maximumFractionDigits: 1,
              })}
            </strong>
            <div className="analytics-bar-track">
              <span style={{ height: `${Math.max(4, (point.value / maximum) * 100)}%` }} />
            </div>
            <small>
              {new Date(point.timestamp).toLocaleDateString("vi-VN", {
                day: "2-digit",
                month: "2-digit",
              })}
            </small>
          </div>
        ))}
      </div>
    </div>
  );
}
