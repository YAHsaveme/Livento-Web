import React from "react";
import { createRoot } from "react-dom/client";
import { ManualCreditPanel } from "../../src/features/platform-admin/views/ManualCreditPanel";
import { platformSession } from "../../src/features/platform-admin/session";

createRoot(document.getElementById("root")!).render(
  <ManualCreditPanel token={platformSession.read()} />,
);
