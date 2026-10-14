import type { MerchantPreparationItem } from "../../types";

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
