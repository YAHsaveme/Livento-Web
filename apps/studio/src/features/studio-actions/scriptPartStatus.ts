import type { FallbackReasonCode, MerchantScriptPart, ScriptPartSource } from "../../types";
import type { ScriptBlock } from "./scriptParts";

// What the shop owner sees for one part. The server says where the words came from; this only
// decides how to show it, and never guesses "AI wrote it" for an older script that does not say.
export type PartStatus =
  | { kind: "attention"; reason: FallbackReasonCode | null; known: boolean }
  | { kind: "llm" }
  | { kind: "manual"; unsaved: boolean }
  | { kind: "added" }
  // Approved: the owner has decided, but where the words came from is still told.
  | { kind: "original" }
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

export const FALLBACK_NOTE =
  "AI chưa viết được lời thoại phù hợp. Phần này lấy nguyên từ thông tin sản phẩm.";
export const LEGACY_ATTENTION_NOTE = "Phần này cần bạn đọc lại.";

// Friendly reasons. Technical codes, guards and budgets are never shown.
export const REASON_TEXT: Record<FallbackReasonCode, string> = {
  coverage_missing: "Chưa giữ đủ thông tin",
  facts_mismatch: "Lời thoại chưa khớp thông tin sản phẩm",
  unfinished_text: "Câu viết chưa hoàn chỉnh",
  // The server also files "too long for one part" under this code, so it names both.
  wording_unsuitable: "Cách nói hoặc độ dài chưa phù hợp",
  provider_unavailable: "Chưa kết nối được để viết lại",
  time_budget_exhausted: "Hết thời gian viết phần này",
  unknown: "",
};

// Identity first: an id survives the server renumbering or reordering parts. The index is only a
// fallback for blocks that never had an id (older servers).
export function serverPartFor(
  block: ScriptBlock,
  parts: MerchantScriptPart[] | undefined,
): MerchantScriptPart | undefined {
  if (block.partId) return parts?.find((part) => part.part_id === block.partId);
  return block.segmentIndex === undefined
    ? undefined
    : parts?.find((part) => part.segment_index === block.segmentIndex);
}

// Keep edited blocks pointing at the right server part after a refresh. Unchanged blocks keep their
// identity (same object) so a request still in flight can find its block.
export function reconcileBlocks(
  blocks: ScriptBlock[],
  parts: MerchantScriptPart[] | undefined,
): ScriptBlock[] {
  return blocks.map((block) => {
    if (!block.partId) return block;
    const found = parts?.find((part) => part.part_id === block.partId);
    if (!found) {
      const { partId: _id, segmentIndex: _index, ...rest } = block;
      return { ...rest, recovered: true };
    }
    return found.segment_index === block.segmentIndex
      ? block
      : { ...block, segmentIndex: found.segment_index };
  });
}

let localCounter = 0;
// A temporary key for a part the owner added: only for tracking on this screen, never sent.
export const newLocalKey = () => `l${Date.now().toString(36)}${(localCounter++).toString(36)}`;

export interface AttentionEntry {
  productID: string;
  partIndex: number;
}

export interface AttentionProduct {
  productID: string;
  name: string;
  // undefined = not loaded yet; [] = loaded and the owner removed every part.
  blocks?: ScriptBlock[];
  serverParts?: MerchantScriptPart[];
  serverCount?: number;
}

