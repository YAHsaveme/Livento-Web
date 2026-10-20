import { api } from "../../api";
import { withAvatarChoices, type AvatarChoices } from "../avatar-picker/logic";
import type {
  AIHostConfig,
  AIRuntimeCatalogPreparation,
  AIRuntimeSession,
  LiveKitEgress,
  Platform,
  StreamCastMember,
} from "../../types";

export const statusOrder = [
  "draft",
  "scheduled",
  "preparing",
  "ready",
  "live",
  "paused",
  "ending",
  "ended",
];

export const maxStudioCastMembers = 4;

export const voiceProfileStoragePrefix = "livento.voice-profile";

export const oauthHostSuffixes: Partial<Record<Platform, string[]>> = {
  tiktok: ["tiktok.com"],
  tiktok_shop: ["tiktok.com", "services.tiktokshop.com", "services.us.tiktokshop.com"],
  youtube: ["accounts.google.com"],
  facebook: ["facebook.com"],
  instagram: ["facebook.com", "instagram.com"],
  twitch: ["id.twitch.tv"],
  shopee: ["shopee.vn", "shopee.com"],
  lazada: ["lazada.vn", "lazada.com"],
  zalo: ["zalo.me"],
  x: ["x.com", "twitter.com"],
  linkedin: ["linkedin.com"],
  kick: ["kick.com"],
};

export function isTrustedOAuthURL(value: string, platform: Platform) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    return (oauthHostSuffixes[platform] || []).some(
      (suffix) => url.hostname === suffix || url.hostname.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
}

export function catalogPreparationFromSession(
  session: AIRuntimeSession | null,
): AIRuntimeCatalogPreparation | null {
  const value = session?.metadata?.catalog_preparation;
  if (!value || typeof value !== "object") return null;
  const productCount = (value as { product_count?: unknown }).product_count;
  if (typeof productCount !== "number" || !Number.isInteger(productCount) || productCount < 0)
    return null;
  return value as AIRuntimeCatalogPreparation;
}

export function isActiveEgress(egress: LiveKitEgress) {
  if (egress.status !== "EGRESS_ACTIVE") return false;
  return (egress.stream_results || []).every(
    (result) => !result.error && (!result.status || result.status === "ACTIVE"),
  );
}

export function isTerminalEgress(egress: LiveKitEgress) {
  return ["EGRESS_COMPLETE", "EGRESS_FAILED", "EGRESS_ABORTED", "EGRESS_LIMIT_REACHED"].includes(
    egress.status,
  );
}

export function readStoredVoiceProfileID(tenantID: string, sessionID: string) {
  try {
    return (
      window.localStorage.getItem(`${voiceProfileStoragePrefix}.${tenantID}.${sessionID}`) || ""
    );
  } catch {
    return "";
  }
}

export function storeVoiceProfileID(tenantID: string, sessionID: string, profileID: string) {
  try {
    const key = `${voiceProfileStoragePrefix}.${tenantID}.${sessionID}`;
    if (profileID) window.localStorage.setItem(key, profileID);
    else window.localStorage.removeItem(key);
  } catch {
    // Local persistence is optional; the in-memory selection remains usable.
  }
}

export async function waitForActiveEgress(
  tenantID: string,
  sessionID: string,
  started: LiveKitEgress,
): Promise<LiveKitEgress> {
  let current = started;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (isActiveEgress(current)) return current;
    if (isTerminalEgress(current)) {
      throw new Error(current.error || current.details || "Đầu ra phát sóng không thể khởi động.");
    }
    await new Promise((resolve) => window.setTimeout(resolve, 750));
    const items = await api.listLiveKitEgress(tenantID, sessionID, false);
    current = items.find((item) => item.egress_id === started.egress_id) || current;
  }
  throw new Error("Đầu ra phát sóng chưa sẵn sàng sau thời gian chờ an toàn. Hãy thử lại.");
}

export function studioCastFromHosts(
  hostIDs: string[],
  configs: AIHostConfig[],
  pinnedCast: StreamCastMember[] = [],
  choices: AvatarChoices = {},
): { members: StreamCastMember[]; missingHostIDs: string[] } {
  const members: StreamCastMember[] = [];
  const missingHostIDs: string[] = [];
  hostIDs.forEach((hostID, position) => {
    const pinned = pinnedCast.find((item) => item.ai_host_id === hostID);
    const config = pinned
      ? configs.find(
          (item) =>
            item.id === pinned.ai_host_config_id &&
            item.ai_host_id === hostID &&
            item.status === "active",
        )
      : configs.find((item) => item.ai_host_id === hostID && item.status === "active");
    if (!config) {
      missingHostIDs.push(hostID);
      return;
    }
    members.push({
      ai_host_id: hostID,
      ai_host_config_id: config.id,
      role: position === 0 ? "primary" : "cohost",
      position,
    });
  });
  return { members: withAvatarChoices(members, choices), missingHostIDs };
}

export function resolveCommentRelayIngestURL() {
  try {
    const apiURL = new URL(api.baseURL, window.location.origin);
    return new URL("/api/v1/comment-relay/messages", apiURL.origin).toString();
  } catch {
    return `${window.location.origin}/api/v1/comment-relay/messages`;
  }
}
