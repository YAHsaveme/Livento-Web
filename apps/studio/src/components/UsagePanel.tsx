import { Gauge, ShieldCheck } from "lucide-react";
import type { BudgetPolicyUpdate, BudgetSummary } from "../types";
import { Panel } from "./common";
import { BudgetOverview } from "./budget/BudgetOverview";
import { BudgetPolicyForm } from "./budget/BudgetPolicyForm";
import { BudgetProtection } from "./budget/BudgetProtection";

export function UsagePanel({
  summary,
  busyAction,
  onReload,
  onSave,
}: {
  summary: BudgetSummary;
  busyAction: string | null;
  onReload: () => void;
  onSave: (update: BudgetPolicyUpdate) => void;
}) {
  return (
    <div className="budget-layout">
      <BudgetOverview summary={summary} busy={busyAction === "budget-reload"} onReload={onReload} />
      <Panel title="Chính sách bảo vệ" icon={Gauge}>
        <BudgetPolicyForm
          policy={summary.policy}
          busy={busyAction === "budget-save"}
          onSave={onSave}
        />
      </Panel>
      <Panel title="Đầu ra khi hạ cấp" icon={ShieldCheck}>
        <BudgetProtection policy={summary.policy} />
      </Panel>
    </div>
  );
}
