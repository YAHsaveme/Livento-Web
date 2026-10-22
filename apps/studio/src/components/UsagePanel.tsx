import { Gauge, ShieldCheck } from "lucide-react";
import type { BudgetPolicyUpdate, BudgetSummary, LiveCreditState } from "../types";
import { Panel } from "./common";
import { BudgetOverview } from "./budget/BudgetOverview";
import { BudgetPolicyForm } from "./budget/BudgetPolicyForm";
import { BudgetProtection } from "./budget/BudgetProtection";
import { LiveCreditBlock } from "./budget/LiveCreditBlock";
import { TopupPacks } from "../customer/TopupPacks";

export function UsagePanel({
  tenantID,
  summary,
  liveCredit,
  busyAction,
  onReload,
  onSave,
  merchantOutcomes,
}: {
  tenantID: string;
  summary: BudgetSummary;
  liveCredit: LiveCreditState;
  busyAction: string | null;
  onReload: () => void;
  onSave: (update: BudgetPolicyUpdate) => void;
  merchantOutcomes?: boolean;
}) {
  return (
    <div className="budget-layout">
      <BudgetOverview summary={summary} busy={busyAction === "budget-reload"} onReload={onReload} />
      <LiveCreditBlock state={liveCredit} merchantOutcomes={merchantOutcomes} />
      <TopupPacks tenantID={tenantID} />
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
