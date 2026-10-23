import {
  ChartNoAxesCombined,
  MousePointerClick,
  PanelsTopLeft,
  Repeat2,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import type { WebTrafficBreakdownItem, WebTrafficReport } from "../../types";
import "./web-traffic.scss";

const number = new Intl.NumberFormat("vi-VN");

function Breakdown({
  items,
  valueKey,
  empty,
}: {
  items: WebTrafficBreakdownItem[];
  valueKey: "page_views" | "clicks";
  empty: string;
}) {
  if (items.length === 0) return <p className="web-traffic__empty-copy">{empty}</p>;
  const maximum = Math.max(1, ...items.map((item) => item[valueKey]));
  return (
    <div className="web-traffic__rows">
      {items.map((item) => (
        <div className="web-traffic__row" key={item.key}>
          <span title={item.key}>{item.key}</span>
          <div aria-hidden="true">
            <i style={{ width: `${Math.max(5, (item[valueKey] / maximum) * 100)}%` }} />
          </div>
          <strong>{number.format(item[valueKey])}</strong>
        </div>
      ))}
    </div>
  );
}

export function WebTrafficAnalytics({
  report,
  onRetry,
}: {
  report: WebTrafficReport | "error" | null;
  onRetry?: () => void;
}) {
  if (report === "error") {
    return (
      <section className="web-traffic web-traffic--unavailable" role="alert">
        <ShieldCheck size={24} aria-hidden="true" />
        <div>
          <h2>Không tải được dữ liệu</h2>
          {onRetry ? (
            <button type="button" onClick={onRetry}>
              Thử lại
            </button>
          ) : null}
        </div>
      </section>
    );
  }
  if (!report) {
    return (
      <section className="web-traffic web-traffic--unavailable">
        <ShieldCheck size={24} aria-hidden="true" />
        <div>
          <h2>Chưa bật đo lường</h2>
          <p>Chỉ tính lượt truy cập đã đồng ý đo lường.</p>
        </div>
      </section>
    );
  }

  const { summary } = report;
  if (summary.page_views === 0 && summary.sessions === 0 && summary.unique_visitors === 0) {
    return (
      <section className="web-traffic web-traffic--unavailable">
        <ShieldCheck size={24} aria-hidden="true" />
        <div>
          <h2>Chưa có lượt truy cập trong kỳ</h2>
          <p>Chỉ tính lượt truy cập đã đồng ý đo lường.</p>
        </div>
      </section>
    );
  }
  const maximumViews = Math.max(1, ...report.points.map((point) => point.page_views));
  const kpis = [
    {
      icon: UsersRound,
      label: "Người truy cập",
      value: summary.unique_visitors,
      detail: `${number.format(summary.returning_visitors)} quay lại`,
    },
    {
      icon: PanelsTopLeft,
      label: "Lượt xem trang",
      value: summary.page_views,
      detail: `${summary.average_views_per_session.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} trang / phiên`,
    },
    {
      icon: MousePointerClick,
      label: "Lượt nhấp",
      value: summary.clicks,
      detail: `${summary.engagement_rate.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% phiên tương tác`,
    },
    {
      icon: Repeat2,
      label: "Phiên truy cập",
      value: summary.sessions,
      detail: `${summary.average_sessions_per_visitor.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} phiên / khách`,
    },
  ] as const;

  return (
    <section className="web-traffic" aria-labelledby="web-traffic-title">
      <header className="web-traffic__header">
        <div>
          <span>
            <ShieldCheck size={15} aria-hidden="true" /> Chỉ tính lượt truy cập đã đồng ý đo lường
          </span>
          <h2 id="web-traffic-title">Hành trình trên website</h2>
          <p>Visitor, phiên và thao tác thực tế; không fingerprint hoặc đọc nội dung biểu mẫu.</p>
        </div>
        <small>
          {new Date(report.from).toLocaleDateString("vi-VN")} -{" "}
          {new Date(report.to).toLocaleDateString("vi-VN")}
        </small>
      </header>

      <div className="web-traffic__kpis">
        {kpis.map(({ icon: Icon, label, value, detail }) => (
          <article className="web-traffic__kpi" key={label}>
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
            <strong>{number.format(value)}</strong>
            <small>{detail}</small>
          </article>
        ))}
      </div>

      <div className="web-traffic__insights">
        <article className="web-traffic__trend">
          <h3>
            <ChartNoAxesCombined size={18} aria-hidden="true" /> Lượt xem theo ngày
          </h3>
          {report.points.length === 0 ? (
            <p className="web-traffic__empty-copy">Chưa ghi nhận lượt xem trong khoảng này.</p>
          ) : (
            <div className="web-traffic__bars">
              {report.points.map((point) => (
                <div
                  key={point.timestamp}
                  title={`${new Date(point.timestamp).toLocaleDateString("vi-VN")}: ${number.format(point.page_views)} lượt xem`}
                >
                  <i
                    style={{ height: `${Math.max(6, (point.page_views / maximumViews) * 100)}%` }}
                  />
                  <small>
                    {new Date(point.timestamp).toLocaleDateString("vi-VN", {
                      day: "2-digit",
                      month: "2-digit",
                    })}
                  </small>
                </div>
              ))}
            </div>
          )}
        </article>
        <article>
          <h3>Trang được xem nhiều</h3>
          <Breakdown
            items={report.top_pages}
            valueKey="page_views"
            empty="Chưa có trang nổi bật."
          />
        </article>
        <article>
          <h3>Liên kết và CTA nổi bật</h3>
          <Breakdown
            items={report.top_targets}
            valueKey="clicks"
            empty="Chưa ghi nhận lượt nhấp."
          />
        </article>
        <article>
          <h3>Tần suất quay lại</h3>
          {report.frequency.length === 0 ? (
            <p className="web-traffic__empty-copy">Chưa đủ dữ liệu tần suất.</p>
          ) : (
            <dl className="web-traffic__frequency">
              {report.frequency.map((item) => (
                <div key={item.bucket}>
                  <dt>{item.bucket}</dt>
                  <dd>{number.format(item.visitors)} khách</dd>
                </div>
              ))}
            </dl>
          )}
        </article>
      </div>
    </section>
  );
}
