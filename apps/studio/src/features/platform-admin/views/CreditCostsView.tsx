import {
  LegacyOperationalMetricGrid,
  type LegacyDashboardViewState,
} from "./LegacyOperationalMetricGrid";
import { ManualCreditPanel } from "./ManualCreditPanel";

const metrics = [
  {
    id: "live_credit_minutes_used",
    label: "Live Credit đã dùng",
    helper: "Số phút ghi nợ ròng sau hiệu chỉnh.",
  },
  {
    id: "live_credit_minutes_sold",
    label: "Live Credit đã cấp",
    helper: "Cấp credit không đồng nghĩa doanh thu đã thanh toán.",
  },
  {
    id: "live_credit_minutes_refunded",
    label: "Credit được hiệu chỉnh hoàn lại",
    helper: "Không đồng nghĩa hoàn tiền cho khách hàng.",
  },
  {
    id: "provider_cost_per_live_minute",
    label: "Chi phí dịch vụ mỗi phút live",
    helper: "Chỉ hiện khi nguồn chi phí được xác minh.",
  },
  {
    id: "estimated_cost_per_live_minute",
    label: "Chi phí ước tính mỗi phút live",
    helper: "Ước tính theo cấu hình, không phải chi phí thực tế.",
  },
  {
    id: "estimated_margin",
    label: "Chênh lệch ước tính",
    helper: "Ước tính cấu hình; xem riêng với doanh thu đã thanh toán.",
  },
] as const;

export function CreditCostsView({
  state,
  token = "",
  preview = false,
  initialTenant = "",
}: {
  state: LegacyDashboardViewState;
  token?: string;
  preview?: boolean;
  initialTenant?: string;
}) {
  return (
    <section aria-labelledby="admin-costs-title">
      <h2 id="admin-costs-title">Chi phí & tín dụng</h2>
      <p>
        Live Credit, chi phí cấu hình và doanh thu là các khái niệm riêng. Trang này không suy đoán
        doanh thu từ lượng credit.
      </p>
      <LegacyOperationalMetricGrid state={state} items={metrics} />
      <ManualCreditPanel
        key={`${token}|${preview}|${initialTenant}`}
        token={token}
        preview={preview}
        initialTenant={initialTenant}
      />
    </section>
  );
}
