import type { MerchantScriptPart } from "../../types";
import { partSource, serverPartFor } from "./scriptPartStatus.ts";
import type { ScriptBlock } from "./scriptParts.ts";

// A part has the same key before and after a rewrite, so the screen can follow it by identity.
const partKey = (part: MerchantScriptPart) => part.part_id || `i${part.segment_index}`;

// The server says the AI could not write this part and kept the original facts (older servers
// only send the rewrite flag). Only what the server sent counts, never the text on screen.
const isServerFlagged = (part: MerchantScriptPart) =>
  partSource(part) === "fallback" ||
  (partSource(part) === null && part.needs_regeneration === true);

// Which parts the server flagged when the screen first loaded them. Kept for as long as the screen
// shows this script, so a part the owner edits or has rewritten stays where it was.
export function flaggedSnapshot(serverParts: MerchantScriptPart[] | undefined): Set<string> {
  return new Set((serverParts ?? []).filter(isServerFlagged).map(partKey));
}

// Positions (in the product's own list) split into "Cần xem" (open) and "Không có cảnh báo" (clear).
// A part the owner added has no server part: it stays open, so what was just typed is never hidden.
export function groupPartIndexes(
  blocks: ScriptBlock[],
  serverParts: MerchantScriptPart[] | undefined,
  snapshot: ReadonlySet<string>,
): { open: number[]; clear: number[] } {
  const open: number[] = [];
  const clear: number[] = [];
  blocks.forEach((block, index) => {
    const server = serverPartFor(block, serverParts);
    (!server || snapshot.has(partKey(server)) ? open : clear).push(index);
  });
  return { open, clear };
}

export interface BulkProduct {
  productID: string;
  state: string;
  versionID: string;
  // The owner changed text that is not saved/checked yet: approving would approve something else.
  dirty: boolean;
  partCount: number;
  // Parts the server flags (fallback or needs a rewrite).
  flaggedCount: number;
  // The server described every part (present, known source, none needing a rewrite) and says 0 need a look.
  trusted: boolean;
}

interface ItemLike {
  state?: string;
  current_version_id?: string;
  current_version?: { parts?: MerchantScriptPart[] } | null;
  needs_attention_count?: number;
}

// "No warning" is only believed when the server really said so: parts present, every source known,
// nothing flagged for a rewrite and a count of exactly 0. A missing field never counts as clean.
export function bulkProductFor(
  productID: string,
  item: ItemLike | undefined,
  dirty: boolean,
  partCount: number,
): BulkProduct {
  const parts = item?.current_version?.parts ?? [];
  return {
    productID,
    state: item?.state || "EMPTY",
    versionID: item?.current_version_id || "",
    dirty,
    partCount,
    flaggedCount: parts.filter(isServerFlagged).length,
    trusted:
      parts.length > 0 &&
      parts.every((part) => partSource(part) !== null && part.needs_regeneration !== true) &&
      item?.needs_attention_count === 0,
  };
}

export interface BulkApprovePlan {
  productIDs: string[];
  versionIDs: Record<string, string>;
  parts: number;
  // Products still open (not approved, not in this batch) and how many of their parts need a look.
  heldProducts: number;
  heldFlagged: number;
}

// The server approves a whole product version, never a single part. So "parts without a warning"
// can only be approved together with the product that holds them: a product is in the batch only
// when it passed the check, has no unsaved edit, the server vouches for every part and not one is
// flagged. Everything else stays for the owner to read and approve on purpose.
export function planBulkApprove(products: BulkProduct[]): BulkApprovePlan {
  const batch = products.filter(
    (p) =>
      p.state === "REVIEWABLE" &&
      !p.dirty &&
      p.versionID !== "" &&
      p.partCount > 0 &&
      p.trusted &&
      p.flaggedCount === 0,
  );
  const held = products.filter((p) => p.state !== "APPROVED" && !batch.includes(p));
  return {
    productIDs: batch.map((p) => p.productID),
    versionIDs: Object.fromEntries(batch.map((p) => [p.productID, p.versionID])),
    parts: batch.reduce((total, p) => total + p.partCount, 0),
    heldProducts: held.length,
    heldFlagged: held.reduce((total, p) => total + p.flaggedCount, 0),
  };
}

export const BULK_APPROVE_LABEL = "Duyệt các phần không có cảnh báo";

export function bulkApproveConfirmText(plan: BulkApprovePlan): string {
  const lines = [
    `Duyệt ${plan.productIDs.length} sản phẩm không có phần nào cần xem (${plan.parts} phần)?`,
    `Còn ${plan.heldProducts} sản phẩm chưa duyệt${
      plan.heldFlagged > 0 ? `, trong đó ${plan.heldFlagged} phần cần xem` : ""
    }. Bạn đọc lại và duyệt riêng sau.`,
    "Mỗi sản phẩm được duyệt trọn bản, nên sản phẩm có phần cần xem không được duyệt ở bước này.",
  ];
  return lines.join("\n\n");
}

export interface ApproveRestPlan {
  productIDs: string[];
  versionIDs: Record<string, string>;
  parts: number;
  // Open products that have not passed the check yet: they are not approved by this click.
  notReady: number;
  alreadyApproved: number;
  // Why the click must not go ahead: unsaved text anywhere, or a checked product without a version.
  blocked: "unsaved" | "no_version" | null;
}

// "Duyệt": approves every product that passed the check and is still waiting, also after some
// products were approved before (for example by the bulk button). Never with unsaved edits.
export function planApproveRest(products: BulkProduct[]): ApproveRestPlan {
  const waiting = products.filter((p) => p.state === "REVIEWABLE");
  const open = products.filter((p) => p.state !== "APPROVED");
  return {
    productIDs: waiting.map((p) => p.productID),
    versionIDs: Object.fromEntries(waiting.map((p) => [p.productID, p.versionID])),
    parts: waiting.reduce((total, p) => total + p.partCount, 0),
    notReady: open.length - waiting.length,
    alreadyApproved: products.length - open.length,
    blocked: open.some((p) => p.dirty)
      ? "unsaved"
      : waiting.some((p) => p.versionID === "")
        ? "no_version"
        : null,
  };
}

// Asked only when the click does not cover the whole script, so the owner sees exactly what is left.
export function approveRestConfirmText(plan: ApproveRestPlan): string {
  return [
    `Duyệt ${plan.productIDs.length} sản phẩm đã qua kiểm tra (${plan.parts} phần).`,
    plan.notReady > 0
      ? `Còn ${plan.notReady} sản phẩm chưa qua kiểm tra, chưa được duyệt.`
      : "Không còn sản phẩm nào chờ duyệt sau bước này.",
    plan.alreadyApproved > 0 ? `${plan.alreadyApproved} sản phẩm đã được duyệt trước đó.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
