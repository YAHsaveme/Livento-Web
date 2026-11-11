import { useState, type ReactNode } from "react";
import { AdminTabs } from "../components/AdminTabs";
import {
  LegacyOperationalMetricGrid,
  type LegacyDashboardViewState,
} from "./LegacyOperationalMetricGrid";
import { ManualCreditPanel } from "./ManualCreditPanel";

const creditMetrics = [
  {
    id: "live_credit_minutes_used",
    label: "Phút live đã dùng",
    helper: "Đã trừ ròng sau hiệu chỉnh.",
    credit: true,
  },
  {
    id: "live_credit_minutes_sold",
    label: "Phút live đã cấp",
    helper: "Cấp phút chưa chắc là doanh thu đã thanh toán.",
    credit: true,
  },
  {
    id: "live_credit_minutes_refunded",
    label: "Phút live hoàn lại (hiệu chỉnh)",
    helper: "Không có nghĩa là hoàn tiền cho khách.",
    credit: true,
  },
] as const;

const budgetMetrics = [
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
    helper: "Ước tính theo cấu hình; xem riêng với doanh thu đã thanh toán.",
  },
] as const;

const tabs = [
  { id: "credit", label: "Ví khách hàng" },
  { id: "sessions", label: "Chi phí phiên" },
  { id: "budget", label: "Ngân sách hệ thống" },
] as const;
type CreditTab = (typeof tabs)[number]["id"];

export function CreditCostsView({
  state,
  token = "",
  preview = false,
  initialTenant = "",
  sessionCosts = null,
}: {
  state: LegacyDashboardViewState;
  token?: string;
  preview?: boolean;
  initialTenant?: string;
  /** The "Chi phí phiên" tab body (owns its own request and filters). */
  sessionCosts?: ReactNode;
}) {
  const [tab, setTab] = useState<CreditTab>("credit");
  return (
    <section aria-labelledby="admin-costs-title">
      <h2 id="admin-costs-title">Số dư ví</h2>
      <AdminTabs
        prefix="admin-costs"
        label="Ví và chi phí"
        tabs={tabs}
        active={tab}
        onChange={setTab}
      />
      <div
        role="tabpanel"
        id="admin-costs-panel-credit"
        aria-labelledby="admin-costs-tab-credit"
        hidden={tab !== "credit"}
      >
        <p>Ví của khách gồm phút live, lượt ảnh và lượt video. Số liệu bên dưới là phút live.</p>
        <LegacyOperationalMetricGrid
          state={state}
          items={creditMetrics}
          unavailableNote="Số liệu tổng hợp ví chưa có. Việc cấp hoặc điều chỉnh ví thủ công bên dưới vẫn dùng được."
        />
        <ManualCreditPanel
          key={`${token}|${preview}|${initialTenant}`}
          token={token}
          preview={preview}
          initialTenant={initialTenant}
        />
      </div>
      <div
        role="tabpanel"
        id="admin-costs-panel-sessions"
        aria-labelledby="admin-costs-tab-sessions"
        hidden={tab !== "sessions"}
      >
        {tab === "sessions" ? sessionCosts : null}
      </div>
      <div
        role="tabpanel"
        id="admin-costs-panel-budget"
        aria-labelledby="admin-costs-tab-budget"
        hidden={tab !== "budget"}
      >
        <p>
          Đơn giá và chênh lệch ước tính theo cấu hình. Không suy ra doanh thu từ số phút đã cấp.
        </p>
        <LegacyOperationalMetricGrid state={state} items={budgetMetrics} />
      </div>
    </section>
  );
}
