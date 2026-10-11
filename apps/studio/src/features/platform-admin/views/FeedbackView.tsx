import type { FeedbackSummaryV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { BreakdownChart } from "../components/BreakdownChart";

const categories: Record<string, string> = {
  product: "Sản phẩm",
  livestream: "Phát trực tiếp",
  ai_quality: "Chất lượng trợ lý",
  billing: "Thanh toán",
  usability: "Dễ sử dụng",
  support: "Hỗ trợ",
  other: "Khác",
};

export function FeedbackView({ summary }: { summary: AdminQueryState<FeedbackSummaryV2> }) {
  return (
    <section aria-labelledby="admin-feedback-title">
      <h2 id="admin-feedback-title">Ý kiến khách hàng</h2>
      <p>
        Chỉ hiển thị thống kê tổng hợp. Nội dung góp ý và thông tin nhận dạng khách hàng không được
        tải vào giao diện quản trị.
      </p>
      {summary.kind !== "ready" ? (
        <AdminState kind={summary.kind === "idle" ? "loading" : summary.kind} />
      ) : summary.data.availability !== "available" ? (
        <p>Chưa có dữ liệu</p>
      ) : (
        <>
          <div className="platform-admin__metric-grid tw:grid tw:gap-4">
            {(
              [
                ["Số ý kiến", summary.data.submissions],
                ["Khách hàng góp ý", summary.data.unique_customers],
                ["Điểm đánh giá trung bình", summary.data.average_rating],
                ["Đồng ý được liên hệ lại", summary.data.follow_up_allowed],
                ["Ý kiến mới chưa giải quyết", summary.data.new_unresolved],
              ] as const
            ).map(([label, value]) => (
              <MetricCard
                key={label}
                label={label}
                value={value}
                availability={value === null ? "unknown" : "available"}
              />
            ))}
          </div>
          <BreakdownChart
            title="Phân bố theo chủ đề"
            items={summary.data.category_distribution.map((item) => ({
              label: categories[item.key] ?? "Khác",
              value: item.count,
            }))}
          />
          <BreakdownChart
            title="Phân bố điểm đánh giá"
            items={summary.data.rating_distribution.map((item) => ({
              label: `${item.rating} sao`,
              value: item.count,
            }))}
          />
        </>
      )}
    </section>
  );
}
