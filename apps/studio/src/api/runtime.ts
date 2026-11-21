import { workspaces } from "../mockData";
import type {
  AIRuntimeCatalogPreparation,
  AIRuntimeRuntimeConfig,
  AIRuntimeHealth,
  AIRuntimeMediaToken,
  AIRuntimeMediaSourcesResponse,
  MerchantPreparation,
  PrepareCheckReport,
  ScriptGeneration,
  AIRuntimeSession,
  AIRuntimeSessionStart,
  ExecutionCapabilities,
  ExecutionCommand,
  ExecutionIdentity,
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

    // Live-follow recovery snapshot. `enabled:false` (or any error) means: show nothing.
    async getLiveFollowSnapshot(
      tenantID: string,
      streamSessionID: string,
      signal?: AbortSignal,
    ): Promise<unknown> {
      return transport.request<unknown>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/live-follow`,
        { fallbackOnError: false, optional: true, signal },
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

    // The owner's "start speaking" for a P0 session: the server derives the command id and only
    // accepts it against the exact execution identity the owner is looking at.
    async startAIRuntimeOpening(
      tenantID: string,
      streamSessionID: string,
      identity: ExecutionIdentity,
    ): Promise<ExecutionCommandResponse> {
      return transport.request<ExecutionCommandResponse>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/execution/commands`,
        {
          method: "POST",
          body: {
            command: "start",
            command_id: "start",
            requested_at: new Date().toISOString(),
            tenant_id: identity.tenant_id,
            business_session_id: identity.business_session_id,
            runtime_session_id: identity.runtime_session_id,
            generation: identity.generation,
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

    // Reads only: starts no avatar, writes nothing, spends no credit. A failing check is a normal 200.
    async getAIRuntimePrepareCheck(
      tenantID: string,
      streamSessionID: string,
    ): Promise<PrepareCheckReport> {
      return transport.request<PrepareCheckReport>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/prepare-check`,
        { fallbackOnError: false },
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

    // Whole-text save (the only one older servers know). Structured fields are never sent here.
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
      const body = drafts.map(({ product_id, display_text, spoken_text, revision }) => ({
        product_id,
        display_text,
        ...(spoken_text !== undefined ? { spoken_text } : {}),
        ...(revision !== undefined ? { revision } : {}),
      }));
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/drafts`,
        { method: "PUT", body: { drafts: body }, fallbackOnError: false },
      );
    },

    // Structured save uses the same drafts route with exactly ONE draft that has parts. That draft is
    // only the product, the version it edits, the parts and a retry key: never whole text, spoken text
    // or a revision (the API answers 400 to a mix, or to more than one draft). Parts the owner added
    // carry no ids; the server issues them.
    async saveMerchantPreparationParts(
      tenantID: string,
      streamSessionID: string,
      productID: string,
      save: {
        expected_version_id: string;
        parts: Array<{ part_id?: string; segment_id?: string; display_text: string }>;
        idempotency_key: string;
      },
    ): Promise<MerchantPreparation> {
      const draft = {
        product_id: productID,
        expected_version_id: save.expected_version_id,
        parts: save.parts.map(({ part_id, segment_id, display_text }) => ({
          ...(part_id ? { part_id } : {}),
          ...(segment_id ? { segment_id } : {}),
          display_text,
        })),
        idempotency_key: save.idempotency_key,
      };
      return transport.request<MerchantPreparation>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/drafts`,
        { method: "PUT", body: { drafts: [draft] }, fallbackOnError: false },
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

    async startMerchantScriptGeneration(
      tenantID: string,
      streamSessionID: string,
    ): Promise<ScriptGeneration> {
      return transport.request<ScriptGeneration>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/generate`,
        { method: "POST", fallbackOnError: false },
      );
    },

    async getMerchantScriptGeneration(
      tenantID: string,
      streamSessionID: string,
    ): Promise<ScriptGeneration> {
      return transport.request<ScriptGeneration>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/generation`,
        { fallbackOnError: false },
      );
    },
    async getMerchantAuthoringPolicy(
      tenantID: string,
      sessionID: string,
    ): Promise<ScriptGeneration> {
      return transport.request(
        `/workspaces/${tenantID}/ai-runtime/sessions/${sessionID}/merchant-preparation/policy`,
        { fallbackOnError: false },
      );
    },

    async regenerateMerchantPart(
      tenantID: string,
      sessionID: string,
      productID: string,
      segmentIndex: number,
      versionID: string,
      key: string,
      intent?: "recap" | "intro",
      partID?: string,
    ): Promise<{ workflow_id: string }> {
      return transport.request(
        `/workspaces/${tenantID}/ai-runtime/sessions/${sessionID}/merchant-preparation/regenerate-part`,
        {
          method: "POST",
          fallbackOnError: false,
          body: {
            product_id: productID,
            segment_index: segmentIndex,
            version_id: versionID,
            idempotency_key: key,
            // The stable id is preferred over the index; intent only when the owner chose one.
            ...(partID ? { part_id: partID } : {}),
            ...(intent ? { intent } : {}),
          },
        },
      );
    },
    async getMerchantPartWorkflow(
      tenantID: string,
      sessionID: string,
      productID: string,
      workflowID: string,
    ): Promise<{
      status: string;
      error_code?: string;
      error_message?: string;
      message?: string;
      quota_refunded?: boolean;
    }> {
      return transport.request(
        `/workspaces/${tenantID}/ai-runtime/sessions/${sessionID}/merchant-preparation/parts/${encodeURIComponent(productID)}/workflows/${encodeURIComponent(workflowID)}`,
        { fallbackOnError: false },
      );
    },

    async cancelMerchantScriptGeneration(
      tenantID: string,
      streamSessionID: string,
    ): Promise<ScriptGeneration> {
      return transport.request<ScriptGeneration>(
        `/workspaces/${tenantID}/ai-runtime/sessions/${streamSessionID}/merchant-preparation/generation/cancel`,
        { method: "POST", fallbackOnError: false },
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
