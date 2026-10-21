// Browser-test entry only. Not referenced by production HTML/build entries.
import { createRoot } from "react-dom/client";
import { BillingHistory } from "../../src/components/BillingHistory";
import { api } from "../../src/api";
import "../../src/styles.scss";
api.setTokens({
  access_token: `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ user_id: "fixture-user", email_verified: true, legal_version: "2026-10-21", exp: Math.floor(Date.now() / 1000) + 900 })).replace(/=/g, "")}.fixture`,
  refresh_token: "",
  expires_in: 900,
});
createRoot(document.getElementById("root")!).render(
  <BillingHistory tenantID="fixture-workspace" canExportWorkspace />,
);
