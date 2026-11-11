import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { api } from "../api";
import type { Workspace, WorkspaceMember, WorkspaceRole } from "../types";

const workspaceRoleLabels: Record<WorkspaceRole, string> = {
  owner: "Chủ sở hữu",
  admin: "Quản trị viên",
  content: "Nội dung",
  operator: "Vận hành",
  moderator: "Kiểm duyệt viên",
  viewer: "Chỉ xem",
  member: "Thành viên",
};

function accountInitials(displayName: string) {
  const words = displayName.replace(/@.*$/, "").trim().split(/\s+/).filter(Boolean);
  const first = Array.from(words[0] ?? "L")[0] ?? "L";
  const last = words.length > 1 ? (Array.from(words.at(-1) ?? "")[0] ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase("vi-VN");
}

export function openWorkspace(id: string, openSessionID = "") {
  window.sessionStorage.setItem("livento.studio.workspace", id);
  // With a session id (the "live elsewhere" suggestion) the other workspace opens in that live room.
  if (openSessionID) window.sessionStorage.setItem("livento.studio.open-session", openSessionID);
  else window.sessionStorage.removeItem("livento.studio.open-session");
  // A document navigation destroys every old tenant's component/request cache.
  window.location.assign(`/studio?workspace=${encodeURIComponent(id)}`);
}

export function AccountControls({
  variant,
  workspaces = [],
  activeTenantID = "",
  sessionActive = false,
  member = null,
  workspaceName,
}: {
  variant: "topbar" | "sidebar";
  workspaces?: Workspace[];
  activeTenantID?: string;
  sessionActive?: boolean;
  member?: WorkspaceMember | null;
  workspaceName?: string;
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
  if (variant === "topbar")
    return (
      <div className="account-controls account-controls--topbar">
        {workspaces.length > 0 && (
          <label>
            <span>Không gian làm việc đang sử dụng</span>
            <select
              aria-label="Không gian làm việc đang sử dụng"
              value={activeTenantID}
              disabled={sessionActive}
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
          <small>
            Kết thúc phiên đang chuẩn bị hoặc phát trước khi chuyển không gian làm việc.
          </small>
        )}
      </div>
    );

  const displayName =
    member?.full_name?.trim() ||
    member?.email?.trim() ||
    workspaceName?.trim() ||
    "Tài khoản LIVENTO";
  const accountContext = [
    member ? workspaceRoleLabels[member.role] : "",
    workspaceName?.trim() ?? "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="account-controls account-controls--sidebar">
      <div className="sidebar-account-card">
        <span className="sidebar-account-avatar" aria-hidden="true">
          {accountInitials(displayName)}
        </span>
        <span className="sidebar-account-copy">
          <strong title={displayName}>{displayName}</strong>
          {member?.email && member.email !== displayName && (
            <small title={member.email}>{member.email}</small>
          )}
          <small>{accountContext || "Tài khoản đang đăng nhập"}</small>
        </span>
      </div>
      <div className="sidebar-account-actions">
        <button
          className="sidebar-account-logout"
          type="button"
          disabled={busy}
          aria-label={busy ? "Đang đăng xuất…" : "Đăng xuất"}
          title={busy ? "Đang đăng xuất…" : "Đăng xuất"}
          onClick={() => void logout()}
        >
          <LogOut size={18} aria-hidden="true" />
          <span>{busy ? "Đang đăng xuất…" : "Đăng xuất"}</span>
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
