// Browser-test entry only (UI alignment audit): product list and workspace creation.
import { createRoot } from "react-dom/client";
import { ProductsPanel } from "../../src/components/ProductsPanel";
import { WorkspaceOnboarding } from "../../src/components/WorkspaceOnboarding";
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
const view = new URLSearchParams(location.search).get("view");
createRoot(document.getElementById("root")!).render(
  <div className="app-shell" style={{ display: "block" }}>
    <main className="content-grid" style={{ maxWidth: 1200, padding: 16, margin: "0 auto" }}>
      {view === "onboarding" ? (
        <WorkspaceOnboarding />
      ) : (
        <ProductsPanel
          tenantID={tenantID}
          sessions={[{ id: "s1", title: "Phiên thử", status: "draft" } as never]}
          selectedSessionID="s1"
          onSelectSession={() => {}}
          canManage
        />
      )}
    </main>
  </div>,
);
