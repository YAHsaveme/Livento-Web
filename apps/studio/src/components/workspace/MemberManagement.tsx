import { ShieldAlert, Users } from "lucide-react";
import type { AssignableWorkspaceRole, WorkspaceInvitation, WorkspaceMember } from "../../types";
import { EmptyState, Panel } from "../common";
import { usePaged } from "../common/Pager";
import { InviteMemberForm } from "./InviteMemberForm";
import { MemberRow } from "./MemberRow";
import { PendingInvitations } from "./PendingInvitations";

export function MemberManagement({
  members,
  invitations,
  currentUserID,
  busyAction,
  onInvite,
  onRole,
  onRemove,
  onTransfer,
  onRevoke,
}: {
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  currentUserID: string;
  busyAction: string | null;
  onInvite: (email: string, role: AssignableWorkspaceRole) => Promise<void>;
  onRole: (member: WorkspaceMember, role: AssignableWorkspaceRole) => Promise<void>;
  onRemove: (member: WorkspaceMember) => Promise<void>;
  onTransfer: (member: WorkspaceMember) => Promise<void>;
  onRevoke: (invitation: WorkspaceInvitation) => Promise<void>;
}) {
  const actorRole = members.find((member) => member.user_id === currentUserID)?.role || null;
  const canInvite = actorRole === "owner" || actorRole === "admin";
  const paged = usePaged(members, 10);

  return (
    <Panel
      title="Thành viên và vai trò"
      icon={Users}
      action={<span className="panel-count">{members.length} thành viên</span>}
    >
      {canInvite && (
        <InviteMemberForm busy={busyAction === "invitation-create"} onInvite={onInvite} />
      )}
      {!canInvite && (
        <div className="permission-notice">
          <ShieldAlert size={17} />
          <span>Bạn có quyền xem danh sách thành viên.</span>
        </div>
      )}
      <div className="member-list">
        {members.length === 0 ? (
          <EmptyState icon={Users} title="Chưa có thành viên" text="Chưa có dữ liệu thành viên." />
        ) : (
          paged.rows.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              actorRole={actorRole}
              isCurrentUser={member.user_id === currentUserID}
              busyAction={busyAction}
              onRole={onRole}
              onRemove={onRemove}
              onTransfer={onTransfer}
            />
          ))
        )}
      </div>
      {paged.pager}
      {canInvite && (
        <PendingInvitations invitations={invitations} busyAction={busyAction} onRevoke={onRevoke} />
      )}
    </Panel>
  );
}
