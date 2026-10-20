import { workspaces } from "../mockData";
import type { AIRuntimeAvatar, AvatarCatalogItem } from "../types";
import { parseAvatarCatalog } from "./avatarCatalog";
import { mockAvatarCatalog } from "../mockAvatarCatalog";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createAvatarsApi(transport: ApiTransport) {
  const actions = {
    async listAvatarCatalog(tenantID: string): Promise<AvatarCatalogItem[]> {
      const result = await transport.request<{ avatars: unknown }>(
        `/workspaces/${tenantID}/ai-runtime/avatar-catalog`,
        { mock: { avatars: mockAvatarCatalog } },
      );
      return parseAvatarCatalog(result);
    },

    async createAIRuntimeAvatar(
      tenantID: string,
      input: {
        ai_host_id: string;
        ai_host_config_id?: string;
        scope?: "half" | "full";
        ref_photo_url?: string;
        voice?: string;
      },
    ): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(`/workspaces/${tenantID}/ai-runtime/avatars/`, {
        method: "POST",
        body: input,
        fallbackOnError: false,
      });
    },

    async listAIRuntimeAvatars(tenantID: string, aiHostID?: string): Promise<AIRuntimeAvatar[]> {
      const query = aiHostID ? `?ai_host_id=${encodeURIComponent(aiHostID)}` : "";
      const result = await transport.request<{ avatars: AIRuntimeAvatar[] }>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${query}`,
        {
          mock: { avatars: [] },
        },
      );
      return asArray(result.avatars);
    },

    async getAIRuntimeAvatar(tenantID: string, avatarID: string): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`,
        {
          fallbackOnError: false,
        },
      );
    },

    async updateAIRuntimeAvatar(
      tenantID: string,
      avatarID: string,
      input: { scope?: "half" | "full"; ref_photo_url?: string; voice?: string },
    ): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`,
        {
          method: "PUT",
          body: input,
          fallbackOnError: false,
        },
      );
    },

    async deleteAIRuntimeAvatar(tenantID: string, avatarID: string): Promise<void> {
      await transport.request(`/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`, {
        method: "DELETE",
        fallbackOnError: false,
      });
    },

    async regenerateAIRuntimeAvatarIdle(
      tenantID: string,
      avatarID: string,
    ): Promise<Record<string, unknown>> {
      return transport.request<Record<string, unknown>>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/idle/regenerate`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },
  };
  return actions;
}
