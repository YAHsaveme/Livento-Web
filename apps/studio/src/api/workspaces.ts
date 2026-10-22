import { defaultTenantID, members, workspaces } from "../mockData";
import type { Workspace, WorkspaceInvitation, WorkspaceMember } from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createWorkspacesApi(transport: ApiTransport) {
  const actions = {
    async listWorkspaces(): Promise<Workspace[]> {
      const result = await transport.request<Workspace[] | null>("/tenants/workspaces/", {
        mock: workspaces,
      });
      return asArray(result);
    },

    async createWorkspace(name: string, slug: string, idempotencyKey?: string): Promise<Workspace> {
      const workspace = await transport.request<Workspace>("/tenants/workspaces/", {
        method: "POST",
        body: { name, slug },
        idempotencyKey,
        mock: {
          id: `tenant-${Date.now()}`,
          name,
          slug,
          created_by: "operator-demo-001",
          created_at: new Date().toISOString(),
        },
      });
      await transport.refreshWorkspaceClaims();
      return workspace;
    },

    async listMembers(tenantID = defaultTenantID): Promise<WorkspaceMember[]> {
      const result = await transport.request<WorkspaceMember[] | null>(
        `/tenants/workspaces/${tenantID}/members/`,
        {
          mock: members,
        },
      );
      return asArray(result);
    },

    async listInvitations(tenantID: string): Promise<WorkspaceInvitation[]> {
      const result = await transport.request<WorkspaceInvitation[] | null>(
        `/tenants/workspaces/${tenantID}/invitations/`,
        { mock: [] },
      );
      return asArray(result);
    },

    async createInvitation(
      tenantID: string,
      email: string,
      role: import("../types").AssignableWorkspaceRole,
    ): Promise<WorkspaceInvitation> {
      return transport.request<WorkspaceInvitation>(
        `/tenants/workspaces/${tenantID}/invitations/`,
        {
          method: "POST",
          body: { email, role },
        },
      );
    },

    async revokeInvitation(tenantID: string, invitationID: string): Promise<void> {
      await transport.request<void>(`/tenants/workspaces/${tenantID}/invitations/${invitationID}`, {
        method: "DELETE",
      });
    },

    async updateMemberRole(
      tenantID: string,
      userID: string,
      role: import("../types").AssignableWorkspaceRole,
    ): Promise<void> {
      await transport.request<void>(`/tenants/workspaces/${tenantID}/members/${userID}`, {
        method: "PUT",
        body: { role },
      });
    },

    async removeMember(tenantID: string, userID: string): Promise<void> {
      await transport.request<void>(`/tenants/workspaces/${tenantID}/members/${userID}`, {
        method: "DELETE",
      });
    },

    async transferWorkspaceOwnership(tenantID: string, targetUserID: string): Promise<void> {
      await transport.request<void>(`/tenants/workspaces/${tenantID}/ownership/transfer`, {
        method: "POST",
        body: { target_user_id: targetUserID },
      });
      await transport.refreshWorkspaceClaims();
    },

    async acceptWorkspaceInvitation(token: string): Promise<WorkspaceMember> {
      const member = await transport.request<WorkspaceMember>(
        "/tenants/workspaces/invitations/accept",
        {
          method: "POST",
          body: { token },
        },
      );
      await transport.refreshWorkspaceClaims();
      return member;
    },
  };
  return actions;
}
