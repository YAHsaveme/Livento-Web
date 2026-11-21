import React from "react";
import { createRoot } from "react-dom/client";
import { SessionOrderSettings } from "../../src/components/studio/SessionOrderSettings";
import { api } from "../../src/api";
import type {
  OrderSettings,
  OrderSettingsBody,
  OrderSettingsCode,
} from "../../src/features/order-tracking/types";
// Same real CSS as tools/fixtures/viewer-syntax.tsx, so .app-shell and the order-settings block
// render exactly like the app (the component's own styles live in styles/order-tracking).
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";
import "../../src/styles/_p1-console.scss";
import "../../src/styles/_customer-ready.scss";
import "../../src/styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";

// ?scenario=saved-off  a session that already has one SAVED code and the switch off: the neutral
//                      guide must show (default: a fresh session, never had a code, switch off)
// ?compact=1  live-room variant (collapsed <details>)
// ?theme=light|dark  (default dark, like the other fixtures)
const query = new URL(location.href).searchParams;
const compact = query.has("compact");
const savedOff = query.get("scenario") === "saved-off";
document.documentElement.dataset.theme = query.get("theme") || "dark";

// Two session products; "saved-off" starts with A01 stored, the fresh session with none.
const products = [
  { session_product_id: "sp-a01", product_id: "p-serum", product_name: "Serum dưỡng ẩm" },
  { session_product_id: "sp-b02", product_id: "p-sunscreen", product_name: "Kem chống nắng" },
];

// Server state the stub answers from; a PUT updates it, so the answer the form adopts follows
// the save, like the real API would.
let savedEnabled = false;
let savedCodes: OrderSettingsCode[] = savedOff
  ? [{ ...products[0], code: "A01", accepting: true }]
  : [];

const settings = (): OrderSettings => ({
  enabled: savedEnabled,
  editable: true,
  session_status: "ready",
  tracking_started_at: null,
  expires_at: null,
  codes: savedCodes,
  products,
});

const puts: OrderSettingsBody[] = [];
api.getOrderSettings = async () => settings();
api.setOrderSettings = async (_tenantID: string, _sessionID: string, body: OrderSettingsBody) => {
  puts.push(JSON.parse(JSON.stringify(body)));
  savedEnabled = body.enabled;
  savedCodes = body.codes.map((c) => ({
    ...(products.find((p) => p.session_product_id === c.session_product_id) ?? products[0]),
    code: c.code,
    accepting: c.accepting,
  }));
  return settings();
};
(window as unknown as { __orderPuts: OrderSettingsBody[] }).__orderPuts = puts;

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
