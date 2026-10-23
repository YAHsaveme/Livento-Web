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
      "Tạo người dẫn AI",
      () => api.createAIHost(activeTenantID, name, description),
      (host) => {
        setHosts((current) => [host, ...current]);
      },
    );
  }

  async function updateAIHost(name: string, description: string) {
    const host = await api.updateAIHost(activeTenantID, activeHost.id, name, description);
    setHosts((current) =>
      current.map((item) =>
        item.id === activeHost.id && item.tenant_id === activeTenantID
          ? { ...item, ...host, description: host.description ?? "" }
          : item,
      ),
    );
  }

  async function createAIConfig() {
    await runAction(
      "ai-config-create",
      "Tạo phiên bản cấu hình",
      () =>
        api.createAIConfig(activeTenantID, activeHost.id, {
          media_profile: {
            ...activeConfig.media_profile,
            audio_settings: { background_music: backgroundMusic, volume_level: volume },
          },
          prompt_config: activeConfig.prompt_config,
        } as Partial<AIHostConfig>),
      (config) => setConfigs((current) => [config, ...current]),
    );
  }

  async function activateAIConfig() {
    await runAction(
      "ai-config-active",
      "Kích hoạt cấu hình",
      () => api.updateAIConfigStatus(activeTenantID, activeHost.id, activeConfig.id, "active"),
      () => {
        setConfigs((current) =>
          current.map((config) =>
            config.id === activeConfig.id ? { ...config, status: "active" } : config,
          ),
        );
      },
    );
  }
  return { updateAIHost, createAIHost, createAIConfig, activateAIConfig };
}
