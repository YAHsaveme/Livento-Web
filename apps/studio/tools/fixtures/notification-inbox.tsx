import { createRoot } from "react-dom/client";
import { useState } from "react";
import { api } from "../../src/api";
import { NotificationInbox } from "../../src/features/notifications/NotificationInbox";
import "../../src/styles.scss";
api.setTokens({
  access_token: `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 900, email_verified: true, legal_version: "2026-10-21" }))}.fixture`,
  expires_in: 900,
});
function Fixture() {
  const [tenant, setTenant] = useState("workspace-a");
  const [user, setUser] = useState("user-a");
  const [action, setAction] = useState("");
  return (
    <div style={{ padding: 16 }}>
      <button onClick={() => setTenant("workspace-b")}>Chuyển workspace B</button>
      <button onClick={() => setUser("user-b")}>Chuyển người dùng</button>
      <p role="status">{action}</p>
      <div style={{ display: "flex", justifyContent: "end", marginTop: 20 }}>
        <NotificationInbox
          key={`${tenant}-${user}`}
          tenantID={tenant}
          onNavigate={(target) => setAction(`Đi tới ${target.kind}`)}
        />
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
