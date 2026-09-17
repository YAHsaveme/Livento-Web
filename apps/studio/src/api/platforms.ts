import { defaultTenantID, platformIntegrations, workspaces } from "../mockData";
import type {
  MediaJobRequest,
  Platform,
  PlatformAuthorizationURL,
  PlatformOAuthConnection,
  PlatformOAuthExchangeResponse,
  PlatformRouteRequest,
  PlatformRouteResponse,
  PlatformIntegrationCatalog,
  PlatformIntegrationStatus,
  TikTokAuthorizationURL,
  TikTokConnection,
  TikTokExchangeCodeResponse,
} from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createPlatformsApi(transport: ApiTransport) {
  const actions = {
    async routePlatformEvent(req: PlatformRouteRequest): Promise<PlatformRouteResponse> {
      return transport.request<PlatformRouteResponse>(
        `/platforms/${req.platform}/livestream/events`,
        {
          method: "POST",
          body: req,
          mock: {
            status: "accepted",
            platform: req.platform,
            count: 1,
            routed: 1,
            duplicates: 0,
            events: [
              {
                tenant_id: req.tenant_id,
                session_id: req.session_id,
                platform: req.platform,
                event_type: req.payload.event_type || "chat_message",
                message: {
                  normalized_text: String(
                    req.payload.comment || req.payload.message || "Xin chào LIVENTO",
                  ),
                },
              },
            ],
          },
        },
      );
    },

    async requestMediaJob(req: MediaJobRequest): Promise<Record<string, unknown>> {
      return transport.request<Record<string, unknown>>("/platforms/scripts/media-jobs", {
        method: "POST",
        body: req,
        mock: {
          status: "accepted",
          request_id: `req-${Date.now()}`,
          topics: ["livestream.script.received", "ai.media.job.requested"],
        },
      });
    },

    async listPlatformIntegrations(
      tenantID = defaultTenantID,
    ): Promise<PlatformIntegrationCatalog> {
      const catalog = await transport.request<PlatformIntegrationCatalog>(
        `/workspaces/${tenantID}/platforms/catalog`,
        {
          mock: {
            tenant_id: tenantID,
            generated_at: new Date().toISOString(),
            items: platformIntegrations,
          },
        },
      );
      return { ...catalog, items: asArray(catalog.items) };
    },

    async getPlatformReadiness(
      tenantID: string,
      platform: string,
    ): Promise<PlatformIntegrationStatus> {
      const fallback =
        platformIntegrations.find((item) => item.platform.id === platform) ||
        platformIntegrations[platformIntegrations.length - 1];
      return transport.request<PlatformIntegrationStatus>(
        `/workspaces/${tenantID}/platforms/${platform}/integration-readiness`,
        {
          mock: fallback,
        },
      );
    },

    async buildPlatformAuthorizationURL(
      tenantID: string,
      platform: Platform,
      redirectURI = `${window.location.origin}/platforms/oauth/callback`,
    ): Promise<PlatformAuthorizationURL> {
      return transport.request<PlatformAuthorizationURL>(
        `/workspaces/${tenantID}/platforms/${platform}/oauth/authorize`,
        {
          method: "POST",
          body: { redirect_uri: redirectURI },
          fallbackOnError: false,
        },
      );
    },

    async exchangePlatformAuthorizationCode(
      tenantID: string,
      platform: Platform,
      code: string,
      state: string,
      redirectURI = `${window.location.origin}/platforms/oauth/callback`,
    ): Promise<PlatformOAuthExchangeResponse> {
      return transport.request<PlatformOAuthExchangeResponse>(
        `/workspaces/${tenantID}/platforms/${platform}/oauth/token`,
        {
          method: "POST",
          body: { code, state, redirect_uri: redirectURI },
          fallbackOnError: false,
        },
      );
    },

    async listPlatformConnections(
      tenantID: string,
      platform: Platform,
    ): Promise<PlatformOAuthConnection[]> {
      const result = await transport.request<{ connections: PlatformOAuthConnection[] }>(
        `/workspaces/${tenantID}/platforms/${platform}/connections`,
        { mock: { connections: [] } },
      );
      return asArray(result.connections);
    },

    async disconnectPlatformConnection(
      tenantID: string,
      platform: Platform,
      connectionID: string,
    ): Promise<void> {
      await transport.request<void>(
        `/workspaces/${tenantID}/platforms/${platform}/connections/${connectionID}`,
        {
          method: "DELETE",
          fallbackOnError: false,
        },
      );
    },

    async refreshPlatformConnection(
      tenantID: string,
      platform: Platform,
      connectionID: string,
    ): Promise<PlatformOAuthConnection> {
      return transport.request<PlatformOAuthConnection>(
        `/workspaces/${tenantID}/platforms/${platform}/connections/${connectionID}/refresh`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },

    async buildTikTokAuthorizationURL(
      tenantID: string,
      redirectURI = `${window.location.origin}/tiktok/oauth/callback`,
      scopes: string[] = ["user.info.basic"],
    ): Promise<TikTokAuthorizationURL> {
      return transport.request<TikTokAuthorizationURL>(
        `/workspaces/${tenantID}/platforms/tiktok/oauth/authorize`,
        {
          method: "POST",
          body: {
            redirect_uri: redirectURI,
            scopes,
          },
          fallbackOnError: false,
        },
      );
    },

    async exchangeTikTokAuthorizationCode(
      tenantID: string,
      code: string,
      state: string,
      redirectURI = `${window.location.origin}/tiktok/oauth/callback`,
    ): Promise<TikTokExchangeCodeResponse> {
      return transport.request<TikTokExchangeCodeResponse>(
        `/workspaces/${tenantID}/platforms/tiktok/oauth/token`,
        {
          method: "POST",
          body: {
            code,
            state,
            redirect_uri: redirectURI,
          },
          fallbackOnError: false,
        },
      );
    },

    async listTikTokConnections(tenantID: string): Promise<TikTokConnection[]> {
      const result = await transport.request<{ connections: TikTokConnection[] }>(
        `/workspaces/${tenantID}/platforms/tiktok/connections`,
        { fallbackOnError: false },
      );
      return asArray(result.connections);
    },

    async revokeTikTokConnection(tenantID: string, connectionID: string): Promise<void> {
      await transport.request<void>(
        `/workspaces/${tenantID}/platforms/tiktok/connections/${connectionID}/revoke`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },
  };
  return actions;
}