// Parts that need a look, counted from what is on screen now (current version plus local edits).
export function attentionEntries(products: AttentionProduct[]): AttentionEntry[] {
  return products.flatMap((product) =>
    (product.blocks ?? []).flatMap((block, partIndex) =>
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
      (!shown.has(product.productID) && product.blocks === undefined
        ? (product.serverCount ?? 0)
        : 0),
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

// Did a rewrite really replace the part? An HTTP 200 or a new version is not enough. Only a part the
// server says is AI-written counts as done; a server that sends no provenance cannot confirm it.
export type RewriteOutcome = "done" | "failed" | "unconfirmed";
export function rewriteOutcome(after: MerchantScriptPart | undefined): RewriteOutcome {
  if (!after || !after.display_text.trim() || after.needs_regeneration) return "failed";
  const source = partSource(after);
  if (source === "llm") return "done";
  return source === null ? "unconfirmed" : "failed";
}

export interface StructuredPart {
  part_id?: string;
  segment_id?: string;
  display_text: string;
}

// Parts in display order. Only parts the server wrote carry ids; a part the owner added has none (the
// server gives it one) and the client never states a source.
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

export interface SentPart {
  key?: string;
  text: string;
}

// What was sent in a save, in order: the same parts structuredParts() sends.
export function sentSnapshot(blocks: ScriptBlock[]): SentPart[] {
  return blocks
    .filter((block) => block.text.trim())
    .map((block) => ({ key: block.key, text: normalizeText(block.text) }));
}

// After a save the server gives new parts their ids. Match what was sent to what came back by
// position and text, and give those ids to the blocks that only had a local key. A block keeps its
// current text: anything typed after the request went out is not overwritten.
export function adoptSavedIds(
  blocks: ScriptBlock[],
  sent: SentPart[],
  saved: MerchantScriptPart[] | undefined,
): ScriptBlock[] {
  const byKey = new Map<string, MerchantScriptPart>();
  sent.forEach((entry, index) => {
    const part = saved?.[index];
    if (entry.key && part?.part_id && normalizeText(part.display_text) === entry.text)
      byKey.set(entry.key, part);
  });
  if (!byKey.size) return blocks;
  return blocks.map((block) => {
    const part = block.key && !block.partId ? byKey.get(block.key) : undefined;
    return part ? { ...block, partId: part.part_id, segmentIndex: part.segment_index } : block;
  });
}

// The server can only rewrite a part it knows the purpose of. A part written by AI has a brief; an
// older part with no source may still be asked about (the owner picks recap or intro). A part the
// owner wrote has no brief, so there is nothing to rewrite from.
export function canRegenerate(part: MerchantScriptPart | undefined): boolean {
  if (!part) return false;
  return partSource(part) === null ? true : Boolean(part.brief);
}

export const SELF_WRITTEN_NOTE =
  "Phần bạn tự viết — tạo lại chưa hỗ trợ. Bạn có thể sửa trực tiếp.";
export const UNSUPPORTED_NOTE = "Phần này chưa hỗ trợ tạo lại. Bạn có thể sửa trực tiếp.";

// Why there is no rewrite button: only text the owner wrote gets the "you wrote it" wording.
export function noRegenerateNote(part: MerchantScriptPart | undefined): string {
  if (!part || canRegenerate(part)) return "";
  return partSource(part) === "manual" ? SELF_WRITTEN_NOTE : UNSUPPORTED_NOTE;
}

export const REGENERATE_UNAVAILABLE = "Chưa tạo lại được phần này. Bạn có thể sửa trực tiếp.";

export interface RegenerateGate {
  canOperate: boolean;
  approved: boolean;
  rewriting: boolean;
  busy: boolean;
  remaining?: number;
  limit?: number;
  failureLimit?: boolean;
}

// Why "Tạo lại phần này" cannot be pressed (or how many tries are left). Empty = nothing to say.
// A disabled button with no reason made the owner press it again and again.
export function regenerateReason(gate: RegenerateGate): string {
  if (gate.approved)
    return "Phần này đã duyệt nên không tạo lại được. Muốn sửa: mở “Tùy chọn khác” ở cuối trang, bấm “Sửa lại kịch bản đã duyệt”.";
  if (!gate.canOperate) return "Bạn chưa có quyền tạo lại phần này.";
  if (gate.rewriting) return "Đang có một lượt tạo lại chạy. Chờ xong rồi bấm lại.";
  if (gate.busy) return "Đang có thao tác khác chạy. Chờ xong rồi bấm lại.";
  if (gate.failureLimit)
    return "Phiên này đã thử tạo lại nhiều lần mà chưa được. Bạn có thể sửa trực tiếp nội dung.";
  const left = gate.remaining === undefined ? undefined : Math.max(0, gate.remaining);
  const total = gate.limit === undefined ? "" : `/${gate.limit}`;
  if (left === 0)
    return `Đã dùng hết lượt AI soạn lại từng phần của phiên này (0${total}). Bạn có thể sửa trực tiếp.`;
  if (left !== undefined) return `Còn ${left}${total} lượt soạn lại từng phần.`;
  return "";
}
