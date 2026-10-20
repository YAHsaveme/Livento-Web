import type { AIHostConfig, AvatarCatalogItem } from "../../types";

/** The avatar currently live for a host: its active configuration, else the one shown on screen. */
export function hostActiveConfig(
  configs: AIHostConfig[],
  hostID: string,
  fallback: AIHostConfig,
): AIHostConfig {
  return (
    configs.find((config) => config.ai_host_id === hostID && config.status === "active") ?? fallback
  );
}

/** Newest draft/approved version that is newer than the live one: the version "Kích hoạt" must act on. */
export function pendingConfig(
  configs: AIHostConfig[],
  hostID: string,
  live: AIHostConfig,
): AIHostConfig | undefined {
  return configs
    .filter(
      (config) =>
        config.ai_host_id === hostID &&
        (config.status === "draft" || config.status === "approved") &&
        config.version > live.version,
    )
    .sort((a, b) => b.version - a.version)[0];
}

/** A catalog id is sent only for a different pick; absent makes the API keep the active pin. */
export function avatarPinForCreate(
  picked: AvatarCatalogItem | undefined,
  currentAvatarID: string,
): string | undefined {
  return picked && picked.eligible && picked.id !== currentAvatarID ? picked.id : undefined;
}

/** Roving-focus target for a radio group: arrow keys skip locked cards, Home/End jump to the ends. */
export function nextAvatarIndex(
  items: AvatarCatalogItem[],
  from: number,
  key: string,
): number | null {
  const enabled = items.map((item, index) => (item.eligible ? index : -1)).filter((i) => i >= 0);
  if (enabled.length === 0) return null;
  if (key === "Home") return enabled[0];
  if (key === "End") return enabled[enabled.length - 1];
  const forward = key === "ArrowRight" || key === "ArrowDown";
  const backward = key === "ArrowLeft" || key === "ArrowUp";
  if (!forward && !backward) return null;
  const position = enabled.indexOf(from);
  const next = position < 0 ? 0 : (position + (forward ? 1 : -1) + enabled.length) % enabled.length;
  return enabled[next];
}

export const lockedReasonText: Record<string, string> = {
  plan_required: "Cần nâng cấp gói để dùng nhân vật này",
};

/** Request body for a new version: cloned from the host's live version, never from a stale stream config. */
export function newConfigBody(
  base: AIHostConfig,
  audio: { backgroundMusic: boolean; volume: number },
  avatarCatalogID?: string,
): Partial<AIHostConfig> {
  return {
    media_profile: {
      ...base.media_profile,
      audio_settings: { background_music: audio.backgroundMusic, volume_level: audio.volume },
    },
    prompt_config: base.prompt_config,
    ...(avatarCatalogID ? { avatar_catalog_id: avatarCatalogID } : {}),
  };
}
