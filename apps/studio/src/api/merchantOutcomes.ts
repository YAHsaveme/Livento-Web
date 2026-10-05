import { parseCommandOutcome, parseOutcomes } from "../features/merchant-outcomes/adapter";
import type { CommandRecord, MerchantOutcomes } from "../features/merchant-outcomes/types";
import type { ApiTransport } from "./transport";

// P0-FB-021 read-only facade GETs. Never a demo fallback (no mock), never a write.
export function createMerchantOutcomesApi(transport: ApiTransport) {
  const base = (tenantID: string, streamSessionID: string) =>
    `/workspaces/${encodeURIComponent(tenantID)}/ai-runtime/sessions/${encodeURIComponent(streamSessionID)}`;
  return {
    async getMerchantOutcomes(
      tenantID: string,
      streamSessionID: string,
      expectedGeneration: string,
      signal?: AbortSignal,
    ): Promise<MerchantOutcomes> {
      const raw = await transport.request<unknown>(
        `${base(tenantID, streamSessionID)}/outcomes?expected_generation=${encodeURIComponent(expectedGeneration)}`,
        { fallbackOnError: false, optional: true, signal },
      );
      return parseOutcomes(raw);
    },

    async getMerchantCommandOutcome(
      tenantID: string,
      streamSessionID: string,
      commandID: string,
      expectedGeneration: string,
      signal?: AbortSignal,
    ): Promise<CommandRecord> {
      const raw = await transport.request<unknown>(
        `${base(tenantID, streamSessionID)}/execution/commands/${encodeURIComponent(commandID)}?expected_generation=${encodeURIComponent(expectedGeneration)}`,
        { fallbackOnError: false, optional: true, signal },
      );
      return parseCommandOutcome(raw);
    },
  };
}
