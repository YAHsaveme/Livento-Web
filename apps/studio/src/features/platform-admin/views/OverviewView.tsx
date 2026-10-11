import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";
import liventoLogo from "../livento-admin-brand";
import { vnd } from "../components/metricFormatting";
import { buildOverviewModel, realtimeContextLabel, type OverviewSources } from "./overviewModel";

function datetime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

const transactionStatuses = [
  ["paid_count", "Đã thanh toán"],
  ["pending", "Đang chờ"],
  ["failed", "Thất bại"],
  ["cancelled", "Đã hủy"],
  ["expired", "Hết hạn"],
] as const;

function chartDate(value: string) {
  return new Date(value).toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function OverviewView({
  sources,
  range,
  periodLabel,
  clockMs,
}: {
  sources: OverviewSources;
  range: { from: string; to: string };
  periodLabel: string;
  clockMs: number;
}) {
  const model = buildOverviewModel(sources);
  const loading = model.cards.some((card) => card.availability === "loading");
  const settled = !loading;
  const measured = model.cards.filter((card) => card.availability === "available").length;
  const realtimeAt = sources.realtime.kind === "ready" ? sources.realtime.data.now : null;
  const realtimeContext = realtimeContextLabel(sources.realtime);
  const realtimeStale = realtimeAt ? clockMs - Date.parse(realtimeAt) > 60_000 : false;
  const revenueData = sources.revenue.kind === "ready" ? sources.revenue.data : null;
  const revenuePoints =
    sources.revenue.kind === "ready"
      ? sources.revenue.data.series.map((point) => ({
          label: chartDate(point.at),
          value: point.revenue_vnd,
        }))
      : [];

  const revenueTrend = revenuePoints.map((point) => point.value);

  return (
    <section className="platform-admin__overview" aria-labelledby="admin-overview-title">
      <header className="platform-admin__overview-heading tw:grid tw:gap-3">
        <div className="platform-admin__overview-brand-mark" aria-hidden="true">
          <img src={liventoLogo} alt="" width={88} height={88} />
        </div>
        <p className="platform-admin__eyebrow">Tình hình kinh doanh</p>
        <h2 id="admin-overview-title">Tổng quan kinh doanh</h2>
        <p>Theo dõi doanh thu, giao dịch, người dùng và phản hồi của LIVENTO trong một màn hình.</p>
        <div className="platform-admin__overview-context">
          <p>
            Khoảng thời gian:{" "}
            <strong>
              {datetime(range.from)} – {datetime(range.to)}
            </strong>
          </p>
          <p>
            Trạng thái dữ liệu:{" "}
            <strong>
              {realtimeContext}
              {sources.realtime.kind === "ready" ? " (giờ Việt Nam)" : ""}
            </strong>
          </p>
          {realtimeStale ? (
            <p className="platform-admin__overview-stale">
              Dữ liệu trạng thái đã cũ. Hãy tải lại để xác minh.
            </p>
          ) : null}
        </div>
      </header>

      {settled ? (
        <p className="platform-admin__sr-only" role="status">
          Đã tải xong. {measured} trên {model.cards.length} chỉ số đã cập nhật.
        </p>
      ) : null}

      <div className="platform-admin__metric-grid tw:grid tw:gap-4" aria-busy={loading}>
        {model.cards.map((card) => (
          <MetricCard
            key={card.id}
            label={card.label}
            value={card.value}
            availability={card.availability}
            helper={card.helper}
            format={card.format === "vnd" ? vnd : undefined}
            trend={card.id === "paid_revenue" ? revenueTrend : undefined}
          />
        ))}
      </div>

      <section
        className="platform-admin__revenue-overview"
        aria-labelledby="admin-revenue-trend-title"
      >
        <div className="platform-admin__section-heading">
          <div>
            <p className="platform-admin__eyebrow">Doanh thu LIVENTO</p>
            <h3 id="admin-revenue-trend-title">Xu hướng doanh thu · {periodLabel}</h3>
          </div>
          <p>
            Khoản thu dịch vụ LIVENTO, tách biệt với GMV doanh nghiệp. Chưa xác nhận quy tắc hoàn
            tiền và thời điểm ghi nhận.
          </p>
        </div>
        {sources.revenue.kind !== "ready" ? (
          <AdminState kind={sources.revenue.kind === "idle" ? "loading" : sources.revenue.kind} />
        ) : revenuePoints.length > 0 ? (
          <TrendChart
            title={`Xu hướng doanh thu · ${periodLabel}`}
            points={revenuePoints}
            valueLabel="Doanh thu (VND)"
            format={vnd}
          />
        ) : (
          <p className="platform-admin__empty-inline">Chưa có dữ liệu xu hướng doanh thu.</p>
        )}
      </section>

      <section
        className="platform-admin__status-breakdown"
        aria-labelledby="admin-transaction-status-title"
      >
        <div className="platform-admin__section-heading">
          <div>
            <p className="platform-admin__eyebrow">Giao dịch LIVENTO</p>
            <h3 id="admin-transaction-status-title">Trạng thái giao dịch · {periodLabel}</h3>
          </div>
          <p>Số giao dịch theo từng trạng thái thanh toán đã ghi nhận.</p>
        </div>
        {revenueData ? (
          <ul className="platform-admin__status-list">
            {transactionStatuses.map(([key, label]) => {
              const value = revenueData[key];
              const share =
                value !== null && revenueData.transactions !== null && revenueData.transactions > 0
                  ? Math.min(100, (value / revenueData.transactions) * 100)
                  : 0;
              return (
                <li key={key} data-status={key}>
                  <span className="platform-admin__status-label">{label}</span>
                  <strong>
                    {value === null
                      ? "Chưa có dữ liệu"
                      : new Intl.NumberFormat("vi-VN").format(value)}
                  </strong>
                  <span className="platform-admin__status-track" aria-hidden="true">
                    <span style={{ width: `${share}%` }} />
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <AdminState
            kind={
              sources.revenue.kind === "idle" || sources.revenue.kind === "ready"
                ? "loading"
                : sources.revenue.kind
            }
          />
        )}
      </section>

      <section className="platform-admin__attention" aria-labelledby="admin-attention-title">
        <h3 id="admin-attention-title">Cần chú ý</h3>
        <ul>
          {model.notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      </section>
    </section>
  );
}
