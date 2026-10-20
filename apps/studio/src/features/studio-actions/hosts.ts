import type React from "react";
import { api } from "../../api";
import type { AIHost, AIHostConfig } from "../../types";

interface HostsContext {
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  activeTenantID: string;
  setHosts: React.Dispatch<React.SetStateAction<AIHost[]>>;
  activeHost: AIHost;
  activeConfig: AIHostConfig;
  backgroundMusic: boolean;
  volume: number;
  setConfigs: React.Dispatch<React.SetStateAction<AIHostConfig[]>>;
}

export function createHostsActions(context: HostsContext) {
  const {
    runAction,
    activeTenantID,
    setHosts,
    activeHost,
    activeConfig,
    backgroundMusic,
    volume,
    setConfigs,
  } = context;
  async function createAIHost(name: string, description: string) {
    await runAction(
      "ai-host-create",
      "Tạo nhân vật AI",
      () => api.createAIHost(activeTenantID, name, description),
      (host) => {
        setHosts((current) => [host, ...current]);
      },
    );
  }

  /**
   * avatarCatalogID: undefined keeps the host's current avatar, a value pins that catalog avatar. The API
   * re-suggests the avatar's voice when the pick changes, so the voice is sent unchanged.
   */
  async function createAIConfig(avatarCatalogID?: string): Promise<boolean> {
    const created = await runAction(
      "ai-config-create",
      "Tạo phiên bản cấu hình",
      () =>
        api.createAIConfig(activeTenantID, activeHost.id, {
          media_profile: {
            ...activeConfig.media_profile,
            audio_settings: { background_music: backgroundMusic, volume_level: volume },
          },
          prompt_config: activeConfig.prompt_config,
          ...(avatarCatalogID ? { avatar_catalog_id: avatarCatalogID } : {}),
        } as Partial<AIHostConfig>),
      (config) => setConfigs((current) => [config, ...current]),
    );
    return created !== undefined;
  }

  /** Activates `target` (a newer draft/approved version) or, without one, the version on screen. */
  async function activateAIConfig(target?: AIHostConfig) {
    const config = target ?? activeConfig;
    await runAction(
      "ai-config-active",
      "Kích hoạt cấu hình",
      async () => {
        // The API only activates an approved version.
        if (config.status === "draft") {
          await api.updateAIConfigStatus(activeTenantID, activeHost.id, config.id, "approved");
        }
        return api.updateAIConfigStatus(activeTenantID, activeHost.id, config.id, "active");
      },
      () => {
        setConfigs((current) =>
          current.map((item) =>
            item.id === config.id
              ? { ...item, status: "active" }
              : item.ai_host_id === config.ai_host_id && item.status === "active"
                ? { ...item, status: "archived" }
                : item,
          ),
        );
      },
    );
  }
  return { createAIHost, createAIConfig, activateAIConfig };
}
