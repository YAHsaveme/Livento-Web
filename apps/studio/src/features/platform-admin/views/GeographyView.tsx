import type { AnalyticsGeographySurfaceV2, AnalyticsGeographyV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { DataTable } from "../components/DataTable";
import { MetricCard } from "../components/MetricCard";

function GeographySurface({ title, data }: { title: string; data: AnalyticsGeographySurfaceV2 }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <p>Khu vực gần đúng theo cấp quốc gia/tỉnh hoặc vùng mà nguồn đo hỗ trợ.</p>
      <div className="platform-admin__metric-grid tw:grid tw:gap-4">
        <MetricCard label="Độ phủ khu vực" {...data.region_coverage_percent} unit="%" />
        <MetricCard
          label="Tổng sự kiện"
          availability={data.availability}
          value={data.total_events}
        />
        <MetricCard
          label="Đã xác định khu vực"
          availability={data.availability}
          value={data.covered_events}
        />
        <MetricCard
          label="Không xác định"
          availability={data.availability}
          value={data.unknown_events}
        />
      </div>
      {data.availability === "available" && data.regions.length ? (
        <DataTable
          caption={`Khu vực gần đúng - ${title}`}
          label={`Bảng khu vực gần đúng - ${title}`}
          rows={data.regions}
          rowKey={(row) => `${row.country_code}:${row.region_code}:${row.accuracy_class}`}
          columns={[
            {
              key: "country",
              label: "Quốc gia",
              render: (row) => row.country_code || "Không xác định",
            },
            {
              key: "region",
              label: "Tỉnh / khu vực",
              render: (row) => (
                <span className="platform-admin__wrap-text">
                  {row.region_name || row.region_code || "Không xác định"}
                </span>
              ),
            },
            { key: "events", label: "Lượt", render: (row) => row.events },
          ]}
        />
      ) : (
        <p>Chưa có dữ liệu khu vực gần đúng.</p>
      )}
    </section>
  );
}
export function GeographyView({ state }: { state: AdminQueryState<AnalyticsGeographyV2> }) {
  return (
    <section aria-labelledby="admin-geography-title">
      <h2 id="admin-geography-title">Khu vực</h2>
      <p>Website và Studio được trình bày riêng để tránh hiểu nhầm phạm vi đo.</p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <div className="platform-admin__geography-grid">
          <GeographySurface title="Website" data={state.data.website} />
          <GeographySurface title="Studio" data={state.data.studio} />
        </div>
      )}
    </section>
  );
}
