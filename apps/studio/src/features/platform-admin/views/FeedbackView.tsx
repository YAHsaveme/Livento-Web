import type { FeedbackSummaryV2, FeedbackPageV2 } from "../contracts";
import type { AdminQueryState } from "../useAdminQuery";
import { AdminState } from "../components/AdminState";
import { MetricCard } from "../components/MetricCard";
import { DataTable } from "../components/DataTable";

const categories: Record<string, string> = { product: "Sản phẩm", livestream: "Phát trực tiếp", ai_quality: "Chất lượng trợ lý", billing: "Thanh toán", usability: "Dễ sử dụng", support: "Hỗ trợ", other: "Khác" };
export function FeedbackView({ summary, page, onPageChange }: {
  summary: AdminQueryState<FeedbackSummaryV2>;
  page: AdminQueryState<FeedbackPageV2>;
  onPageChange?: (offset: number) => void;
}) {
  return <section aria-labelledby="admin-feedback-title" style={{ overflowWrap: "anywhere", minWidth: 0 }}>
    <h2 id="admin-feedback-title">Ý kiến khách hàng</h2>
    <section aria-labelledby="admin-feedback-summary"><h3 id="admin-feedback-summary">Tổng hợp ý kiến</h3>
      {summary.kind !== "ready" ? <AdminState kind={summary.kind === "idle" ? "loading" : summary.kind} /> : <div className="platform-admin__metric-grid">
        {([
          ["Số ý kiến", summary.data.submissions], ["Khách hàng góp ý", summary.data.unique_customers],
          ["Điểm đánh giá trung bình", summary.data.average_rating], ["Đồng ý được liên hệ lại", summary.data.follow_up_allowed],
          ["Ý kiến mới chưa giải quyết", summary.data.new_unresolved],
        ] as const).map(([label, value]) => <MetricCard key={label} label={label} value={value}
          availability={summary.data.availability === "available" && value !== null ? "available" : "unknown"} />)}
      </div>}
    </section>
    <section aria-labelledby="admin-feedback-list"><h3 id="admin-feedback-list">Danh sách ý kiến</h3>
      {page.kind !== "ready" ? <AdminState kind={page.kind === "idle" ? "loading" : page.kind} /> : page.data.availability !== "available" ? <p>Chưa có dữ liệu</p> : <>
        <DataTable caption="Ý kiến và thông tin khách hàng" label="Bảng ý kiến khách hàng" rows={page.data.items} rowKey={row => row.id} columns={[
          { key: "category", label: "Chủ đề", render: row => categories[row.category] ?? "Khác" },
          { key: "rating", label: "Điểm đánh giá", render: row => row.rating ?? "Chưa có đánh giá" },
          { key: "message", label: "Nội dung", render: row => <span className="platform-admin__wrap-text platform-admin__feedback-message">{row.message}</span> },
          { key: "name", label: "Khách hàng", render: row => <span className="platform-admin__wrap-text">{row.customer_name ?? "Chưa có tên"}</span> },
          { key: "email", label: "Email", render: row => <span className="platform-admin__wrap-text">{row.email}</span> },
          { key: "phone", label: "Số điện thoại", render: row => <span className="platform-admin__wrap-text">{row.phone ?? "Chưa có số điện thoại"}</span> },
          { key: "workspace", label: "Cửa hàng", render: row => <span className="platform-admin__wrap-text">{row.workspace_name ?? row.workspace_id}</span> },
          { key: "plans", label: "Gói dịch vụ", render: row => row.plan_summary.length ? row.plan_summary.map(plan => plan.plan_name).join(", ") : "Chưa có gói dịch vụ" },
        ]} />
        {!page.data.items.length ? <p>Không có ý kiến trong danh sách này.</p> : null}
        {onPageChange ? (
          <nav className="platform-admin__pagination" aria-label="Phân trang ý kiến khách hàng">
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
        ) : page.data.has_more ? <p>Còn ý kiến ngoài trang đang hiển thị.</p> : null}
      </>}
    </section>
  </section>;
}
