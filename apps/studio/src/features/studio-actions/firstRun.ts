import type { AIHost, AIHostConfig, StreamSession } from "../../types";

// First run of a brand-new workspace: Studio stays locked until a KOL AI, an active configuration and a
// session exist, and the screens that create them are the locked ones. This creates all three in order.
// It reads what the server really has before every run, so a retry after a partial failure (or a lost
// response) reuses it instead of creating duplicates.
export interface FirstRunClient {
  listAIHosts(tenantID: string): Promise<AIHost[]>;
  listAIConfigs(tenantID: string, hostID: string): Promise<AIHostConfig[]>;
  listStreams(tenantID: string): Promise<StreamSession[]>;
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

export const defaultFirstRunHost = {
  name: "Trúc Ly",
  description: "Người dẫn AI bán hàng livestream",
};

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
      "Bạn là người dẫn AI livestream bán hàng. Luôn dùng thông tin sản phẩm, tồn kho, giá và chính sách đã được hệ thống cung cấp trước khi trả lời.",
    max_duration_sec: 180,
    banned_keywords: ["cam kết chữa khỏi", "giá rẻ nhất thị trường", "bảo đảm lợi nhuận"],
  },
} as Partial<AIHostConfig>;

const firstRunQueues = new Map<string, Promise<void>>();

export async function runFirstRunSetup(
  client: FirstRunClient,
  tenantID: string,
  input: { name: string; description: string },
  now: () => Date = () => new Date(),
): Promise<void> {
  const name = `livento-first-run:${tenantID}`;
  const setup = () => setupInsideLock(client, tenantID, input, now);
  // Web Locks serialize tabs on the same origin. All server reads must happen after acquisition.
  if (typeof navigator !== "undefined" && navigator.locks) {
    await navigator.locks.request(name, setup);
    return;
  }
  // Older browsers retain in-memory protection only; this cannot coordinate separate tabs/devices.
  const pending = (firstRunQueues.get(name) ?? Promise.resolve()).catch(() => {}).then(setup);
  firstRunQueues.set(name, pending);
  try {
    await pending;
  } finally {
    if (firstRunQueues.get(name) === pending) firstRunQueues.delete(name);
  }
}

async function setupInsideLock(
  client: FirstRunClient,
  tenantID: string,
  input: { name: string; description: string },
  now: () => Date = () => new Date(),
): Promise<void> {
  const host =
    (await client.listAIHosts(tenantID))[0] ??
    (await client.createAIHost(tenantID, input.name, input.description));
  const configs = await client.listAIConfigs(tenantID, host.id);
  let config =
    configs.find((item) => item.status === "active") ??
    configs.find((item) => item.status !== "archived");
  if (!config) config = await client.createAIConfig(tenantID, host.id, defaultKolConfig);
  if (config.status === "draft") {
    await client.updateAIConfigStatus(tenantID, host.id, config.id, "approved");
  }
  if (config.status !== "active") {
    await client.updateAIConfigStatus(tenantID, host.id, config.id, "active");
  }
  if ((await client.listStreams(tenantID)).length === 0) {
    // A placeholder draft: Facebook sessions need a verified connection and Page, which only exist after
    // the channel step, so the first session starts without a channel. The guided flow creates the real
    // Facebook session; start is refused while the account is the placeholder.
    await client.createStream(
      tenantID,
      {
        ai_host_id: host.id,
        ai_host_config_id: config.id,
        title: "Phiên livestream đầu tiên (chưa chọn kênh)",
        description:
          "Phiên nháp tạo khi thiết lập không gian làm việc. Chọn kênh phát ở bước kết nối.",
        platform: "tiktok",
        platform_account_id: "pending-connection",
        status: "draft",
        priority: 78,
        auto_start: false,
        scheduled_start_at: new Date(now().getTime() + 30 * 60_000).toISOString(),
        cast: [{ ai_host_id: host.id, ai_host_config_id: config.id, role: "primary", position: 0 }],
        metadata: { ai_host_ids: [host.id], studio_setup_version: 1 },
      } as Partial<StreamSession>,
      // The API rejects a different payload under this key with 409 rather than creating a duplicate.
      `first-run-session:${tenantID}`,
    );
  }
}
