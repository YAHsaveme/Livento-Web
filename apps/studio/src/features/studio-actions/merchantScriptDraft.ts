import type { MerchantPreparation, MerchantPreparationItem } from "../../types";

// Words a shop owner sees for the state of one product's script.
export const scriptStateLabels: Record<MerchantPreparationItem["state"], string> = {
  EMPTY: "Chưa viết",
  DRAFT: "Bản nháp",
  GATE_FAILED: "Chưa đạt kiểm tra",
  REVIEWABLE: "Đã qua kiểm tra, chờ duyệt",
  APPROVED: "Đã duyệt",
  PLANNING: "Đang lập kế hoạch",
  GENERATING: "AI đang soạn",
  FAILED: "Tiến trình soạn gặp lỗi",
};

export const scriptStateTones: Record<
  MerchantPreparationItem["state"],
  "good" | "warn" | "danger" | "info"
> = {
  EMPTY: "info",
  DRAFT: "warn",
  GATE_FAILED: "danger",
  REVIEWABLE: "warn",
  APPROVED: "good",
  PLANNING: "info",
  GENERATING: "info",
  FAILED: "danger",
};

export function scriptGenerationScope(
  preparation: {
    product_ids: readonly string[];
    items: Readonly<Partial<Record<string, { state: string }>>>;
  },
  emptyProductIDs: readonly string[],
) {
  const hasText = emptyProductIDs.length < preparation.product_ids.length;
  const allBlanksFillable = emptyProductIDs.every(
    (id) => preparation.items[id]?.state.toUpperCase() === "EMPTY",
  );
  return {
    fillCount: hasText && allBlanksFillable ? emptyProductIDs.length : 0,
    confirmRewrite: !allBlanksFillable || (hasText && emptyProductIDs.length === 0),
  };
}

// Text to put back after a fresh preparation picks up new prices or products: the old draft of every
// product still on the list. Only the display text travels, so the spoken text is rebuilt and the gate
// re-checks it against the new facts (an old price is caught there, not carried into the live).
export function carriedDrafts(
  previous: MerchantPreparation,
  fresh: MerchantPreparation,
): Array<{ product_id: string; display_text: string }> {
  return fresh.product_ids.flatMap((productID) => {
    const text = previous.items[productID]?.current_version?.display_text?.trim();
    return text ? [{ product_id: productID, display_text: text }] : [];
  });
}
