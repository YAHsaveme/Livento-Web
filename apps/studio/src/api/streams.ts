import {
  defaultSessionID,
  defaultTenantID,
  members,
  streamEvents,
  streams,
  workspaces,
} from "../mockData";
import type {
  SessionCommentReadiness,
  StatusEvent,
  StreamCastMember,
  StreamSession,
  StreamReadiness,
  FacebookLiveBinding,
} from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

export function createStreamsApi(transport: ApiTransport) {
  const actions = {
    async getStream(
      tenantID: string,
      sessionID: string,
      signal?: AbortSignal,
    ): Promise<StreamSession> {
      return transport.request(`/workspaces/${tenantID}/streams/${sessionID}/`, {
        signal,
        mock: streams.find((stream) => stream.id === sessionID) || {
          ...streams[0],
          id: sessionID,
          tenant_id: tenantID,
        },
      });
    },

    async getStreamReadiness(tenantID: string, sessionID: string): Promise<StreamReadiness> {
      return transport.request(`/workspaces/${tenantID}/streams/${sessionID}/readiness`, {
        mock: {
          session_id: sessionID,
          status: "preparing",
          preparation_mode: "merchant_preparation_required",
          dependency_ready: false,
          runtime: { status: "starting", merchant_binding_verified: false },
          platform: { platform: "facebook", live_bound: false },
          media_ready: false,
          viewer_ready: false,
          blockers: ["merchant_binding_required", "media_capability_unavailable"],
          evidence_source: "server_verified",
        },
      });
    },

    async createFacebookLiveBinding(
      tenantID: string,
      stream: StreamSession,
    ): Promise<FacebookLiveBinding> {
      return transport.request(
        `/workspaces/${tenantID}/platforms/facebook/sessions/${stream.id}/live/binding`,
        {
          method: "POST",
          body: {
            platform_connection_id: stream.platform_connection_id,
            page_id: stream.platform_account_id,
            title: stream.title,
            description: stream.description || "",
          },
          mock: {
            id: `binding-${stream.id}`,
            tenant_id: tenantID,
            session_id: stream.id,
            platform_connection_id: stream.platform_connection_id || "",
            page_id: stream.platform_account_id,
            external_session_id: "mock-facebook-live",
            state: "bound",
          },
        },
      );
    },

    async getFacebookLiveBinding(
      tenantID: string,
      sessionID: string,
    ): Promise<FacebookLiveBinding> {
      return transport.request(
        `/workspaces/${tenantID}/platforms/facebook/sessions/${sessionID}/live/binding`,
        {
          mock: {
            id: `binding-${sessionID}`,
            tenant_id: tenantID,
            session_id: sessionID,
            platform_connection_id: "",
            page_id: "",
            external_session_id: "",
            state: "creating",
          },
        },
      );
    },
    async listStreams(tenantID = defaultTenantID): Promise<StreamSession[]> {
      // The API orders by planned start and pages by offset (max 200), so read every page or the newest sessions vanish.
      const pageSize = 200;
      const all = new Map<string, StreamSession>();
      for (let page = 0; page < 5; page += 1) {
        const result = await transport.request<StreamSession[] | null>(
          `/workspaces/${tenantID}/streams/?limit=${pageSize}&offset=${page * pageSize}`,
          { mock: streams },
        );
        const items = asArray(result);
        for (const item of items) all.set(item.id, item);
        if (items.length < pageSize) break;
      }
      return [...all.values()];
    },

    async createStream(
      tenantID: string,
      body: Partial<StreamSession>,
      idempotencyKey?: string,
    ): Promise<StreamSession> {
      return transport.request<StreamSession>(`/workspaces/${tenantID}/streams/`, {
        method: "POST",
        body,
        idempotencyKey,
        mock: {
          ...streams[0],
          ...body,
          id: `session-${Date.now()}`,
          tenant_id: tenantID,
          status: "draft",
          scheduled_start_at: body.scheduled_start_at || new Date().toISOString(),
        } as StreamSession,
      });
    },

    async duplicateStream(
      tenantID: string,
      sessionID: string,
      title?: string,
      idempotencyKey?: string,
    ): Promise<StreamSession> {
      const source = streams.find((stream) => stream.id === sessionID) || streams[0];
      return transport.request<StreamSession>(
        `/workspaces/${tenantID}/streams/${sessionID}/duplicate`,
        {
          method: "POST",
          body: title ? { title } : {},
          idempotencyKey,
          mock: {
            ...source,
            id: `session-copy-${Date.now()}`,
            title: title || `Bản sao ${source.title}`,
            status: "draft",
            auto_start: false,
            scheduled_start_at: new Date(Date.now() + 10 * 60_000).toISOString(),
            metadata: {
              ...(source.metadata || {}),
              source_project_id: source.id,
              broadcast_destination_ids: undefined,
              studio_setup_completed: undefined,
            },
          },
        },
      );
    },

    async updateStream(
      tenantID: string,
      sessionID: string,
      body: Partial<
        Pick<
          StreamSession,
          | "title"
          | "description"
          | "platform_account_id"
          | "auto_start"
          | "priority"
          | "scheduled_start_at"
          | "scheduled_end_at"
          | "metadata"
        >
      >,
    ): Promise<StreamSession> {
      const current = streams.find((stream) => stream.id === sessionID) || streams[0];
      return transport.request<StreamSession>(`/workspaces/${tenantID}/streams/${sessionID}/`, {
        method: "PATCH",
        body,
        mock: {
          ...current,
          ...body,
          id: sessionID,
          tenant_id: tenantID,
          metadata: body.metadata || current.metadata,
        },
      });
    },

    async listStreamCast(tenantID: string, sessionID: string): Promise<StreamCastMember[]> {
      const current = streams.find((stream) => stream.id === sessionID) || streams[0];
      const fallback = current.cast || [
        {
          ai_host_id: current.ai_host_id,
          ai_host_config_id: current.ai_host_config_id,
          role: "primary" as const,
          position: 0,
        },
      ];
      const result = await transport.request<{ members: StreamCastMember[] }>(
        `/workspaces/${tenantID}/streams/${sessionID}/cast`,
        { mock: { members: fallback } },
      );
      return asArray(result.members);
    },

    async replaceStreamCast(
      tenantID: string,
      sessionID: string,
      members: StreamCastMember[],
    ): Promise<StreamSession> {
      const current = streams.find((stream) => stream.id === sessionID) || streams[0];
      const primary = members.find((member) => member.role === "primary") || members[0];
      return transport.request<StreamSession>(`/workspaces/${tenantID}/streams/${sessionID}/cast`, {
        method: "PUT",
        body: { members },
        mock: {
          ...current,
          id: sessionID,
          tenant_id: tenantID,
          ai_host_id: primary?.ai_host_id || current.ai_host_id,
          ai_host_config_id: primary?.ai_host_config_id || current.ai_host_config_id,
          cast: members,
          metadata: {
            ...(current.metadata || {}),
            ai_host_ids: members.map((member) => member.ai_host_id),
          },
        },
      });
    },

    async transitionStream(
      tenantID: string,
      sessionID: string,
      action: string,
      reason: string,
    ): Promise<StreamSession> {
      const nextStatus =
        action === "go-live"
          ? "live"
          : action === "ready"
            ? "ready"
            : action === "pause"
              ? "paused"
              : action === "resume"
                ? "live"
                : action === "stop"
                  ? "ending"
                  : action === "complete"
                    ? "ended"
                    : "preparing";
      return transport.request<StreamSession>(
        `/workspaces/${tenantID}/streams/${sessionID}/${action}`,
        {
          method: "POST",
          body: { reason },
          mock: {
            ...streams[0],
            id: sessionID,
            tenant_id: tenantID,
            status: nextStatus as StreamSession["status"],
          },
        },
      );
    },

    async listStreamEvents(
      tenantID = defaultTenantID,
      sessionID = defaultSessionID,
    ): Promise<StatusEvent[]> {
      const result = await transport.request<StatusEvent[] | null>(
        `/workspaces/${tenantID}/streams/${sessionID}/events`,
        {
          mock: streamEvents,
        },
      );
      return asArray(result);
    },

    async getSessionCommentReadiness(
      tenantID: string,
      sessionID: string,
    ): Promise<SessionCommentReadiness> {
      return transport.request<SessionCommentReadiness>(
        `/workspaces/${tenantID}/platforms/sessions/${sessionID}/comment-readiness`,
        {
          mock: {
            tenant_id: tenantID,
            session_id: sessionID,
            platform: "tiktok",
            account_connected: false,
            session_linked: false,
            source_mode: "unavailable",
            state: "unavailable",
            realtime_comments_entitled: true,
            active_companion_count: 0,
            pending_delivery_count: 0,
            updated_at: new Date().toISOString(),
          },
        },
      );
    },
  };
  return actions;
}
