import { MetricCard } from "../components/MetricCard";
import { vnd } from "../components/metricFormatting";
import {
  buildOverviewModel,
  realtimeContextLabel,
  type OverviewSources,
} from "./overviewModel";

function datetime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

export function OverviewView({
  sources,
  range,
  clockMs,
}: {
  sources: OverviewSources;
  range: { from: string; to: string };
  clockMs: number;
}) {
  const model = buildOverviewModel(sources);
  const loading = model.cards.some((card) => card.availability === "loading");
  const settled = !loading;
  const measured = model.cards.filter((card) => card.availability === "available").length;
  const realtimeAt = sources.realtime.kind === "ready" ? sources.realtime.data.now : null;
  const realtimeContext = realtimeContextLabel(sources.realtime);
  const realtimeStale = realtimeAt ? clockMs - Date.parse(realtimeAt) > 60_000 : false;

  return (
    <section className="platform-admin__overview" aria-labelledby="admin-overview-title">
      <header className="platform-admin__overview-heading">
        <p className="platform-admin__eyebrow">Tình hình kinh doanh</p>
        <h2 id="admin-overview-title">Tổng quan kinh doanh</h2>
        <p>Xem nhanh doanh thu, khách hàng và mức sử dụng LIVENTO trong khoảng thời gian đã chọn.</p>
        <div className="platform-admin__overview-context">
          <p>
            Khoảng thời gian: <strong>{datetime(range.from)} – {datetime(range.to)}</strong>
          </p>
          <p>
            Trạng thái gần thời gian thực:{" "}
            <strong>
              {realtimeContext}
              {sources.realtime.kind === "ready" ? " (giờ Việt Nam)" : ""}
            </strong>
          </p>
          {realtimeStale ? <p className="platform-admin__overview-stale">Dữ liệu gần thời gian thực đã cũ. Hãy tải lại để xác minh.</p> : null}
        </div>
      </header>

      {settled ? (
        <p className="platform-admin__sr-only" role="status">
          Đã tải xong. {measured} trên {model.cards.length} chỉ số đã cập nhật.
        </p>
      ) : null}
      <div className="platform-admin__metric-grid" aria-busy={loading}>
        {model.cards.map((card) => (
          <MetricCard
            key={card.id}
            label={card.label}
            value={card.value}
            availability={card.availability}
            helper={card.helper}
            format={card.format === "vnd" ? vnd : undefined}
          />
        ))}
      </div>

      <section className="platform-admin__attention" aria-labelledby="admin-attention-title">
        <h3 id="admin-attention-title">Cần chú ý</h3>
        <ul>
          {model.notices.map((notice) => <li key={notice}>{notice}</li>)}
        </ul>
      </section>
    </section>
  );
}
