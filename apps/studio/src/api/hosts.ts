import { aiConfigs, aiHosts, defaultTenantID, workspaces } from "../mockData";
import type { AIHost, AIHostConfig } from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createHostsApi(transport: ApiTransport) {
  const actions = {
    async listAIHosts(tenantID = defaultTenantID): Promise<AIHost[]> {
      const result = await transport.request<AIHost[] | null>(`/workspaces/${tenantID}/ai-hosts/`, {
        mock: aiHosts,
      });
      return asArray(result);
    },

    async createAIHost(tenantID: string, name: string, description: string): Promise<AIHost> {
      return transport.request<AIHost>(`/workspaces/${tenantID}/ai-hosts/`, {
        method: "POST",
        body: { name, description },
        mock: {
          id: `host-${Date.now()}`,
          tenant_id: tenantID,
          name,
          description,
          created_at: new Date().toISOString(),
        },
      });
    },

    async updateAIHost(
      tenantID: string,
      hostID: string,
      name: string,
      description: string,
    ): Promise<AIHost> {
      return transport.request<AIHost>(`/workspaces/${tenantID}/ai-hosts/${hostID}`, {
        method: "PUT",
        body: { name, description },
        mock: {
          ...aiHosts.find((host) => host.id === hostID),
          id: hostID,
          tenant_id: tenantID,
          name,
          description,
          updated_at: new Date().toISOString(),
        },
      });
    },

    async listAIConfigs(tenantID: string, hostID: string): Promise<AIHostConfig[]> {
      const result = await transport.request<AIHostConfig[] | null>(
        `/workspaces/${tenantID}/ai-hosts/${hostID}/configs`,
        {
          mock: aiConfigs.filter((config) => config.ai_host_id === hostID),
        },
      );
      return asArray(result);
    },

    async createAIConfig(
      tenantID: string,
      hostID: string,
      config: Partial<AIHostConfig>,
    ): Promise<AIHostConfig> {
      return transport.request<AIHostConfig>(`/workspaces/${tenantID}/ai-hosts/${hostID}/configs`, {
        method: "POST",
        body: config,
        mock: {
          ...aiConfigs[0],
          id: `cfg-${Date.now()}`,
          ai_host_id: hostID,
          tenant_id: tenantID,
          status: "draft",
          version: aiConfigs[0].version + 1,
          created_at: new Date().toISOString(),
        },
      });
    },

    async updateAIConfigStatus(
      tenantID: string,
      hostID: string,
      configID: string,
      status: "approved" | "active",
    ): Promise<{ ok: true }> {
      return transport.request<{ ok: true }>(
        `/workspaces/${tenantID}/ai-hosts/${hostID}/configs/${configID}/status`,
        {
          method: "PUT",
          body: { status },
          mock: { ok: true },
        },
      );
    },
  };
  return actions;
}
