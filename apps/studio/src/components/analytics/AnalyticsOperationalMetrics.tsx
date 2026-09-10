import { CircleDollarSign, Eye, Gauge } from "lucide-react";
import type {
  AnalyticsCostReport,
  AnalyticsLatencyReport,
  AnalyticsViewerReport,
} from "../../types";

const compactNumber = new Intl.NumberFormat("vi-VN", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const usd = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

function formatUSD(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? usd.format(parsed) : "$0,00";
}

export function AnalyticsOperationalMetrics({
  viewers,
  latency,
  cost,
}: {
  viewers: AnalyticsViewerReport;
  latency: AnalyticsLatencyReport;
  cost: AnalyticsCostReport;
}) {
  return (
    <div className="analytics-operational-grid">
      <article className="analytics-operational-card viewer">
        <header>
          <Eye size={18} />
          <span>Người xem đồng thời</span>
        </header>
        <strong>{compactNumber.format(viewers.summary.latest_viewers)}</strong>
        <dl>
          <div>
            <dt>Đỉnh</dt>
            <dd>{compactNumber.format(viewers.summary.peak_viewers)}</dd>
          </div>
          <div>
            <dt>Trung bình</dt>
            <dd>{compactNumber.format(viewers.summary.average_viewers)}</dd>
          </div>
          <div>
            <dt>Mẫu dữ liệu</dt>
            <dd>{viewers.summary.sample_count.toLocaleString("vi-VN")}</dd>
          </div>
        </dl>
        <small>Cập nhật từ {viewers.platform || "kênh phát"}</small>
      </article>

      <article className="analytics-operational-card latency">
        <header>
          <Gauge size={18} />
          <span>Độ trễ xử lý AI</span>
        </header>
        <strong>
          {latency.summary.p95_ms.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} ms
        </strong>
        <dl>
          <div>
            <dt>Thông thường</dt>
            <dd>
              {latency.summary.p50_ms.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} ms
            </dd>
          </div>
          <div>
            <dt>Chậm nhất</dt>
            <dd>
              {latency.summary.p99_ms.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} ms
            </dd>
          </div>
          <div>
            <dt>Tối đa</dt>
            <dd>{latency.summary.max_ms.toLocaleString("vi-VN")} ms</dd>
          </div>
        </dl>
        <small>
          Dựa trên {latency.summary.sample_count.toLocaleString("vi-VN")} lượt xử lý hợp lệ
        </small>
      </article>

      <article className="analytics-operational-card cost">
        <header>
          <CircleDollarSign size={18} />
          <span>Chi phí thực tế</span>
        </header>
        <strong>{formatUSD(cost.summary.total_cost_usd)}</strong>
        <dl>
          <div>
            <dt>Lượt sử dụng</dt>
            <dd>{cost.summary.event_count.toLocaleString("vi-VN")}</dd>
          </div>
          <div>
            <dt>Trung bình mỗi lượt</dt>
            <dd>{formatUSD(cost.summary.average_cost_per_event_usd)}</dd>
          </div>
          <div>
            <dt>Nhóm chi phí</dt>
            <dd>{cost.breakdown.length}</dd>
          </div>
        </dl>
        <small>Đã loại bỏ các lượt ghi nhận trùng lặp</small>
      </article>
    </div>
  );
}
