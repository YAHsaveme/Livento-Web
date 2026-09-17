import type { ApiTransport } from "./transport";
import type {
  TikTokCreatorInfo,
  TikTokVideoPage,
  TikTokPublicationPage,
  TikTokPostStatus,
  TikTokProfile,
  TikTokReadiness,
  TikTokVideoPost,
} from "../features/tiktok/types";

export function createTikTokContentApi(transport: ApiTransport) {
  const base = (tenantID: string) => `/workspaces/${encodeURIComponent(tenantID)}/platforms/tiktok`;
  const account = (tenantID: string, connectionID: string) =>
    `${base(tenantID)}/connections/${encodeURIComponent(connectionID)}`;
  return {
    listTikTokVideos(tenantID: string, connectionID: string, cursor?: string) {
      const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
      return transport.request<TikTokVideoPage>(
        `${account(tenantID, connectionID)}/videos${query}`,
        { fallbackOnError: false },
      );
    },
    queryTikTokVideos(tenantID: string, connectionID: string, videoIDs: string[]) {
      return transport.request<TikTokVideoPage>(`${account(tenantID, connectionID)}/videos/query`, {
        method: "POST",
        body: { video_ids: videoIDs },
        fallbackOnError: false,
      });
    },
    getTikTokPublications(tenantID: string, connectionID: string, cursor?: string) {
      const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
      return transport.request<TikTokPublicationPage>(
        `${account(tenantID, connectionID)}/posts${query}`,
        { fallbackOnError: false },
      );
    },
    getTikTokReadiness(tenantID: string, connectionID?: string) {
      const query = connectionID ? `?${new URLSearchParams({ connection_id: connectionID })}` : "";
      return transport.request<TikTokReadiness>(`${base(tenantID)}/readiness${query}`, {
        fallbackOnError: false,
      });
    },
    getTikTokProfile(tenantID: string, connectionID: string) {
      return transport.request<TikTokProfile>(`${account(tenantID, connectionID)}/profile`, {
        fallbackOnError: false,
      });
    },
    getTikTokCreatorInfo(tenantID: string, connectionID: string) {
      return transport.request<TikTokCreatorInfo>(
        `${account(tenantID, connectionID)}/creator-info`,
        { fallbackOnError: false },
      );
    },
    createTikTokVideoPost(tenantID: string, connectionID: string, body: TikTokVideoPost) {
      return transport.request<{ request_id?: string; publish_id: string; upload_url?: string }>(
        `${account(tenantID, connectionID)}/posts/video/direct`,
        {
          method: "POST",
          body,
          fallbackOnError: false,
        },
      );
    },
    getTikTokPostStatus(tenantID: string, connectionID: string, publishID: string) {
      return transport.request<TikTokPostStatus>(
        `${account(tenantID, connectionID)}/posts/status`,
        {
          method: "POST",
          body: { publish_id: publishID },
          fallbackOnError: false,
        },
      );
    },
  };
}
