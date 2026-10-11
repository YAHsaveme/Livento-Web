import type { AnalyticsDataQualityV2, AnalyticsQualitySurfaceV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";

function QualitySurface({ title, data }: { title: string; data: AnalyticsQualitySurfaceV2 }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <div className="platform-admin__metric-grid tw:grid tw:gap-4">
        <MetricCard label="Độ mới của dữ liệu" {...data.source_freshness_seconds} unit="giây" />
        <MetricCard
          label="Độ trễ ghi nhận trung bình"
          {...data.average_ingestion_lag_seconds}
          unit="giây"
        />
        <MetricCard label="Độ phủ khu vực gần đúng" {...data.region_coverage_percent} unit="%" />
        <MetricCard
          label="Độ phủ sự kiện đã đồng ý đo"
          {...data.consented_event_coverage}
          unit="%"
        />
        <MetricCard label="Sự kiện trùng" {...data.duplicate_events} />
        <MetricCard label="Sự kiện bị từ chối" {...data.rejected_events} />
      </div>
    </section>
  );
}

export function DataQualityView({ state }: { state: AdminQueryState<AnalyticsDataQualityV2> }) {
  return (
    <section aria-labelledby="admin-data-quality-title">
      <h2 id="admin-data-quality-title">Chất lượng dữ liệu</h2>
      <p>
        Giúp biết số liệu có đủ mới và đủ độ phủ hay chưa. Website và Studio được đánh giá riêng.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <div className="platform-admin__quality-grid">
          <QualitySurface title="Website" data={state.data.website} />
          <QualitySurface title="Studio" data={state.data.studio} />
        </div>
      )}
    </section>
  );
}
