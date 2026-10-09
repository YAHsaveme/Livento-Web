import { MetricCard } from "../components/MetricCard";
import { vnd } from "../components/metricFormatting";
import { buildOverviewModel, type OverviewSources } from "./overviewModel";

export function OverviewView({ sources }: { sources: OverviewSources }) {
  const model = buildOverviewModel(sources);
  return (
    <section className="platform-admin__overview" aria-labelledby="admin-overview-title">
      <header className="platform-admin__overview-heading">
        <p className="platform-admin__eyebrow">Tình hình kinh doanh</p>
        <h2 id="admin-overview-title">Tổng quan kinh doanh</h2>
        <p>Xem nhanh doanh thu, khách hàng và mức sử dụng LIVENTO trong khoảng thời gian đã chọn.</p>
      </header>

      <div className="platform-admin__metric-grid">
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
