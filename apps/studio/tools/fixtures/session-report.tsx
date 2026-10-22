import { createRoot } from "react-dom/client";
import { useState } from "react";
import { api } from "../../src/api";
import { SessionHistoryPanel } from "../../src/features/session-history/SessionHistoryPanel";
import "../../src/styles.scss";
api.setTokens({
  access_token: `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 900, email_verified: true, legal_version: "2026-10-21" }))}.fixture`,
  expires_in: 900,
});
function Fixture() {
  const [tenant, setTenant] = useState("workspace-a");
  return (
    <div style={{ padding: 16, maxWidth: 1200, margin: "0 auto" }}>
      <button type="button" onClick={() => setTenant("workspace-b")}>
        Chuyển workspace B
      </button>
      <SessionHistoryPanel key={tenant} tenantID={tenant} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
