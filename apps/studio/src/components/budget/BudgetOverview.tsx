import { CircleDollarSign, RefreshCw } from "lucide-react";
import type { BudgetSummary } from "../../types";
import { ActionButton, Panel, StatusPill } from "../common";
import {
  budgetActionLabel,
  budgetActionTone,
  clampPercent,
  formatDateRange,
  formatUSD,
} from "./budgetFormat";

export function BudgetOverview({
  summary,
  busy,
  onReload,
}: {
  summary: BudgetSummary;
  busy: boolean;
  onReload: () => void;
}) {
  const utilization = clampPercent(summary.utilization_bps / 100);
  const downgrade = summary.policy.downgrade_threshold_bps / 100;
  const lock = summary.policy.lock_threshold_bps / 100;

  return (
    <Panel
      title="Ngân sách tháng"
      icon={CircleDollarSign}
      action={
        <ActionButton
          icon={RefreshCw}
          label="Làm mới"
          compact
          variant="secondary"
          busy={busy}
          onClick={onReload}
        />
      }
    >
      <div className="budget-state-row">
        <div>
          <span className="budget-caption">Trạng thái thực thi</span>
          <StatusPill
            label={budgetActionLabel(summary.current_action)}
            tone={budgetActionTone(summary.current_action)}
          />
        </div>
        <div className="budget-period">
          <span>Kỳ hiện tại</span>
          <strong>
            {formatDateRange(summary.snapshot.period_start, summary.snapshot.period_end)}
          </strong>
        </div>
      </div>

      <div className="budget-progress-block">
        <div className="budget-progress-heading">
          <span>Đã sử dụng và giữ chỗ</span>
          <strong>{utilization.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%</strong>
        </div>
        <div className="budget-progress-track" aria-label={`Mức sử dụng ngân sách ${utilization}%`}>
          <span
            className={`budget-progress-fill ${budgetActionTone(summary.current_action)}`}
            style={{ width: `${utilization}%` }}
          />
          <i
            className="budget-threshold downgrade"
            style={{ left: `${clampPercent(downgrade)}%` }}
            title={`Ngưỡng hạ cấp ${downgrade}%`}
          />
          <i
            className="budget-threshold lock"
            style={{ left: `${clampPercent(lock)}%` }}
            title={`Ngưỡng khóa ${lock}%`}
          />
        </div>
        <div className="budget-threshold-labels">
          <span>Hạ cấp {downgrade}%</span>
          <span>Khóa {lock}%</span>
        </div>
      </div>

      <div className="budget-kpis">
        <BudgetKPI label="Chi phí thực tế" value={formatUSD(summary.snapshot.actual_cost_usd)} />
        <BudgetKPI label="Đang giữ chỗ" value={formatUSD(summary.snapshot.reserved_cost_usd)} />
        <BudgetKPI label="Còn lại" value={formatUSD(summary.remaining_cost_usd)} />
        <BudgetKPI label="Hạn mức" value={formatUSD(summary.policy.monthly_limit_usd)} />
      </div>
    </Panel>
  );
}

function BudgetKPI({ label, value }: { label: string; value: string }) {
  return (
    <div className="budget-kpi">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
