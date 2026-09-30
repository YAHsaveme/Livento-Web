import { workspaces } from "../mockData";
import type {
  AIRuntimeCatalogPreparation,
  AIRuntimeChatResult,
  AIRuntimeIngestInput,
  AIRuntimePlatformEvent,
  AIRuntimeEventsResponse,
  AIRuntimeRuntimeConfig,
  AIRuntimeHealth,
  AIRuntimeMediaToken,
  AIRuntimeMediaSourcesResponse,
  MerchantPreparation,
  AIRuntimeSession,
  AIRuntimeSessionStart,
  ExecutionCapabilities,
  ExecutionCommand,
  ExecutionCommandResponse,
  ExecutionState,
} from "../types";
import type { ApiTransport } from "./transport";
import type { AIRuntimeScriptSetBindingResponse } from "./transport";

export function createRuntimeApi(transport: ApiTransport) {
  const actions = {
    async getAIRuntimeHealth(tenantID: string): Promise<AIRuntimeHealth> {
      return transport.request<AIRuntimeHealth>(`/workspaces/${tenantID}/ai-runtime/health`, {
        mock: {
          ok: false,
          status: "demo_backend_unavailable",
          render_backend: "not_connected",
          store_backend: "not_connected",
          director_enabled: false,
        },
      });
    },

    async getAIRuntimeReadiness(tenantID: string): Promise<AIRuntimeHealth> {
      return transport.request<AIRuntimeHealth>(`/workspaces/${tenantID}/ai-runtime/ready`, {
        fallbackOnError: false,
      });
    },

    async startAIRuntimeSession(
      tenantID: string,
      streamSessionID: string,
      input: {
        avatar_id?: string;
        is_sandbox?: boolean;
        execution_contract?: "p0.execution.v1";
      } = {},
    ): Promise<AIRuntimeSessionStart> {
      return transport.request<AIRuntimeSessionStart>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/start`,
        {
          method: "POST",
          body: input,
          fallbackOnError: false,
        },
      );
    },

    async getAIRuntimeSession(
      tenantID: string,
      streamSessionID: string,
    ): Promise<AIRuntimeSession> {
      return transport.request<AIRuntimeSession>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/`,
        {
          fallbackOnError: false,
          mock: {
            id: `runtime-${streamSessionID}`,
            tenant_id: tenantID,
            stream_session_id: streamSessionID,
            ai_host_id: "",
            ai_host_config_id: "",
            status: "stopped",
            mode: "demo",
            metadata: { backend_connected: false },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        },
      );
    },

    async getAIRuntimeExecution(
      tenantID: string,
      streamSessionID: string,
    ): Promise<{ state: ExecutionState; capabilities: ExecutionCapabilities }> {
      return transport.request<{ state: ExecutionState; capabilities: ExecutionCapabilities }>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/execution`,
        { fallbackOnError: false },
      );
    },

    async requestAIRuntimeCommand(
      tenantID: string,
      streamSessionID: string,
      command: ExecutionCommand,
      commandID: string,
      requestedAt: string,
      expectedGeneration: string,
    ): Promise<ExecutionCommandResponse> {
      return transport.request<ExecutionCommandResponse>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/execution/commands`,
        {
          method: "POST",
          body: {
            command_id: commandID,
            command,
            requested_at: requestedAt,
            expected_generation: expectedGeneration,
          },
          fallbackOnError: false,
        },
      );
    },

    async sayWithAIRuntime(
      tenantID: string,
      streamSessionID: string,
      text: string,
      generate = false,
    ): Promise<{ ok: boolean; reply?: string }> {
      return transport.request<{ ok: boolean; reply?: string }>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/say`,
        {
          method: "POST",
          body: { text, generate },
          fallbackOnError: false,
        },
      );
    },

    async interruptAIRuntime(tenantID: string, streamSessionID: string): Promise<{ ok: boolean }> {
      return transport.request<{ ok: boolean }>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/interrupt`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },

    async stopAIRuntime(tenantID: string, streamSessionID: string): Promise<AIRuntimeSession> {
      return transport.request<AIRuntimeSession>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/stop`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },

    async sendAIRuntimeEvents(
      tenantID: string,
      streamSessionID: string,
      events: AIRuntimePlatformEvent[],
    ): Promise<AIRuntimeEventsResponse> {
      return transport.request<AIRuntimeEventsResponse>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/events`,
        {
          method: "POST",
          body: { events },
          fallbackOnError: false,
        },
      );
    },

    async applyAIRuntimeConfig(
      tenantID: string,
      streamSessionID: string,
      config: AIRuntimeRuntimeConfig,
    ): Promise<{ ok: boolean; config_revision?: number }> {
      return transport.request<{ ok: boolean; config_revision?: number }>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/config`,
        {
          method: "PATCH",
          body: config,
          fallbackOnError: false,
        },
      );
    },

    async bindAIRuntimeScriptSet(
      tenantID: string,
      streamSessionID: string,
      scriptSetID: string,
    ): Promise<AIRuntimeScriptSetBindingResponse> {
      return transport.request<AIRuntimeScriptSetBindingResponse>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/script-set`,
        {
          method: "PUT",
          body: { script_set_id: scriptSetID },
          fallbackOnError: false,
        },
      );
    },

    async sendAIRuntimeChat(
      tenantID: string,
      streamSessionID: string,
      text: string,
      author = "viewer",
    ): Promise<AIRuntimeChatResult> {
      return transport.request<AIRuntimeChatResult>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/chat`,
        {
          method: "POST",
          body: { text, author },
          fallbackOnError: false,
        },
      );
    },

    async ingestAIRuntimeComments(
      tenantID: string,
      streamSessionID: string,
      input: AIRuntimeIngestInput,
    ): Promise<Record<string, unknown>> {
      return transport.request<Record<string, unknown>>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/ingest`,
        {
          method: "POST",
          body: input,
          fallbackOnError: false,
        },
      );
    },

    async prepareAIRuntimeCatalog(
      tenantID: string,
      streamSessionID: string,
    ): Promise<AIRuntimeCatalogPreparation> {
      return transport.request<AIRuntimeCatalogPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/catalog/prepare`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },

    async createMerchantPreparation(
      tenantID: string,
      streamSessionID: string,
    ): Promise<MerchantPreparation> {
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation`,
        { method: "POST", fallbackOnError: false },
      );
    },

    async getMerchantPreparation(
      tenantID: string,
      streamSessionID: string,
    ): Promise<MerchantPreparation> {
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation`,
        { fallbackOnError: false },
      );
    },

    async saveMerchantPreparationDrafts(
      tenantID: string,
      streamSessionID: string,
      drafts: Array<{
        product_id: string;
        display_text: string;
        spoken_text?: string;
        revision?: number;
      }>,
    ): Promise<MerchantPreparation> {
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/drafts`,
        { method: "PUT", body: { drafts }, fallbackOnError: false },
      );
    },

    async submitMerchantPreparation(
      tenantID: string,
      streamSessionID: string,
      productIDs: string[],
    ): Promise<MerchantPreparation> {
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/submit`,
        { method: "POST", body: { product_ids: productIDs }, fallbackOnError: false },
      );
    },

    async approveMerchantPreparation(
      tenantID: string,
      streamSessionID: string,
      productIDs: string[],
      versionIDs: Record<string, string>,
    ): Promise<MerchantPreparation> {
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/approve`,
        {
          method: "POST",
          body: { product_ids: productIDs, version_ids: versionIDs },
          fallbackOnError: false,
        },
      );
    },

    async bindMerchantPreparation(
      tenantID: string,
      streamSessionID: string,
    ): Promise<AIRuntimeScriptSetBindingResponse> {
      return transport.request<AIRuntimeScriptSetBindingResponse>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/bind`,
        { method: "POST", fallbackOnError: false },
      );
    },

    async mintAIRuntimeMediaToken(
      tenantID: string,
      streamSessionID: string,
    ): Promise<AIRuntimeMediaToken> {
      return transport.request<AIRuntimeMediaToken>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/media/token`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },

    async mintAIRuntimeMediaSources(
      tenantID: string,
      streamSessionID: string,
    ): Promise<AIRuntimeMediaSourcesResponse> {
      return transport.request<AIRuntimeMediaSourcesResponse>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/media/sources`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },
  };
  return actions;
}
