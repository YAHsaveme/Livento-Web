// Browser-test entry only (UI alignment audit): wallet, grant history, payment history and plans.
import { createRoot } from "react-dom/client";
import { WalletPanel } from "../../src/components/WalletPanel";
import { CreditGrantHistory } from "../../src/components/budget/CreditGrantHistory";
import { BillingHistory } from "../../src/components/BillingHistory";
import { PricingPlans } from "../../src/customer/PricingPlans";
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";
import "../../src/styles/_p1-console.scss";
import "../../src/styles/_customer-ready.scss";
import "../../src/styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";
import "../../src/components/studio/guided-studio.scss";

const tenantID = "72000000-0000-4000-8000-000000000002";
createRoot(document.getElementById("root")!).render(
  <div className="app-shell credit-page" style={{ display: "block" }}>
    <main className="content-grid" style={{ maxWidth: 1200, padding: 16, margin: "0 auto" }}>
      <WalletPanel tenantID={tenantID} workspaceName="Cửa hàng Minh Thy" />
      <PricingPlans tenantID={tenantID} />
      <CreditGrantHistory tenantID={tenantID} />
      <BillingHistory tenantID={tenantID} />
    </main>
  </div>,
);
