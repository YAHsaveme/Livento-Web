import React from "react";
import { createRoot } from "react-dom/client";
import { MediaOrdersPanel } from "../../src/features/media-orders/MediaOrdersPanel";
import { useMediaOrdersConfig } from "../../src/features/media-orders/useMediaOrdersConfig";
import "../../src/styles.scss";

// Same gate the Studio uses: the entry point exists only when the API config says enabled.
function Harness() {
  const config = useMediaOrdersConfig("tenant-fixture", true);
  return config.enabled ? (
    <MediaOrdersPanel tenantID="tenant-fixture" config={config} />
  ) : (
    <p data-testid="entry-hidden">entry hidden</p>
  );
}

createRoot(document.getElementById("root")!).render(<Harness />);
