import type { BudgetPolicyUpdate, BudgetSummary, LiveCreditState } from "../types";
import { LiveCreditBlock } from "./budget/LiveCreditBlock";
import { TopupPacks } from "../customer/TopupPacks";
import { CreditGrantHistory } from "./budget/CreditGrantHistory";
// USD policy editors remain in budget/* for operations; merchant views only show consequences.
export function UsagePanel({
  tenantID,
  summary,
  liveCredit,
  workspaceName,
  onReload,
}: {
  tenantID: string;
  summary: BudgetSummary | null;
  liveCredit: LiveCreditState;
  workspaceName?: string;
  busyAction: string | null;
  onReload: () => void;
  onSave: (update: BudgetPolicyUpdate) => void;
  merchantOutcomes?: boolean;
}) {
  return (
    <div className="budget-layout credit-page">
      {summary && summary.current_action !== "allow" && (
        <div className="permission-notice" role="status">
          <p>
            {summary.current_action === "lock"
              ? "Đã đạt hạn mức sử dụng. Bạn chưa thể bắt đầu live mới."
              : "Đã đạt ngưỡng sử dụng. Một số đầu ra của phiên đang bị giới hạn."}
          </p>
          <a href="/lien-he">Liên hệ hỗ trợ</a>
        </div>
      )}
      <LiveCreditBlock
        state={liveCredit}
        workspaceName={workspaceName}
        onReload={onReload}
        grantHistory={
          tenantID ? <CreditGrantHistory key={tenantID} tenantID={tenantID} /> : undefined
        }
      />
      <TopupPacks tenantID={tenantID} />
    </div>
  );
}
