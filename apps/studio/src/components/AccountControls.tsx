import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { api } from "../api";
import type { Workspace } from "../types";

export function openWorkspace(id: string) {
  window.sessionStorage.setItem("livento.studio.workspace", id);
  window.sessionStorage.removeItem("livento.studio.open-session");
  // A document navigation destroys every old tenant's component/request cache.
  window.location.assign(`/studio?workspace=${encodeURIComponent(id)}`);
}

export function AccountControls({
  workspaces = [],
  activeTenantID = "",
  sessionActive = false,
}: {
  workspaces?: Workspace[];
  activeTenantID?: string;
  sessionActive?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  async function logout() {
    if (lock.current) return;
    if (
      sessionActive &&
      !window.confirm("Đăng xuất không kết thúc phiên live đang chạy. Bạn vẫn muốn đăng xuất?")
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api.request("/auth/logout", { method: "POST", body: {} });
      api.clearTokens();
      window.location.replace("/dang-nhap");
    } catch {
      setError("Chưa thể đăng xuất an toàn. Hãy kiểm tra kết nối và thử lại.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="account-controls">
      {workspaces.length > 0 && (
        <label>
          <span>Workspace đang sử dụng</span>
          <select
            aria-label="Workspace đang sử dụng"
            value={activeTenantID}
            disabled={busy || sessionActive}
            onChange={(e) => {
              if (workspaces.some((w) => w.id === e.target.value)) openWorkspace(e.target.value);
            }}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {sessionActive && workspaces.length > 1 && (
        <small>Kết thúc phiên đang chuẩn bị hoặc phát trước khi chuyển workspace.</small>
      )}
      <button
        type="button"
        disabled={busy}
        aria-label={busy ? "Đang đăng xuất…" : "Đăng xuất"}
        onClick={() => void logout()}
      >
        <LogOut size={16} aria-hidden="true" />
        <span>{busy ? "Đang đăng xuất…" : "Đăng xuất"}</span>
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
