import { streams, workspaces } from "../mockData";
import type {
  BroadcastDestination,
  CommentRelayGrant,
  CreateBroadcastDestinationInput,
  CreatedCommentRelayGrant,
  LiveKitEgress,
  OBSBrowserSource,
} from "../types";
import type { ApiTransport } from "./transport";
import { asArray, createMockCommentRelayToken } from "./helpers";

export function createBroadcastApi(transport: ApiTransport) {
  const actions = {
    async ensureLiveKitRoom(tenantID: string, sessionID: string): Promise<Record<string, unknown>> {
      return transport.request<Record<string, unknown>>(
        `/workspaces/${tenantID}/streams/${sessionID}/livekit/room`,
        {
          method: "POST",
          body: { replay_enabled: true, max_participants: 5000 },
          mock: {
            host: "ws://localhost:7880",
            room_name: `livento-${sessionID}`,
            active_recording: false,
          },
        },
      );
    },

    async listLiveKitEgress(
      tenantID: string,
      sessionID: string,
      activeOnly = true,
    ): Promise<LiveKitEgress[]> {
      const result = await transport.request<{ egress: LiveKitEgress[] }>(
        `/workspaces/${tenantID}/streams/${sessionID}/livekit/egress?active=${activeOnly}`,
        { mock: { egress: [] } },
      );
      return asArray(result.egress);
    },

    async startLiveKitEgress(
      tenantID: string,
      sessionID: string,
      destinationIDs: string[],
    ): Promise<LiveKitEgress> {
      return transport.request<LiveKitEgress>(
        `/workspaces/${tenantID}/streams/${sessionID}/livekit/egress`,
        {
          method: "POST",
          body: { destination_ids: destinationIDs, layout: "speaker" },
          mock: {
            egress_id: `egress-${Date.now()}`,
            room_name: `livento-${sessionID}`,
            status: "EGRESS_ACTIVE",
            stream_results: destinationIDs.map(() => ({
              url: "rtmps://provider.example/…",
              status: "ACTIVE",
            })),
          },
        },
      );
    },

    async startLiveKitRecording(tenantID: string, sessionID: string): Promise<LiveKitEgress> {
      return transport.request<LiveKitEgress>(
        `/workspaces/${tenantID}/streams/${sessionID}/livekit/egress`,
        {
          method: "POST",
          body: { layout: "speaker", file_output: { file_type: "MP4" } },
          mock: {
            egress_id: `recording-${Date.now()}`,
            room_name: `livento-${sessionID}`,
            status: "EGRESS_ACTIVE",
            recording_artifact_id: `recording-artifact-${Date.now()}`,
            file_results: [],
          },
        },
      );
    },

    async createOBSBrowserSource(tenantID: string, sessionID: string): Promise<OBSBrowserSource> {
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      return transport.request<OBSBrowserSource>(
        `/workspaces/${tenantID}/streams/${sessionID}/livekit/browser-source`,
        {
          method: "POST",
          mock: {
            url: `${window.location.origin}/studio-layout.html#url=${encodeURIComponent("ws://localhost:7880")}&token=mock-livekit-token&manifest=${encodeURIComponent(`/api/v1/studio-layout/mock-${sessionID}`)}`,
            expires_at: expiresAt,
            width: 1080,
            height: 1920,
            fps: 30,
            refresh_after_seconds: 3000,
          },
        },
      );
    },

    async listCommentRelayGrants(
      tenantID: string,
      sessionID: string,
    ): Promise<CommentRelayGrant[]> {
      const result = await transport.request<{ grants: CommentRelayGrant[] }>(
        `/workspaces/${tenantID}/streams/${sessionID}/comment-relay/grants`,
        { mock: { grants: [] } },
      );
      return asArray(result.grants);
    },

    async createCommentRelayGrant(
      tenantID: string,
      sessionID: string,
      label: string,
      expiresInMinutes = 240,
    ): Promise<CreatedCommentRelayGrant> {
      const now = new Date();
      const grant: CommentRelayGrant = {
        id: crypto.randomUUID(),
        tenant_id: tenantID,
        session_id: sessionID,
        label,
        created_by: transport.userID || "demo-owner",
        expires_at: new Date(now.getTime() + expiresInMinutes * 60_000).toISOString(),
        message_count: 0,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      };
      return transport.request<CreatedCommentRelayGrant>(
        `/workspaces/${tenantID}/streams/${sessionID}/comment-relay/grants`,
        {
          method: "POST",
          body: { label, expires_in_minutes: expiresInMinutes },
          mock: {
            grant,
            token: createMockCommentRelayToken(),
            ingest_path: "/api/v1/comment-relay/messages",
          },
        },
      );
    },

    async revokeCommentRelayGrant(
      tenantID: string,
      sessionID: string,
      grantID: string,
    ): Promise<void> {
      await transport.request<Record<string, never>>(
        `/workspaces/${tenantID}/streams/${sessionID}/comment-relay/grants/${grantID}`,
        { method: "DELETE", mock: {} },
      );
    },

    async stopLiveKitEgress(
      tenantID: string,
      sessionID: string,
      egressID: string,
    ): Promise<LiveKitEgress> {
      return transport.request<LiveKitEgress>(
        `/workspaces/${tenantID}/streams/${sessionID}/livekit/egress/${egressID}/stop`,
        {
          method: "POST",
          mock: { egress_id: egressID, status: "EGRESS_COMPLETE" },
        },
      );
    },

    async listBroadcastDestinations(tenantID: string): Promise<BroadcastDestination[]> {
      const result = await transport.request<{ destinations: BroadcastDestination[] }>(
        `/workspaces/${tenantID}/platforms/broadcast-destinations`,
        { mock: { destinations: [] } },
      );
      return asArray(result.destinations);
    },

    async createBroadcastDestination(
      tenantID: string,
      input: CreateBroadcastDestinationInput,
    ): Promise<BroadcastDestination> {
      return transport.request<BroadcastDestination>(
        `/workspaces/${tenantID}/platforms/broadcast-destinations`,
        {
          method: "POST",
          body: input,
          mock: {
            id: `destination-${Date.now()}`,
            tenant_id: tenantID,
            platform: input.platform,
            name: input.name,
            status: "active",
            redacted_url: `${input.stream_url || input.rtmp_url || "rtmps://provider.example"}/…`,
            created_by: transport.userID,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        },
      );
    },

    async deleteBroadcastDestination(tenantID: string, destinationID: string): Promise<void> {
      await transport.request<Record<string, never>>(
        `/workspaces/${tenantID}/platforms/broadcast-destinations/${destinationID}`,
        {
          method: "DELETE",
          mock: {},
        },
      );
    },
  };
  return actions;
}
