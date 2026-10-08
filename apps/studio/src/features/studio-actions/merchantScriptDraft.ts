import type { MerchantPreparationItem } from "../../types";

// Words a shop owner sees for the state of one product's script.
export const scriptStateLabels: Record<MerchantPreparationItem["state"], string> = {
  EMPTY: "Chưa viết",
  DRAFT: "Bản nháp",
  GATE_FAILED: "Chưa đạt kiểm tra",
  REVIEWABLE: "Đã qua kiểm tra, chờ duyệt",
  APPROVED: "Đã duyệt",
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
};

const endsLikeASentence = /[.!?…]$/;

// A first draft built only from what the shop already approved for the product, so the person starts
// from correct wording and edits it, instead of facing an empty box. It adds no claim of its own.
export function starterDraft(name: string, approvedClaims: string[]): string {
  const title = name.trim();
  const facts = approvedClaims
    .map((claim) => claim.trim())
    .filter(Boolean)
    .map((claim) => (endsLikeASentence.test(claim) ? claim : `${claim}.`));
  if (facts.length === 0) return title;
  return `${title}. ${facts.join(" ")}`;
}
