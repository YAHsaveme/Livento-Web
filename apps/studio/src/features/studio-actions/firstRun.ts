import type { AIHost, AIHostConfig, StreamSession } from "../../types";

// First run of a brand-new workspace: Studio stays locked until a KOL AI, an active configuration and a
// session exist, and the screens that create them are the locked ones. This creates all three in order
// and can be repeated after a partial failure: it reuses what already exists.
export interface FirstRunClient {
  createAIHost(tenantID: string, name: string, description: string): Promise<AIHost>;
  createAIConfig(
    tenantID: string,
    hostID: string,
    config: Partial<AIHostConfig>,
  ): Promise<AIHostConfig>;
  updateAIConfigStatus(
    tenantID: string,
    hostID: string,
    configID: string,
    status: "approved" | "active",
  ): Promise<unknown>;
  createStream(
    tenantID: string,
    body: Partial<StreamSession>,
    idempotencyKey?: string,
  ): Promise<StreamSession>;
}

export interface FirstRunExisting {
  host?: AIHost;
  configs: AIHostConfig[];
  hasStream: boolean;
}

export const defaultKolConfig: Partial<AIHostConfig> = {
  media_profile: {
    style_preset: "demo sản phẩm",
    resolution: "1080p",
    frame_count: 240,
    voice_provider: "vieneu",
    voice_id: "Trúc Ly",
    audio_settings: { background_music: false, volume_level: 70 },
  },
  prompt_config: {
    system_prompt:
      "Bạn là KOL AI livestream bán hàng. Luôn dùng thông tin sản phẩm, tồn kho, giá và chính sách đã được hệ thống cung cấp trước khi trả lời.",
    max_duration_sec: 180,
    banned_keywords: ["cam kết chữa khỏi", "giá rẻ nhất thị trường", "bảo đảm lợi nhuận"],
  },
} as Partial<AIHostConfig>;

export async function runFirstRunSetup(
  client: FirstRunClient,
  tenantID: string,
  input: { name: string; description: string },
  existing: FirstRunExisting,
  now: () => Date = () => new Date(),
): Promise<void> {
  const host =
    existing.host ?? (await client.createAIHost(tenantID, input.name, input.description));
  let config = existing.configs.find(
    (item) => item.ai_host_id === host.id && item.status !== "archived",
  );
  if (!config) config = await client.createAIConfig(tenantID, host.id, defaultKolConfig);
  if (config.status === "draft") {
    await client.updateAIConfigStatus(tenantID, host.id, config.id, "approved");
  }
  if (config.status !== "active") {
    await client.updateAIConfigStatus(tenantID, host.id, config.id, "active");
  }
  if (!existing.hasStream) {
    // The Facebook account is bound later in the guided flow; start is refused while it is the placeholder.
    await client.createStream(
      tenantID,
      {
        ai_host_id: host.id,
        ai_host_config_id: config.id,
        title: "Phiên livestream đầu tiên",
        description: "Phiên được tạo khi thiết lập workspace.",
        platform: "facebook",
        platform_account_id: "pending-connection",
        status: "draft",
        priority: 78,
        auto_start: false,
        scheduled_start_at: new Date(now().getTime() + 30 * 60_000).toISOString(),
        metadata: { ai_host_ids: [host.id], studio_setup_version: 1 },
      } as Partial<StreamSession>,
      `studio-first-run-${tenantID}`,
    );
  }
}
