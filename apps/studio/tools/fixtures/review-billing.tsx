import React from "react";
import { createRoot } from "react-dom/client";
import { UsagePanel } from "../../src/components/UsagePanel";
import { BillingHistory } from "../../src/components/BillingHistory";
import { budgetSummary } from "../../src/mockData";
import "../../src/styles.scss";
import "../../src/site/site.scss";

const tenantID = "72000000-0000-4000-8000-000000000002";
createRoot(document.getElementById("root")!).render(
  <main style={{ maxWidth: 1200, padding: 16, margin: "0 auto" }}>
    <UsagePanel
      tenantID={tenantID}
      summary={budgetSummary}
      busyAction={null}
      onReload={() => {}}
      onSave={() => {}}
      liveCredit={{
        kind: "ready",
        summary: {
          balance_ms: 0,
          granted_ms: 3600000,
          used_ms: 3600000,
          outstanding_lease_ms: 0,
          sessions: [],
          last_adjustment: null,
        },
      }}
    />
    <BillingHistory tenantID={tenantID} />
  </main>,
);
