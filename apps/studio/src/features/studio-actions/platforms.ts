import type React from "react";
import { api } from "../../api";
import { platformLabel } from "../../labels";
import { rememberPlatformOAuthRequest } from "../../site/platform/oauthStorage";
import { rememberTikTokOAuthTenant } from "../../site/tiktok/oauthStorage";
import type {
  Platform,
  PlatformIntegrationStatus,
  PlatformOAuthConnection,
  PlatformRouteResponse,
  StreamSession,
} from "../../types";
import { isTrustedOAuthURL } from "./support";
import { facebookConnectionError } from "../facebook/connectionErrors";

interface PlatformsContext {
  reloadCatalog: () => void;
  setToast: React.Dispatch<React.SetStateAction<string>>;
  platformComment: string;
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ) => Promise<T | undefined>;
  activeTenantID: string;
  selectedStream: StreamSession;
  selectedPlatform: Platform;
  setPlatformResult: React.Dispatch<React.SetStateAction<PlatformRouteResponse | null>>;
  setPlatformIntegrations: React.Dispatch<React.SetStateAction<PlatformIntegrationStatus[]>>;
  setPlatformConnections: React.Dispatch<React.SetStateAction<PlatformOAuthConnection[]>>;
}

export function createPlatformsActions(context: PlatformsContext) {
  const {
    reloadCatalog,
    setToast,
    platformComment,
    runAction,
    activeTenantID,
    selectedStream,
    selectedPlatform,
    setPlatformResult,
    setPlatformIntegrations,
    setPlatformConnections,
  } = context;
  async function routePlatformEvent() {
    if (!import.meta.env.DEV) {
      setToast("Tính năng thử bình luận chỉ dùng trong môi trường kiểm tra.");
      return;
    }
    if (platformComment.trim().length < 2) {
      setToast("Vui lòng nhập nội dung kiểm thử.");
      return;
    }
    await runAction(
      "platform-route",
      "Chuẩn hóa sự kiện nền tảng",
      () =>
        api.routePlatformEvent({
          tenant_id: activeTenantID,
          session_id: selectedStream.id,
          platform: selectedPlatform,
          event_id: `web-comment-${Date.now()}`,
          correlation_id: `corr-${Date.now()}`,
          payload: {
            event_type: platformComment.includes("?") ? "question" : "comment",
            comment_id: `comment-${Date.now()}`,
            comment: platformComment,
            user: {
              open_id: "viewer-web-001",
              nickname: "Khách Live",
              is_vip: true,
            },
            product_id: "prod-skincare-001",
            sku: "SKU-MAIN",
          },
          metadata: {
            source_surface: "livento_frontend",
            campaign_id: "skincare-night",
          },
        }),
      (result) => setPlatformResult(result),
    );
  }

  async function checkPlatformReadiness() {
    await runAction(
      "platform-readiness",
      `Kiểm tra mức sẵn sàng ${platformLabel(selectedPlatform)}`,
      () => api.getPlatformReadiness(activeTenantID, selectedPlatform),
      (updated) =>
        setPlatformIntegrations((current) =>
          current.map((item) => (item.platform.id === updated.platform.id ? updated : item)),
        ),
    );
  }

  async function connectPlatform(platform: Platform) {
    if (platform === "tiktok") {
      await runAction(
        "platform-connect-tiktok",
        "Mở trang kết nối TikTok",
        () => api.buildTikTokAuthorizationURL(activeTenantID),
        (authorization) => {
          if (!isTrustedOAuthURL(authorization.authorization_url, "tiktok")) {
            throw new Error("Địa chỉ ủy quyền TikTok không thuộc miền tin cậy.");
          }
          rememberTikTokOAuthTenant(activeTenantID, authorization.state);
          window.location.assign(authorization.authorization_url);
        },
      );
      return;
    }
    await runAction(
      `platform-connect-${platform}`,
      `Mở trang kết nối ${platformLabel(platform)}`,
      async () => {
        try {
          return await api.buildPlatformAuthorizationURL(activeTenantID, platform);
        } catch (error) {
          if (platform === "facebook") throw new Error(facebookConnectionError(error));
          throw error;
        }
      },
      (authorization) => {
        if (!isTrustedOAuthURL(authorization.authorization_url, platform)) {
          throw new Error(`Địa chỉ ủy quyền ${platformLabel(platform)} không thuộc miền tin cậy.`);
        }
        rememberPlatformOAuthRequest(activeTenantID, platform, authorization.state);
        window.location.assign(authorization.authorization_url);
      },
    );
  }

  async function refreshPlatformConnection(connectionID: string) {
    await runAction(
      `platform-refresh-${connectionID}`,
      `Làm mới kết nối ${platformLabel(selectedPlatform)}`,
      async () => {
        const updated = await api.refreshPlatformConnection(
          activeTenantID,
          selectedPlatform,
          connectionID,
        );
        if (selectedPlatform !== "tiktok_shop") return [updated];
        try {
          return await api.listPlatformConnections(activeTenantID, "tiktok_shop");
        } catch {
          throw new Error(
            "Quyền TikTok Shop đã được làm mới nhưng chưa tải lại được danh sách cửa hàng. Hãy tải lại tài khoản để xem trạng thái mới nhất.",
          );
        }
      },
      (updated) => {
        reloadCatalog();
        setPlatformConnections((current) => {
          if (current.some((item) => item.platform !== selectedPlatform)) return current;
          return selectedPlatform === "tiktok_shop"
            ? updated
            : current.map((item) => updated.find((entry) => entry.id === item.id) ?? item);
        });
      },
    );
  }

  async function disconnectPlatformConnection(connectionID: string) {
    if (
      !window.confirm(
        `Ngắt tài khoản ${platformLabel(selectedPlatform)} khỏi không gian làm việc này? Bạn sẽ cần cấp quyền lại để sử dụng.`,
      )
    )
      return;
    await runAction(
      `platform-disconnect-${connectionID}`,
      `Ngắt kết nối ${platformLabel(selectedPlatform)}`,
      () =>
        selectedPlatform === "tiktok"
          ? api.revokeTikTokConnection(activeTenantID, connectionID)
          : api.disconnectPlatformConnection(activeTenantID, selectedPlatform, connectionID),
      () => {
        setPlatformConnections((current) => current.filter((item) => item.id !== connectionID));
        reloadCatalog();
      },
    );
  }
  return {
    routePlatformEvent,
    checkPlatformReadiness,
    connectPlatform,
    refreshPlatformConnection,
    disconnectPlatformConnection,
  };
}
