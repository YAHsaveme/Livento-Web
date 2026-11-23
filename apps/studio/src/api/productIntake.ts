import {
  parseExtract,
  type CommitFact,
  type CommitResult,
  type ExtractResult,
} from "../features/product-intake/adapter.ts";
import type { ApiTransport } from "./transport";

// "Dán mô tả để tự tách thông tin". Never a demo fallback: a failure is an error, never made-up facts.
export function createProductIntakeApi(transport: ApiTransport) {
  const base = (tenantID: string, productID: string) =>
    `/workspaces/${encodeURIComponent(tenantID)}/ai-runtime/products/${encodeURIComponent(productID)}/intake`;
  return {
    async extractProductIntake(
      tenantID: string,
      productID: string,
      text: string,
      signal?: AbortSignal,
    ): Promise<ExtractResult> {
      const raw = await transport.request<unknown>(`${base(tenantID, productID)}/extract`, {
        method: "POST",
        body: { text },
        fallbackOnError: false,
        optional: true,
        signal,
      });
      return parseExtract(raw);
    },

    async commitProductIntake(
      tenantID: string,
      productID: string,
      facts: CommitFact[],
    ): Promise<CommitResult> {
      const raw = await transport.request<CommitResult>(`${base(tenantID, productID)}/commit`, {
        method: "POST",
        body: { facts },
        fallbackOnError: false,
        optional: true,
      });
      return {
        created: Array.isArray(raw?.created) ? raw.created : [],
        skipped_duplicates:
          typeof raw?.skipped_duplicates === "number" ? raw.skipped_duplicates : 0,
        warnings: Array.isArray(raw?.warnings)
          ? raw.warnings.filter((w): w is string => typeof w === "string" && w.trim() !== "")
          : [],
      };
    },
  };
}
