import { budgetSummary, defaultTenantID, workspaces } from "../mockData";
import type { BudgetPolicy, BudgetPolicyUpdate, BudgetSummary } from "../types";
import type { ApiTransport } from "./transport";

export function createBudgetApi(transport: ApiTransport) {
  const actions = {
    async getBudgetSummary(tenantID = defaultTenantID): Promise<BudgetSummary> {
      return transport.request<BudgetSummary>(`/workspaces/${tenantID}/budget/summary`, {
        mock: budgetSummary,
      });
    },

    async getBudgetPolicy(tenantID = defaultTenantID): Promise<BudgetPolicy> {
      return transport.request<BudgetPolicy>(`/workspaces/${tenantID}/budget/policy`, {
        mock: budgetSummary.policy,
      });
    },

    async updateBudgetPolicy(tenantID: string, update: BudgetPolicyUpdate): Promise<BudgetPolicy> {
      return transport.request<BudgetPolicy>(`/workspaces/${tenantID}/budget/policy`, {
        method: "PUT",
        body: update,
        mock: {
          ...budgetSummary.policy,
          ...update,
          tenant_id: tenantID,
          version: update.expected_version + 1,
          updated_at: new Date().toISOString(),
        },
        fallbackOnError: false,
      });
    },
  };
  return actions;
}
