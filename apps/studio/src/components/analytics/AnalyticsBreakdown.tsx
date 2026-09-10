import type { AnalyticsBreakdownItem } from "../../types";

const usageLabels: Record<string, string> = {
  tokens: "Token AI",
  gpu_seconds: "Thời lượng GPU",
  tts_seconds: "Thời lượng giọng nói",
  recording_seconds: "Thời lượng ghi hình",
};
const platformLabels: Record<string, string> = {
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
  api: "Kênh riêng",
};

export function AnalyticsBreakdown({
  items,
  kind,
}: {
  items: AnalyticsBreakdownItem[];
  kind: "usage" | "platform";
}) {
  const maximum = Math.max(1, ...items.map((item) => item.quantity));
  const labels = kind === "usage" ? usageLabels : platformLabels;
  return (
    <div className="analytics-breakdown">
      {items.map((item) => (
        <div className="analytics-breakdown-row" key={item.key}>
          <div>
            <strong>{labels[item.key] ?? item.key}</strong>
            <span>{item.events.toLocaleString("vi-VN")} sự kiện</span>
          </div>
          <div className="analytics-progress">
            <span style={{ width: `${(item.quantity / maximum) * 100}%` }} />
          </div>
          <b>
            {item.quantity.toLocaleString("vi-VN", {
              notation: "compact",
              maximumFractionDigits: 1,
            })}
          </b>
        </div>
      ))}
    </div>
  );
}
