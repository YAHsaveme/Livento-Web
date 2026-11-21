import type { ReactNode } from "react";
import {
  Activity,
  Banknote,
  CalendarRange,
  Clock3,
  MessageSquareText,
  MonitorPlay,
  Radio,
  Receipt,
  TriangleAlert,
  UserPlus,
  Users,
  Globe,
} from "lucide-react";
import { MetricCard } from "../components/MetricCard";
import { TrendChart } from "../components/TrendChart";
import { DataTable } from "../components/DataTable";
import { metricStateLabel } from "../components/metricFormatting";
import { vnd } from "../components/metricFormatting";
import {
  buildOverviewModel,
  realtimeContextLabel,
  type OverviewCardID,
  type OverviewSources,
} from "./overviewModel";

// Presentation only: one decorative icon per existing card id.
const cardIcons: Record<OverviewCardID, ReactNode> = {
  paid_revenue: <Banknote size={20} />,
  paid_transactions: <Receipt size={20} />,
  total_users: <Users size={20} />,
  new_users: <UserPlus size={20} />,
  studio_active_users: <MonitorPlay size={20} />,
  website_visitors: <Globe size={20} />,
  studio_online: <Activity size={20} />,
  livestream_live: <Radio size={20} />,
  successful_lives: <Radio size={20} />,
  feedback_count: <MessageSquareText size={20} />,
};

function datetime(value: string) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

