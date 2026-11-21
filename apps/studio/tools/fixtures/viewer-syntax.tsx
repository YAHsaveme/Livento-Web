import React from "react";
import { createRoot } from "react-dom/client";
import { SessionOrderSettings } from "../../src/components/studio/SessionOrderSettings";
import { api } from "../../src/api";
import type { OrderSettings } from "../../src/features/order-tracking/types";
// Same real CSS as tools/check-checkbox-hit-areas.cjs, so .app-shell and the order-settings
// block render exactly like the app (the component's own styles live in styles/order-tracking).
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";
import "../../src/styles/_p1-console.scss";
import "../../src/styles/_customer-ready.scss";
import "../../src/styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";

// ?compact=1  live-room variant (collapsed <details>)
// ?theme=light|dark  (default dark, like the other fixtures)
const query = new URL(location.href).searchParams;
const compact = query.has("compact");
document.documentElement.dataset.theme = query.get("theme") || "dark";

// One server answer for the form: pre-live (editable) with three products, two SAVED codes and
// one product without a code. Shape mirrors parseSettings (src/api/orderTracking.ts).
const settings: OrderSettings = {
  enabled: true,
  editable: true,
  session_status: "ready",
  tracking_started_at: null,
  expires_at: null,
  codes: [
    {
      session_product_id: "sp-a01",
      product_id: "p-serum",
      product_name: "Serum dưỡng ẩm",
      code: "A01",
      accepting: true,
    },
    {
      session_product_id: "sp-b02",
      product_id: "p-sunscreen",
      product_name: "Kem chống nắng",
      code: "B02",
      accepting: true,
    },
  ],
  products: [
    { session_product_id: "sp-a01", product_id: "p-serum", product_name: "Serum dưỡng ẩm" },
    { session_product_id: "sp-b02", product_id: "p-sunscreen", product_name: "Kem chống nắng" },
    { session_product_id: "sp-plain", product_id: "p-mask", product_name: "Mặt nạ giấy" },
  ],
};

api.getOrderSettings = async () => settings;

createRoot(document.getElementById("root") as HTMLElement).render(
  <div className="app-shell app-shell-studio">
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 12 }}>
      <SessionOrderSettings
        tenantID="tenant-fixture"
        sessionID="session-fixture"
        compact={compact}
      />
    </main>
  </div>,
);
