import type { FallbackReasonCode, MerchantScriptPart, ScriptPartSource } from "../../types";
import type { ScriptBlock } from "./scriptParts";

// What the shop owner sees for one part. The server says where the words came from; this only
// decides how to show it, and never guesses "AI wrote it" for an older script that does not say.
export type PartStatus =
  | { kind: "attention"; reason: FallbackReasonCode | null; known: boolean }
  | { kind: "llm" }
  | { kind: "manual"; unsaved: boolean }
  | { kind: "added" }
  | { kind: "unknown" };

const SOURCES: ScriptPartSource[] = ["llm", "fallback", "manual"];
const REASONS: FallbackReasonCode[] = [
  "coverage_missing",
  "facts_mismatch",
  "unfinished_text",
  "wording_unsuitable",
  "provider_unavailable",
  "time_budget_exhausted",
  "unknown",
];

export function partSource(part?: MerchantScriptPart): ScriptPartSource | null {
  return SOURCES.includes(part?.source as ScriptPartSource)
    ? (part!.source as ScriptPartSource)
    : null;
}

// A code this app does not know yet is treated as "unknown", never shown raw.
export function partReason(part?: MerchantScriptPart): FallbackReasonCode {
  return REASONS.includes(part?.fallback_reason_code as FallbackReasonCode)
    ? (part!.fallback_reason_code as FallbackReasonCode)
    : "unknown";
}

// True once the server describes provenance at all (a part with a source, or a count).
export function serverSendsStatus(
  items: Array<{ parts?: MerchantScriptPart[]; needs_attention_count?: number } | undefined | null>,
): boolean {
  return items.some(
    (item) =>
      typeof item?.needs_attention_count === "number" ||
      item?.parts?.some((part) => partSource(part) !== null),
  );
}

export const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim();

// The text decides first: anything the owner changed is theirs, until it matches the original again.
export function partStatus(block: ScriptBlock, server?: MerchantScriptPart): PartStatus {
  if (block.segmentIndex === undefined || !server)
    return { kind: block.recovered ? "unknown" : "added" };
  if (normalizeText(block.text) !== normalizeText(server.display_text))
    return { kind: "manual", unsaved: true };
  const source = partSource(server);
  if (source === "fallback") return { kind: "attention", reason: partReason(server), known: true };
  if (source === "llm") return { kind: "llm" };
  if (source === "manual") return { kind: "manual", unsaved: false };
  // Older server: only the "needs a rewrite" flag is reliable.
  if (server.needs_regeneration) return { kind: "attention", reason: null, known: false };
  return { kind: "unknown" };
}

export const FALLBACK_NOTE = "AI chưa viết được lời thoại phù hợp. Đang giữ thông tin gốc.";
export const LEGACY_ATTENTION_NOTE = "Phần này cần bạn đọc lại.";

// Friendly reasons. Technical codes, guards and budgets are never shown.
export const REASON_TEXT: Record<FallbackReasonCode, string> = {
  coverage_missing: "Chưa giữ đủ thông tin",
  facts_mismatch: "Lời thoại chưa khớp thông tin sản phẩm",
  unfinished_text: "Câu viết chưa hoàn chỉnh",
  wording_unsuitable: "Cách nói chưa phù hợp",
  provider_unavailable: "Chưa kết nối được để viết lại",
  time_budget_exhausted: "Hết thời gian viết phần này",
  unknown: "",
};

export function serverPartFor(
  block: ScriptBlock,
  parts: MerchantScriptPart[] | undefined,
): MerchantScriptPart | undefined {
  return block.segmentIndex === undefined
    ? undefined
    : parts?.find((part) => part.segment_index === block.segmentIndex);
}

export interface AttentionEntry {
  productID: string;
  partIndex: number;
}

export interface AttentionProduct {
  productID: string;
  name: string;
  blocks: ScriptBlock[];
  serverParts?: MerchantScriptPart[];
  serverCount?: number;
}

// Parts that need a look, counted from what is on screen now (current version plus local edits).
export function attentionEntries(products: AttentionProduct[]): AttentionEntry[] {
  return products.flatMap((product) =>
    product.blocks.flatMap((block, partIndex) =>
      partStatus(block, serverPartFor(block, product.serverParts)).kind === "attention"
        ? [{ productID: product.productID, partIndex }]
        : [],
    ),
  );
}

export interface AttentionSummary {
  count: number;
  text: string;
  links: Array<{ productID: string; partIndex: number; label: string }>;
}

// "2 phần cần xem" with one jump link per part. With several products the link names the product.
export function attentionSummary(products: AttentionProduct[]): AttentionSummary | null {
  const entries = attentionEntries(products);
  const shown = new Set(entries.map((entry) => entry.productID));
  // A server count for a product that sent no part details still counts, but has nothing to jump to.
  const countOnly = products.reduce(
    (total, product) =>
      total +
      (!shown.has(product.productID) && !product.blocks.length ? (product.serverCount ?? 0) : 0),
    0,
  );
  const count = entries.length + countOnly;
  if (!count) return null;
  const several = products.length > 1;
  const nameOf = (id: string) => products.find((p) => p.productID === id)?.name || "Sản phẩm";
  return {
    count,
    text: `${count} phần cần xem`,
    links: entries.map((entry) => ({
      ...entry,
      label: several
        ? `${nameOf(entry.productID)} · phần ${entry.partIndex + 1}`
        : `Phần ${entry.partIndex + 1}`,
    })),
  };
}

// What the person sees above a card: its number plus the position hint.
export function partHeading(number: number, label: string, single: boolean): string {
  return single || label.startsWith("Phần ") ? label : `Phần ${number} · ${label}`;
}

// Did a rewrite really replace the part? An HTTP 200 or a new version is not enough: when the server
// reports sources, the part must now be AI-written; an older server only has the rewrite flag.
export function rewriteSucceeded(
  before: MerchantScriptPart | undefined,
  after: MerchantScriptPart | undefined,
): boolean {
  if (!after || !after.display_text.trim()) return false;
  if (partSource(after) !== null || partSource(before) !== null)
    return partSource(after) === "llm" && !after.needs_regeneration;
  return !after.needs_regeneration;
}

export interface StructuredPart {
  part_id?: string;
  segment_id?: string;
  display_text: string;
}

// Parts in display order. Only parts the server wrote carry ids; the client never states a source.
export function structuredParts(
  blocks: ScriptBlock[],
  serverParts: MerchantScriptPart[] | undefined,
): StructuredPart[] {
  return blocks
    .filter((block) => block.text.trim())
    .map((block) => {
      const server = serverPartFor(block, serverParts);
      return {
        ...(server?.part_id ? { part_id: server.part_id } : {}),
        ...(server?.segment_id ? { segment_id: server.segment_id } : {}),
        display_text: block.text.trim(),
      };
    });
}
