import { openWorkspace } from "../../components/AccountControls";
import type React from "react";
import { api } from "../../api";
import { workspaceSlug } from "../../customer/format";
import type { Workspace, WorkspaceInvitation, WorkspaceMember } from "../../types";

interface WorkspaceContext {
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  setWorkspaces: React.Dispatch<React.SetStateAction<Workspace[]>>;
  activeTenantID: string;
  setInvitations: React.Dispatch<React.SetStateAction<WorkspaceInvitation[]>>;
  setMembers: React.Dispatch<React.SetStateAction<WorkspaceMember[]>>;
}

export function createWorkspaceActions(context: WorkspaceContext) {
  const { runAction, setWorkspaces, activeTenantID, setInvitations, setMembers } = context;
  async function createWorkspace(name: string) {
    await runAction(
      "workspace-create",
      "Tạo không gian làm việc",
      () => api.createWorkspace(name, workspaceSlug(name)),
      (workspace) => {
        setWorkspaces((current) => [workspace, ...current]);
        openWorkspace(workspace.id);
      },
    );
  }

  async function inviteWorkspaceMember(
    email: string,
    role: import("../../types").AssignableWorkspaceRole,
  ) {
    await runAction(
      "invitation-create",
      "Gửi lời mời thành viên",
      () => api.createInvitation(activeTenantID, email, role),
      (invitation) => {
        setInvitations((current) => [invitation, ...current]);
      },
    );
  }

  async function updateWorkspaceMemberRole(
    member: WorkspaceMember,
    role: import("../../types").AssignableWorkspaceRole,
  ) {
    await runAction(
      `member-role-${member.user_id}`,
      "Cập nhật vai trò",
      () => api.updateMemberRole(activeTenantID, member.user_id, role),
      () => {
        setMembers((current) =>
          current.map((item) => (item.user_id === member.user_id ? { ...item, role } : item)),
        );
      },
    );
  }

  async function removeWorkspaceMember(member: WorkspaceMember) {
    if (
      !window.confirm(
        `Xóa ${member.full_name || member.email || member.user_id} khỏi nhóm làm việc?`,
      )
    )
      return;
    await runAction(
      `member-remove-${member.user_id}`,
      "Xóa thành viên",
      () => api.removeMember(activeTenantID, member.user_id),
      () => {
        setMembers((current) => current.filter((item) => item.user_id !== member.user_id));
      },
    );
  }

  async function transferWorkspaceOwnership(member: WorkspaceMember) {
    if (
      !window.confirm(
        `Chuyển quyền chủ sở hữu cho ${member.full_name || member.email || member.user_id}? Vai trò của bạn sẽ đổi thành Quản trị.`,
      )
    )
      return;
    await runAction(
      `member-owner-${member.user_id}`,
      "Chuyển quyền sở hữu",
      () => api.transferWorkspaceOwnership(activeTenantID, member.user_id),
      () => {
        setMembers((current) =>
          current.map((item) =>
            item.user_id === member.user_id
              ? { ...item, role: "owner" }
              : item.user_id === api.userID
                ? { ...item, role: "admin" }
                : item,
          ),
        );
      },
    );
  }

  async function revokeWorkspaceInvitation(invitation: WorkspaceInvitation) {
    await runAction(
      `invitation-revoke-${invitation.id}`,
      "Thu hồi lời mời",
      () => api.revokeInvitation(activeTenantID, invitation.id),
      () => {
        setInvitations((current) => current.filter((item) => item.id !== invitation.id));
      },
    );
  }
  return {
    createWorkspace,
    inviteWorkspaceMember,
    updateWorkspaceMemberRole,
    removeWorkspaceMember,
    transferWorkspaceOwnership,
    revokeWorkspaceInvitation,
  };
}
