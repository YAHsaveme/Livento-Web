import type {
  AnalyticsDataQualityV2,
  AnalyticsQualitySurfaceV2,
  FoundationMetricV2,
  FoundationAvailability,
  CostInput,
  TimestampValue,
} from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { DataTable } from "../components/DataTable";
import { formatAdminMetric, metricStateLabel } from "../components/metricFormatting";

const datetime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
function formatConfiguredRate(availability: CostInput["availability"], value: number | null) {
  const formatted = formatAdminMetric(availability, value);
  // Significant digits preserve positive USD/minute rates; scientific notation bounds tiny output.
  return availability === "available" && value !== null && value > 0
    ? new Intl.NumberFormat("vi-VN", {
        maximumSignificantDigits: 6,
        notation: value < 0.000001 ? "scientific" : "standard",
      }).format(value)
    : formatted;
}
function timestamp(value: TimestampValue) {
  return value.availability === "available" && value.value !== null
    ? datetime(value.value)
    : metricStateLabel(value.availability);
}
function availabilityLabel(value: FoundationAvailability) {
  return value === "partial"
    ? "Dữ liệu một phần (partial)"
    : `${metricStateLabel(value)} (${value})`;
}
const kinds: Record<FoundationMetricV2["measurement_kind"], string> = {
  observed: "Quan sát thực tế",
  derived: "Tính từ dữ liệu nguồn",
  configured_estimate: "Ước tính cấu hình",
  unsupported: "Chưa có phép đo",
  manual: "Nhập thủ công",
};
const categories: Record<FoundationMetricV2["category"], string> = {
  website: "Website",
  studio: "Studio",
  geography: "Khu vực",
  livestream: "Livestream",
  presentation: "Trình bày",
  manual: "Thủ công",
  operability: "Vận hành",
};
const names: Record<string, string> = {
  website_users: "Khách truy cập website",
  website_sessions: "Phiên website",
  website_session_frequency: "Tần suất website",
  website_returning_visitors: "Khách quay lại",
  website_engagement: "Tương tác website",
  website_realtime: "Website gần thời gian thực",
  website_acquisition: "Nguồn truy cập",
  website_to_signup_conversion: "Website đến đăng ký",
  studio_users: "Người dùng Studio",
  studio_sessions: "Phiên Studio",
  studio_engagement: "Tương tác Studio",
  studio_session_frequency: "Tần suất Studio",
  studio_retention_d7: "Giữ chân Studio sau 7 ngày",
  studio_realtime: "Studio gần thời gian thực",
  studio_active_shops: "Cửa hàng dùng Studio",
  website_geo_coverage: "Độ phủ khu vực website",
  studio_geo_coverage: "Độ phủ khu vực Studio",
  livestream_concurrency: "Livestream đồng thời",
  successful_sessions_count: "Phiên kinh doanh thành công",
  failed_sessions_count: "Phiên kinh doanh thất bại",
  ai_live_hours_per_shop_week: "Giờ AI live mỗi cửa hàng mỗi tuần",
  time_to_first_live_ms: "Thời gian đến live đầu tiên",
  comment_answer_correctness_rate: "Độ đúng của câu trả lời",
  shops_live_week4: "Cửa hàng live tuần thứ tư",
  live_retention_week4: "Giữ chân live tuần thứ tư",
  trial_paid_status: "Trạng thái dùng thử / trả phí",
  trial_to_paid_conversion: "Dùng thử đến trả phí",
  provider_cost_per_live_minute: "Chi phí thực tế mỗi phút live",
  configured_provider_rate_per_minute: "Đơn giá cấu hình mỗi phút",
  sean_ellis_score: "Điểm Sean Ellis",
  voice_score: "Điểm giọng nói",
  request_volume: "Lượng yêu cầu",
  request_error_rate: "Tỷ lệ lỗi yêu cầu",
  request_latency_p95_ms: "Độ trễ yêu cầu p95",
  dependency_health: "Sức khỏe dịch vụ phụ thuộc",
  queue_delivery_drop_rate: "Tỷ lệ mất thông điệp",
  service_saturation: "Mức bão hòa dịch vụ",
  service_freshness: "Độ mới dịch vụ",
  website_source_freshness: "Độ mới nguồn website",
  studio_source_freshness: "Độ mới nguồn Studio",
  llm_error_rate: "Tỷ lệ lỗi LLM",
  tts_error_rate: "Tỷ lệ lỗi giọng nói",
  lemonslice_error_rate: "Tỷ lệ lỗi LemonSlice",
  slo_error_budget: "Ngân sách lỗi dịch vụ",
};
function QualitySurface({ title, data }: { title: string; data: AnalyticsQualitySurfaceV2 }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <p>
        Thời điểm nhận sự kiện gần nhất (giờ Việt Nam): {timestamp(data.latest_ingested_event_at)}
      </p>
      <p>
        Thời điểm xảy ra sự kiện gần nhất (giờ Việt Nam): {timestamp(data.latest_occurred_event_at)}
      </p>
      <p>
        Độ mới tính từ nguồn; độ trễ ghi nhận là khoảng cách giữa lúc xảy ra và lúc nhận sự kiện.
        Hai số đo này khác độ phủ người dùng.
      </p>
      <div className="platform-admin__metric-grid">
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
      <p>
        Nguồn tín hiệu hoạt động (heartbeat):{" "}
        {data.heartbeat_producer_available.availability === "available"
          ? data.heartbeat_producer_available.value === 1
            ? "Có nguồn"
            : "Chưa có nguồn"
          : metricStateLabel(data.heartbeat_producer_available.availability)}
        . Có nguồn heartbeat không chứng minh mọi người dùng đều được đo.
      </p>
      <details>
        <summary>Phạm vi và lý do thiếu dữ liệu {title}</summary>
        <p>
          Chỉ phản ánh phạm vi dữ liệu được nguồn xác nhận: {data.coverage_scope}. Không đại diện
          cho mọi lượt truy cập hoặc mọi tài khoản.
        </p>
        <dl>
          {(
            [
              ["Lần nhận sự kiện", data.latest_ingested_event_at],
              ["Lần xảy ra sự kiện", data.latest_occurred_event_at],
              ["Độ mới nguồn", data.source_freshness_seconds],
              ["Độ trễ nhận", data.average_ingestion_lag_seconds],
              ["Nguồn heartbeat", data.heartbeat_producer_available],
              ["Độ phủ khu vực", data.region_coverage_percent],
              ["Độ phủ đồng ý đo", data.consented_event_coverage],
              ["Trùng", data.duplicate_events],
              ["Bị từ chối", data.rejected_events],
            ] as const
          ).map(([label, metric]) => (
            <div key={label}>
              <dt>
                {label}: {availabilityLabel(metric.availability)}
              </dt>
              <dd className="platform-admin__wrap-text">
                {metric.reason || "Nguồn không cung cấp lý do bổ sung."}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

export function DataQualityView({ state }: { state: AdminQueryState<AnalyticsDataQualityV2> }) {
  return (
    <section className="platform-admin__business-data" aria-labelledby="admin-data-quality-title">
      <h2 id="admin-data-quality-title">Chất lượng dữ liệu</h2>
      <p>
        Giúp biết số liệu có đủ mới và đủ độ phủ hay chưa. Website và Studio được đánh giá riêng.
      </p>
      {state.kind !== "ready" ? (
        <AdminState kind={state.kind === "idle" ? "loading" : state.kind} />
      ) : (
        <>
          <div className="platform-admin__quality-grid">
            <QualitySurface title="Website" data={state.data.website} />
            <QualitySurface title="Studio" data={state.data.studio} />
          </div>
          <h3>Danh mục chỉ số ({state.data.metric_catalog.length})</h3>
          <p>
            Dữ liệu một phần (partial): danh mục còn nguồn chưa hoàn chỉnh. Mốc TARGET là mục tiêu
            tham chiếu, không phải kết quả đo. Ước tính cấu hình không phải chi phí thực tế hay
            doanh thu.
          </p>
          <DataTable
            caption="Danh mục chỉ số và tình trạng nguồn"
            label="Bảng danh mục chỉ số"
            rows={state.data.metric_catalog}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "name",
                label: "Chỉ số",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {names[row.id] ?? row.id}
                    <details>
                      <summary>Mã chỉ số</summary>
                      {row.id}
                    </details>
                  </div>
                ),
              },
              {
                key: "kind",
                label: "Loại / nhóm / đơn vị",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {kinds[row.measurement_kind]} ({row.measurement_kind})<br />
                    {categories[row.category]} ({row.category}) · {row.unit}
                  </div>
                ),
              },
              {
                key: "value",
                label: "Kết quả / trạng thái",
                render: (row) => (
                  <span>
                    {row.availability === "available"
                      ? `${row.measurement_kind === "configured_estimate" ? "Ước tính cấu hình: " : ""}${row.measurement_kind === "configured_estimate" && row.unit === "USD/minute" ? formatConfiguredRate("available", row.value) : formatAdminMetric("available", row.value)} ${row.unit}`
                      : availabilityLabel(row.availability)}
                  </span>
                ),
              },
              {
                key: "target",
                label: "Mục tiêu tham chiếu",
                render: (row) =>
                  row.target === undefined
                    ? "Không có mục tiêu tham chiếu"
                    : `TARGET ${row.target_operator === "gte" ? "≥" : "≤"} ${row.target} ${row.unit}`,
              },
              {
                key: "source",
                label: "Nguồn và giải thích",
                render: (row) => (
                  <details className="platform-admin__wrap-text">
                    <summary>Lý do, nguồn và độ phủ</summary>
                    <dl>
                      <dt>Lý do</dt>
                      <dd>{row.reason || "Nguồn không cung cấp lý do bổ sung."}</dd>
                      <dt>Nguồn</dt>
                      <dd>{row.source}</dd>
                      <dt>Đường dẫn nguồn</dt>
                      <dd>{row.source_route}</dd>
                      <dt>Phạm vi</dt>
                      <dd>{row.coverage_scope}</dd>
                      <dt>Nguồn còn thiếu</dt>
                      <dd>{row.producer_gap || "Nguồn không báo thiếu thành phần."}</dd>
                      <dt>Chỉ số bị chặn</dt>
                      <dd>
                        {row.blocked_cards.length
                          ? row.blocked_cards.join(", ")
                          : "Không có chỉ số bị chặn được khai báo."}
                      </dd>
                      <dt>Sự kiện nguồn gần nhất (giờ Việt Nam)</dt>
                      <dd>
                        {timestamp(row.latest_source_event_at)} ·{" "}
                        {row.latest_source_event_at.reason}
                      </dd>
                      <dt>Độ mới nguồn (giây)</dt>
                      <dd>
                        {formatAdminMetric(
                          row.source_freshness_seconds.availability,
                          row.source_freshness_seconds.value,
                        )}{" "}
                        · {row.source_freshness_seconds.reason}
                      </dd>
                    </dl>
                    {row.inputs ? (
                      <>
                        <p>Đầu vào ước tính cấu hình (USD/phút):</p>
                        <ul>
                          {row.inputs.map((input) => (
                            <li key={input.provider}>
                              {input.provider}:{" "}
                              {formatConfiguredRate(input.availability, input.value)} {input.unit} ·{" "}
                              {input.provenance} · {input.reason}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </details>
                ),
              },
            ]}
          />
          <details>
            <summary>Thời điểm tổng hợp danh mục</summary>
            <p>
              Phiên bản {state.data.contract_version} · {state.data.availability} ·{" "}
              {state.data.reason}
            </p>
            <p>
              Tổng hợp lúc {datetime(state.data.observed_at)} (giờ Việt Nam). Múi giờ nguồn:{" "}
              {state.data.time_zone}. Đây là lúc tổng hợp danh mục, không phải lúc nguồn phát sinh
              sự kiện.
            </p>
            <p>
              Khoảng chọn: {datetime(state.data.window.from)} – {datetime(state.data.window.to)}{" "}
              (giờ Việt Nam).
            </p>
          </details>
        </>
      )}
    </section>
  );
}
