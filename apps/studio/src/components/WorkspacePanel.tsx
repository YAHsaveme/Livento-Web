import type {
  AssignableWorkspaceRole,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
} from "../types";
import { MemberManagement } from "./workspace/MemberManagement";
import { WorkspaceSummary } from "./workspace/WorkspaceSummary";
import { CustomerContactSettings } from "./CustomerContactSettings";
import { BillingHistory } from "./BillingHistory";
import { AvatarConnectionsPanel } from "./AvatarConnectionsPanel";

export function WorkspacePanel({
  workspaces,
  activeTenantID,
  members,
  invitations,
  currentUserID,
  busyAction,
  onCreateWorkspace,
  onInvite,
  onRole,
  onRemove,
  onTransfer,
  onRevoke,
}: {
  workspaces: Workspace[];
  activeTenantID: string;
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  currentUserID: string;
  busyAction: string | null;
  onCreateWorkspace: (name: string) => Promise<void>;
  onInvite: (email: string, role: AssignableWorkspaceRole) => Promise<void>;
  onRole: (member: WorkspaceMember, role: AssignableWorkspaceRole) => Promise<void>;
  onRemove: (member: WorkspaceMember) => Promise<void>;
  onTransfer: (member: WorkspaceMember) => Promise<void>;
  onRevoke: (invitation: WorkspaceInvitation) => Promise<void>;
}) {
  return (
    <div className="workspace-layout">
      <WorkspaceSummary
        workspaces={workspaces}
        activeTenantID={activeTenantID}
        busy={busyAction === "workspace-create"}
        onCreate={onCreateWorkspace}
      />
      <MemberManagement
        members={members}
        invitations={invitations}
        currentUserID={currentUserID}
        busyAction={busyAction}
        onInvite={onInvite}
        onRole={onRole}
        onRemove={onRemove}
        onTransfer={onTransfer}
        onRevoke={onRevoke}
      />
      <CustomerContactSettings />
      <AvatarConnectionsPanel
        tenantID={activeTenantID}
        role={members.find((m) => m.user_id === currentUserID)?.role}
      />
      <BillingHistory
        key={activeTenantID}
        tenantID={activeTenantID}
        canExportWorkspace={members.some((m) => m.user_id === currentUserID && m.role === "owner")}
      />
    </div>
  );
}
