import type { AnalyticsOverview } from "../../types";

const number = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

export function AnalyticsKpis({ overview }: { overview: AnalyticsOverview }) {
  const completionRate =
    overview.streams_started > 0
      ? Math.round((overview.streams_completed / overview.streams_started) * 100)
      : 0;
  const failureRate =
    overview.ai_requests > 0 ? (overview.ai_failures / overview.ai_requests) * 100 : 0;
  const items = [
    {
      label: "Phiên đã bắt đầu",
      value: number.format(overview.streams_started),
      detail: `${completionRate}% hoàn tất`,
      tone: "good",
    },
    {
      label: "Lượt tương tác",
      value: number.format(overview.engagements),
      detail: `${number.format(overview.unique_viewers)} người xem`,
      tone: "info",
    },
    {
      label: "Lượt xử lý AI",
      value: number.format(overview.ai_requests),
      detail: `${failureRate.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% lỗi`,
      tone: failureRate > 3 ? "warn" : "good",
    },
    {
      label: "Thời lượng người dẫn AI",
      value: `${number.format(overview.gpu_seconds)} giây`,
      detail: `${number.format(overview.ai_requests)} lượt xử lý`,
      tone: "info",
    },
    {
      label: "Nội dung cần kiểm tra",
      value: number.format(overview.moderation_flags),
      detail: "Trong kỳ đang chọn",
      tone: overview.moderation_flags > 100 ? "warn" : "good",
    },
  ];

  return (
    <div className="analytics-kpis">
      {items.map((item) => (
        <div className={`analytics-kpi ${item.tone}`} key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          <small>{item.detail}</small>
        </div>
      ))}
    </div>
  );
}
