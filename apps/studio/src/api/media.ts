import { artifacts, defaultTenantID, streams, workspaces } from "../mockData";
import type {
  Artifact,
  SessionAssetAttachment,
  SessionAssetRole,
  PlaybackConfig,
  StudioMediaUploadTicket,
} from "../types";
import type { ApiTransport } from "./transport";
import { ApiError } from "./errors";
import { asArray, delay } from "./helpers";

export function createMediaApi(transport: ApiTransport) {
  const actions = {
    async listStudioMedia(tenantID: string): Promise<Artifact[]> {
      const result = await transport.request<{ items: Artifact[] }>(
        `/workspaces/${tenantID}/studio-media/library?limit=100`,
        {
          mock: {
            items: artifacts.filter(
              (item) => item.type === "image" || item.type === "video" || item.type === "audio",
            ),
          },
        },
      );
      return asArray(result.items);
    },

    async uploadStudioMedia(tenantID: string, file: File): Promise<Artifact> {
      const type = file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("video/")
          ? "video"
          : file.type.startsWith("audio/")
            ? "audio"
            : null;
      if (!type)
        throw new ApiError("Chỉ hỗ trợ ảnh, video hoặc âm thanh.", "UNSUPPORTED_MEDIA", 400);
      if (transport.mode === "mock") {
        return delay({
          id: `artifact-upload-${Date.now()}`,
          tenant_id: tenantID,
          type,
          url: URL.createObjectURL(file),
          status: "ready",
          format: file.type.split("/")[1],
          metadata: { file_name: file.name, size_bytes: file.size, source: "studio_upload" },
          created_at: new Date().toISOString(),
        } as Artifact);
      }
      const ticket = await transport.request<StudioMediaUploadTicket>(
        `/workspaces/${tenantID}/studio-media/uploads`,
        {
          method: "POST",
          body: { file_name: file.name, content_type: file.type, size_bytes: file.size, type },
        },
      );
      const uploaded = await fetch(ticket.upload_url, {
        method: "PUT",
        headers: ticket.headers,
        body: file,
      });
      if (!uploaded.ok)
        throw new ApiError(
          "Không thể tải media lên bộ lưu trữ.",
          "MEDIA_UPLOAD_FAILED",
          uploaded.status,
        );
      const completed = await transport.request<Artifact>(
        `/workspaces/${tenantID}/studio-media/uploads/${ticket.artifact_id}/complete`,
        {
          method: "POST",
          body: {},
        },
      );
      const signedLibrary = await actions.listStudioMedia(tenantID);
      return signedLibrary.find((item) => item.id === completed.id) || completed;
    },

    async listSessionAssets(
      tenantID: string,
      sessionID: string,
    ): Promise<SessionAssetAttachment[]> {
      const result = await transport.request<{ assets: SessionAssetAttachment[] }>(
        `/workspaces/${tenantID}/streams/${sessionID}/assets/`,
        {
          mock: { assets: [] },
        },
      );
      return asArray(result.assets);
    },

    async attachSessionAsset(
      tenantID: string,
      sessionID: string,
      artifact: Artifact,
      role: SessionAssetRole,
      playbackConfig: PlaybackConfig = {},
    ): Promise<SessionAssetAttachment> {
      return transport.request<SessionAssetAttachment>(
        `/workspaces/${tenantID}/streams/${sessionID}/assets/`,
        {
          method: "POST",
          body: { artifact_id: artifact.id, role, playback_config: playbackConfig },
          mock: {
            id: `attachment-${Date.now()}`,
            tenant_id: tenantID,
            session_id: sessionID,
            artifact_id: artifact.id,
            role,
            sort_order: 0,
            playback_config: playbackConfig,
            attached_at: new Date().toISOString(),
            artifact,
          },
        },
      );
    },

    async updateSessionAsset(
      tenantID: string,
      sessionID: string,
      attachment: SessionAssetAttachment,
      playbackConfig: PlaybackConfig,
    ): Promise<SessionAssetAttachment> {
      return transport.request<SessionAssetAttachment>(
        `/workspaces/${tenantID}/streams/${sessionID}/assets/${attachment.id}`,
        {
          method: "PATCH",
          body: { playback_config: playbackConfig },
          mock: { ...attachment, playback_config: playbackConfig },
        },
      );
    },

    async detachSessionAsset(
      tenantID: string,
      sessionID: string,
      attachmentID: string,
    ): Promise<boolean> {
      if (transport.mode === "mock") return delay(true);
      await transport.request<void>(
        `/workspaces/${tenantID}/streams/${sessionID}/assets/${attachmentID}`,
        { method: "DELETE" },
      );
      return true;
    },

    async listArtifactsByJob(tenantID: string, jobID: string): Promise<Artifact[]> {
      if (!jobID.trim() || (jobID === "job-media-001" && transport.mode !== "mock"))
        throw new Error("Chọn tác vụ tạo nội dung trước khi tải.");
      const result = await transport.request<Artifact[] | null>(
        `/workspaces/${tenantID}/generation-jobs/${jobID}/artifacts`,
        {
          mock: artifacts,
        },
      );
      return asArray(result);
    },
  };
  return actions;
}
