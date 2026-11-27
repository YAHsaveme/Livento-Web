import React from "react";
import { createRoot } from "react-dom/client";
import { AvatarConnectionsPanel } from "../../src/components/AvatarConnectionsPanel";
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "@livento/web-contract/brand.scss";

// Mounts the REAL AvatarConnectionsPanel. The network is stubbed by the test (page.route);
// no credentials or business data live here.
createRoot(document.getElementById("root")!).render(
  <AvatarConnectionsPanel tenantID="tenant-synthetic" role="owner" />,
);
