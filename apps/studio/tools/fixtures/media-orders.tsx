import React from "react";
import { createRoot } from "react-dom/client";
import { Sidebar } from "../../src/components/layout";
import { MediaOrdersPanel } from "../../src/features/media-orders/MediaOrdersPanel";
import { useMediaOrdersConfig } from "../../src/features/media-orders/useMediaOrdersConfig";
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";
import "../../src/styles/_p1-console.scss";
import "../../src/styles/_customer-ready.scss";
import "../../src/styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";

// Same gate the Studio uses: the entry point exists only when the API config says enabled.
function Harness() {
  const config = useMediaOrdersConfig("tenant-fixture", true);
  return config.enabled ? (
    <MediaOrdersPanel tenantID="tenant-fixture" config={config} />
  ) : (
    <p data-testid="entry-hidden">entry hidden</p>
  );
}

createRoot(document.getElementById("root")!).render(
  // Same wrappers as the real Studio (App.tsx): shell > main#studio-main > module-band.
  <div className="app-shell app-shell-studio">
    <Sidebar
      activeModule="media-orders"
      onSelect={() => undefined}
      connection="connected"
      canOperate
      showMediaOrders
    />
    <div className="app-main">
      <main id="studio-main" className="content-grid">
        <section data-module="media-orders" className="module-band">
          <Harness />
        </section>
      </main>
    </div>
  </div>,
);
