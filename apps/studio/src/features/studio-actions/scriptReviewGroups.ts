import type { MerchantScriptPart } from "../../types";
import { partStatus, serverPartFor } from "./scriptPartStatus.ts";
import type { ScriptBlock } from "./scriptParts.ts";

// Positions (in the product's own list) of the parts the owner must look at: the server says the AI
// could not write them and kept the original facts. Anything the owner edited counts as theirs.
export function flaggedPartIndexes(
  blocks: ScriptBlock[],
  serverParts: MerchantScriptPart[] | undefined,
): number[] {
  return blocks.flatMap((block, index) =>
    partStatus(block, serverPartFor(block, serverParts)).kind === "attention" ? [index] : [],
  );
}

export interface BulkProduct {
  productID: string;
  state: string;
  versionID: string;
  // The owner changed text that is not saved/checked yet: approving would approve something else.
  dirty: boolean;
  partCount: number;
  flaggedCount: number;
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
// when it passed the check, has no unsaved edit and not one flagged part. Everything else stays
// for the owner to read and approve on purpose.
export function planBulkApprove(products: BulkProduct[]): BulkApprovePlan {
  const batch = products.filter(
    (p) =>
      p.state === "REVIEWABLE" &&
      !p.dirty &&
      p.versionID !== "" &&
      p.partCount > 0 &&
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
