import React, { useState } from "react";
import { Bell } from "lucide-react";
import { createRoot } from "react-dom/client";
import { CreditChip } from "../../src/components/CreditChip";
import { TopBar } from "../../src/components/layout";
import { UsagePanel } from "../../src/components/UsagePanel";
import { AccountControls } from "../../src/components/AccountControls";
import { budgetSummary } from "../../src/mockData";
import { PricingSection } from "../../src/site/home/PricingSection";
import { CheckoutPage } from "../../src/site/billing/CheckoutPage";
import { api } from "../../src/api";
import { CreditEmailPreview } from "./credit-email-preview";
import type { LiveCreditState } from "../../src/types";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";

const params = new URLSearchParams(location.search);
if (params.get("view") === "checkout")
  api.setTokens({
    access_token: `h.${btoa(JSON.stringify({ sub: "credit-qa", exp: Math.floor(Date.now() / 1000) + 900 }))}.fixture`,
    expires_in: 900,
  });
const scenario = params.get("case") || "normal";
document.documentElement.dataset.theme = params.get("theme") || "dark";
const balances: Record<string, number> = {
  normal: 3600000,
  expiry: 1500000,
  large: 75024000,
  low: 270000,
  empty: 0,
  negative: -1,
  free: 0,
};
const ready = (balance: number): LiveCreditState => ({
  kind: "ready",
  summary: {
    balance_ms: balance,
    ...(scenario === "expiry"
      ? {
          nearest_expires_at: new Date(Date.now() + 3600000).toISOString(),
          lots: [
            {
              id: "expiry",
              granted_ms: 1800000,
              remaining_ms: balance,
              available_at: new Date(Date.now() - 3600000).toISOString(),
              expires_at: new Date(Date.now() + 3600000).toISOString(),
            },
          ],
        }
      : {}),
    granted_ms: 3600000,
    used_ms: 270000,
    outstanding_lease_ms: 60000,
    sessions: [
      {
        business_session_id: "session-one",
        generation: "g1",
        billed_ms: 270000,
        settled_through: "2026-10-23T01:00:00Z",
        stop_reason: null,
        finalized: false,
      },
    ],
    last_adjustment: {
      direction: "credit",
      amount_ms: 300000,
      reason_code: "purchase",
      created_at: "2026-10-23T01:00:00Z",
    },
  },
});

function Fixture() {
  const [workspace, setWorkspace] = useState("Shop của Anh");
  const [state, setState] = useState<LiveCreditState>(() =>
    scenario === "loading"
      ? { kind: "loading" }
      : scenario === "error"
        ? { kind: "unavailable" }
        : scenario === "forbidden"
          ? { kind: "forbidden" }
          : scenario === "off"
            ? { kind: "off" }
            : ready(balances[scenario] ?? 3600000),
  );
  return (
    <>
      <TopBar
        notifications={
          <div className="notification-inbox">
            <button
              type="button"
              className="icon-action notification-trigger"
              aria-label="Thông báo"
            >
              <Bell size={18} />
            </button>
          </div>
        }
        connection="connected"
        toast="Studio"
        onFeedback={() => {}}
        onRefresh={() => {}}
        accountControls={
          <AccountControls
            workspaces={[{ id: "a", name: workspace, slug: "shop" }]}
            activeTenantID="a"
          />
        }
        credit={
          <CreditChip
            updatedAt="2026-10-23T01:00:00Z"
            key={workspace}
            state={state}
            workspaceName={workspace}
            free={scenario === "free"}
            onRetry={() => setState(ready(300000))}
            onNavigate={(target) =>
              document
                .getElementById(target === "topup" ? "nap-them-credit" : "credit-history")
                ?.scrollIntoView()
            }
          />
        }
      />
      <main style={{ padding: 16, maxWidth: 1000, margin: "0 auto" }}>
        <button
          type="button"
          onClick={() => {
            setWorkspace("Shop mới");
            setState({ kind: "loading" });
          }}
        >
          Đổi workspace
        </button>
        <UsagePanel
          tenantID="a"
          workspaceName={workspace}
          summary={{ ...budgetSummary, current_action: "allow" }}
          liveCredit={state}
          busyAction={null}
          onReload={() => setState(ready(300000))}
          onSave={() => {}}
        />
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  params.get("view") === "email" ? (
    <CreditEmailPreview />
  ) : params.get("view") === "pricing" ? (
    <PricingSection />
  ) : params.get("view") === "checkout" ? (
    <CheckoutPage />
  ) : (
    <Fixture />
  ),
);
