import type { FeedbackSummaryV2, FeedbackPageV2 } from "../contracts";
import type { FeedbackListQuery } from "../query";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { BreakdownChart } from "../components/BreakdownChart";
import { TrendChart } from "../components/TrendChart";
import { DataTable } from "../components/DataTable";

const categories: Record<string, string> = {
  product: "Sản phẩm",
  livestream: "Phát trực tiếp",
  ai_quality: "Chất lượng trợ lý",
  billing: "Thanh toán",
  usability: "Dễ sử dụng",
  support: "Hỗ trợ",
  other: "Khác",
};

type FeedbackFilters = Pick<FeedbackListQuery, "category" | "rating" | "follow_up">;
export function FeedbackView({
  summary,
  page,
  filters,
  onFiltersChange,
  onPageChange,
}: {
  summary: AdminQueryState<FeedbackSummaryV2>;
  page: AdminQueryState<FeedbackPageV2>;
  filters: FeedbackFilters;
  onFiltersChange: (filters: FeedbackFilters) => void;
  onPageChange: (offset: number) => void;
}) {
  return (
    <section className="platform-admin__business-data" aria-labelledby="admin-feedback-title">
      <h2 id="admin-feedback-title">Ý kiến khách hàng</h2>
      <p>
        Góp ý do khách hàng gửi cho LIVENTO. Bộ lọc dưới đây chỉ áp dụng cho danh sách; biểu đồ tổng
        hợp theo toàn kỳ đã chọn.
      </p>
      {summary.kind !== "ready" ? (
        <AdminState kind={summary.kind === "idle" ? "loading" : summary.kind} />
      ) : summary.data.availability !== "available" ? (
        <p>Chưa có dữ liệu tổng hợp. {summary.data.reason}</p>
      ) : (
        <>
          <div className="platform-admin__metric-grid">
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
          <BreakdownChart
            title="Nguồn góp ý"
            items={summary.data.source_distribution.map((item) => ({
              label: item.key,
              value: item.count,
            }))}
          />
          {summary.data.trend.length ? (
            <TrendChart
              title="Xu hướng góp ý"
              valueLabel="Số ý kiến"
              points={summary.data.trend.map((point) => ({
                label: new Date(point.at).toLocaleDateString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                }),
                value: point.count,
              }))}
            />
          ) : (
            <p>Chưa có dữ liệu xu hướng góp ý.</p>
          )}
        </>
      )}
      <div className="platform-admin__filters">
        <label>
          Chủ đề góp ý
          <select
            value={filters.category ?? ""}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                category: event.target.value as FeedbackFilters["category"],
              })
            }
          >
            <option value="">Tất cả</option>
            {Object.entries(categories).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Điểm đánh giá
          <select
            value={filters.rating ?? ""}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                rating: event.target.value ? Number(event.target.value) : undefined,
              })
            }
          >
            <option value="">Tất cả</option>
            {[1, 2, 3, 4, 5].map((rating) => (
              <option key={rating} value={rating}>
                {rating} sao
              </option>
            ))}
          </select>
        </label>
        <label>
          Đồng ý liên hệ lại
          <select
            value={filters.follow_up === undefined ? "" : String(filters.follow_up)}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                follow_up: event.target.value === "" ? undefined : event.target.value === "true",
              })
            }
          >
            <option value="">Tất cả</option>
            <option value="true">Đồng ý</option>
            <option value="false">Không đồng ý</option>
          </select>
        </label>
      </div>
      {page.kind !== "ready" ? (
        <AdminState kind={page.kind === "idle" ? "loading" : page.kind} />
      ) : page.data.availability !== "available" ? (
        <p>Chưa có dữ liệu góp ý. {page.data.reason}</p>
      ) : (
        <>
          <p>
            Tổng ý kiến phù hợp: {page.data.total === null ? "Chưa có dữ liệu" : page.data.total}
          </p>
          <DataTable
            caption="Ý kiến khách hàng trong kỳ"
            label="Bảng ý kiến khách hàng"
            rows={page.data.items}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "customer",
                label: "Khách hàng",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {row.customer_name ?? "Chưa có tên"}
                    <br />
                    {row.email_masked}
                    {row.phone_masked ? (
                      <>
                        <br />
                        {row.phone_masked}
                      </>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "message",
                label: "Nội dung góp ý",
                render: (row) => (
                  <span className="platform-admin__wrap-text platform-admin__feedback-message">
                    {row.message}
                  </span>
                ),
              },
              {
                key: "category",
                label: "Chủ đề / nguồn",
                render: (row) => (
                  <span className="platform-admin__wrap-text">
                    {categories[row.category] ?? row.category} · {row.source}
                  </span>
                ),
              },
              {
                key: "rating",
                label: "Đánh giá",
                render: (row) => (row.rating === null ? "Chưa đánh giá" : `${row.rating} sao`),
              },
              {
                key: "status",
                label: "Trạng thái / liên hệ lại",
                render: (row) => (
                  <span>
                    {(
                      { new: "Mới", reviewed: "Đã xem", resolved: "Đã giải quyết" } as Record<
                        string,
                        string
                      >
                    )[row.status] ?? row.status}{" "}
                    · {row.allow_follow_up ? "Đồng ý liên hệ" : "Không đồng ý liên hệ"}
                  </span>
                ),
              },
              {
                key: "workspace",
                label: "Cửa hàng / gói",
                render: (row) => (
                  <div className="platform-admin__wrap-text">
                    {row.workspace_name ?? "Chưa có tên"}
                    {row.plan_summary.map((plan, index) => (
                      <div key={index}>
                        {plan.plan_name} · {plan.status}
                      </div>
                    ))}
                  </div>
                ),
              },
              {
                key: "submitted",
                label: "Ngày gửi (giờ Việt Nam)",
                render: (row) =>
                  new Date(row.submitted_at).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  }),
              },
            ]}
          />
          {!page.data.items.length ? <p>Không có góp ý phù hợp.</p> : null}
          <nav className="platform-admin__pagination" aria-label="Phân trang góp ý">
            <button
              type="button"
              disabled={page.data.offset === 0}
              onClick={() => onPageChange(Math.max(0, page.data.offset - page.data.limit))}
            >
              Trang trước
            </button>
            <span>Trang {Math.floor(page.data.offset / page.data.limit) + 1}</span>
            <button
              type="button"
              disabled={!page.data.has_more || page.data.offset + page.data.limit > 10000}
              onClick={() => onPageChange(page.data.offset + page.data.limit)}
            >
              Trang sau
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