export function OverviewView({
  sources,
  range,
  clockMs,
  activity = null,
}: {
  sources: OverviewSources;
  range: { from: string; to: string };
  clockMs: number;
  /** "Đang hoạt động" block; the caller renders it only when its data source answered. */
  activity?: ReactNode;
}) {
  const revenueTrend =
    sources.revenue.kind === "ready"
      ? sources.revenue.data.series.map((point) => point.revenue_vnd)
      : [];
  const model = buildOverviewModel(sources);
  const loading = model.cards.some((card) => card.availability === "loading");
  const settled = !loading;
  const measured = model.cards.filter((card) => card.availability === "available").length;
  const realtimeAt = sources.realtime.kind === "ready" ? sources.realtime.data.now : null;
  const realtimeContext = realtimeContextLabel(sources.realtime);
  const realtimeStale = realtimeAt ? clockMs - Date.parse(realtimeAt) > 60_000 : false;

  return (
    <section
      className="platform-admin__overview platform-admin__business-data"
      aria-labelledby="admin-overview-title"
    >
      <header className="platform-admin__overview-heading">
        <p className="platform-admin__eyebrow">Tình hình kinh doanh</p>
        <h2 id="admin-overview-title">Tổng quan kinh doanh</h2>
        <div className="platform-admin__overview-context">
          <p>
            <CalendarRange aria-hidden="true" size={16} />
            <span>
              Khoảng thời gian:{" "}
              <strong>
                {datetime(range.from)} – {datetime(range.to)}
              </strong>
            </span>
          </p>
          {sources.realtime.kind === "ready" ? (
            <p>
              <Clock3 aria-hidden="true" size={16} />
              <span>
                Đang hoạt động: <strong>{realtimeContext} (giờ Việt Nam)</strong>
              </span>
            </p>
          ) : null}
          {realtimeStale ? (
            <p className="platform-admin__overview-stale">
              <TriangleAlert aria-hidden="true" size={16} />
              <span>Dữ liệu gần thời gian thực đã cũ. Hãy tải lại để xác minh.</span>
            </p>
          ) : null}
        </div>
      </header>

      <section className="platform-admin__attention" aria-labelledby="admin-attention-title">
        <h3 id="admin-attention-title">
          <TriangleAlert aria-hidden="true" size={18} />
          Cần chú ý
        </h3>
        <ul>
          {model.notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      </section>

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
            trend={card.id === "paid_revenue" ? revenueTrend : undefined}
            icon={cardIcons[card.id]}
          />
        ))}
      </div>

      {activity}

      <section className="platform-admin__overview-trends" aria-label="Xu hướng kinh doanh">
        {sources.revenue.kind === "ready" && sources.revenue.data.series.length ? (
          <TrendChart
            title="Xu hướng doanh thu"
            valueLabel="Doanh thu (VND)"
            format={vnd}
            points={sources.revenue.data.series.map((point) => ({
              label: datetime(point.at),
              value: point.revenue_vnd,
            }))}
          />
        ) : (
          <p>Chưa có dữ liệu xu hướng doanh thu.</p>
        )}
        {sources.overview.kind === "ready" && sources.overview.data.signup_series.length ? (
          <TrendChart
            title="Xu hướng đăng ký"
            valueLabel="Khách hàng mới"
            points={sources.overview.data.signup_series.map((point) => ({
              label: datetime(point.at),
              value: point.users,
            }))}
          />
        ) : (
          <p>Chưa có dữ liệu xu hướng đăng ký.</p>
        )}
      </section>
      {sources.overview.kind === "ready" ? (
        <section
          className="platform-admin__overview-funnel"
          aria-labelledby="admin-signup-funnel-title"
        >
          <h3 id="admin-signup-funnel-title">Đăng ký đến thanh toán đầu tiên trong 30 ngày</h3>
          <p>
            Chỉ khách hàng đăng ký đã đủ 30 ngày theo dõi trước cuối kỳ mới vào mẫu tính tỷ lệ.
            Khách đang chờ đủ thời gian được tính riêng.
          </p>
          {sources.overview.data.signup_payment_funnel.availability === "available" ? (
            <>
              <DataTable
                caption="Phễu đăng ký đến thanh toán"
                label="Bảng phễu đăng ký đến thanh toán"
                rows={sources.overview.data.signup_payment_funnel.steps}
                rowKey={(row) => row.id}
                columns={[
                  {
                    key: "step",
                    label: "Bước",
                    render: (row) =>
                      row.id === "signup"
                        ? "Đăng ký đã đủ 30 ngày theo dõi"
                        : "Đã thanh toán đầu tiên trong 30 ngày",
                  },
                  { key: "count", label: "Khách hàng", render: (row) => row.count },
                ]}
              />
              <div className="platform-admin__metric-grid">
                <MetricCard
                  label="Chuyển đổi trong 30 ngày"
                  {...sources.overview.data.signup_payment_funnel.overall_conversion}
                  unit="%"
                />
                <MetricCard
                  label="Chưa thanh toán sau đủ 30 ngày"
                  {...sources.overview.data.signup_payment_funnel.drop_off_count}
                />
                <MetricCard
                  label="Tỷ lệ chưa thanh toán sau đủ 30 ngày"
                  {...sources.overview.data.signup_payment_funnel.drop_off_rate}
                  unit="%"
                />
                <MetricCard
                  label="Đang chờ đủ 30 ngày"
                  {...sources.overview.data.signup_payment_funnel.maturing_signups}
                  helper="Chưa đưa vào mẫu tính chuyển đổi hoặc số chưa thanh toán sau đủ thời gian."
                />
                <MetricCard
                  label="Thời gian đến thanh toán trung vị"
                  {...sources.overview.data.signup_payment_funnel.p50_time_to_convert_seconds}
                  unit="giây"
                />
              </div>
            </>
          ) : (
            <p>{metricStateLabel(sources.overview.data.signup_payment_funnel.availability)}</p>
          )}
          <details>
            <summary>Thời điểm và cách tính khách hàng</summary>
            <p>
              Ghi nhận lúc {datetime(sources.overview.data.observed_at)} ·{" "}
              {sources.overview.data.time_zone}.
            </p>
            <p>
              Cờ tài khoản hiện tại không phải số đo hoạt động Studio hoặc trạng thái tài khoản
              trong quá khứ.
            </p>
            <p>{sources.overview.data.account_state_semantics}</p>
            <p>{sources.overview.data.signup_payment_funnel.reason}</p>
          </details>
        </section>
      ) : null}
      {sources.revenue.kind === "ready" ? (
        <details>
          <summary>Nguồn doanh thu tổng quan</summary>
          <p>
            Giao dịch đã thanh toán. Ghi nhận lúc {datetime(sources.revenue.data.observed_at)} ·{" "}
            {sources.revenue.data.time_zone}.
          </p>
        </details>
      ) : null}
    </section>
  );
}
