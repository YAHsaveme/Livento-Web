import { Crown, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { roleLabel } from "../../labels";
import type { AssignableWorkspaceRole, WorkspaceMember } from "../../types";
import { ActionButton, StatusPill } from "../common";
import { assignableWorkspaceRoles } from "./workspaceRoles";

export function MemberRow({
  member,
  actorRole,
  isCurrentUser,
  busyAction,
  onRole,
  onRemove,
  onTransfer,
}: {
  member: WorkspaceMember;
  actorRole: WorkspaceMember["role"] | null;
  isCurrentUser: boolean;
  busyAction: string | null;
  onRole: (member: WorkspaceMember, role: AssignableWorkspaceRole) => Promise<void>;
  onRemove: (member: WorkspaceMember) => Promise<void>;
  onTransfer: (member: WorkspaceMember) => Promise<void>;
}) {
  const initialRole = member.role === "owner" ? "viewer" : member.role;
  const [role, setRole] = useState<AssignableWorkspaceRole>(initialRole);
  const ownerControls = actorRole === "owner" && member.role !== "owner";
  const canRemove =
    !isCurrentUser &&
    member.role !== "owner" &&
    (actorRole === "owner" || (actorRole === "admin" && member.role !== "admin"));
  const name = member.full_name?.trim() || member.email || member.user_id;

  return (
    <div className="member-row">
      <div className="member-identity">
        <strong>
          {name}
          {isCurrentUser ? " (Bạn)" : ""}
        </strong>
        <span>{member.email || member.user_id}</span>
      </div>
      <StatusPill
        label={roleLabel(member.role)}
        tone={member.role === "owner" ? "good" : member.role === "admin" ? "info" : "warn"}
      />
      <span className={`member-state ${member.is_active ? "active" : "inactive"}`}>
        {member.is_active ? "Đang hoạt động" : "Đã khóa"}
      </span>
      <div className="member-actions">
        {ownerControls && (
          <>
            <select
              aria-label={`Vai trò của ${name}`}
              value={role}
              onChange={(event) => setRole(event.target.value as AssignableWorkspaceRole)}
            >
              {assignableWorkspaceRoles.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <ActionButton
              icon={Save}
              label="Lưu vai trò"
              compact
              variant="secondary"
              busy={busyAction === `member-role-${member.user_id}`}
              disabled={role === member.role}
              onClick={() => void onRole(member, role)}
            />
            <ActionButton
              icon={Crown}
              label="Chuyển owner"
              compact
              variant="secondary"
              busy={busyAction === `member-owner-${member.user_id}`}
              onClick={() => void onTransfer(member)}
            />
          </>
        )}
        {canRemove && (
          <ActionButton
            icon={Trash2}
            label="Xóa"
            compact
            variant="danger"
            busy={busyAction === `member-remove-${member.user_id}`}
            onClick={() => void onRemove(member)}
          />
        )}
      </div>
    </div>
  );
}
