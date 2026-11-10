import type { CostMeasured } from "./sessionCostContracts.ts";

export const reasonText: Record<string, string> = {
  no_cost_evidence: "chưa có số đo",
  rate_not_configured: "chưa cấu hình đơn giá",
  usage_missing: "nhà cung cấp chưa báo số lượng",
  livekit_usd_not_measured: "chưa đo lưu lượng LiveKit",
  kinds_missing: "thiếu một số loại chi phí",
  sessions_incomplete: "có phiên chưa đủ dữ liệu",
  total_cost_incomplete: "chưa đủ chi phí để tính",
  page_incomplete: "trang có phiên chưa đủ dữ liệu",
  plan_price_basis_not_configured: "chưa có giá gói làm cơ sở",
  session_not_ended: "phiên chưa kết thúc",
  invalid_session_times: "thời gian phiên không hợp lệ",
  live_seconds_zero: "chưa có thời lượng live",
};
const money = new Intl.NumberFormat("vi-VN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});
export const usdText = (value: number) => `${money.format(value)} USD`;
export function avatarUpperBoundNote(
  ratesVersion: string | null,
  avatar: CostMeasured,
): string | null {
  return ratesVersion &&
    avatar.availability === "available" &&
    avatar.value !== null &&
    avatar.value > 0
    ? "Avatar tính theo giá vượt gói $0.19/phút cho mọi phút (cận trên), không phải hóa đơn tháng; phần lớn phút nằm trong gói đã trả"
    : null;
}
export const costKindLabels = {
  LLM: "Mô hình AI",
  TTS: "Giọng nói",
  AVATAR: "Avatar",
  LIVEKIT: "LiveKit",
} as const;
/**
 * One cost cell as the three separate things it can be: an estimate (measured quantity x configured
 * rate, tagged with the rate-card version) and/or what is still "not counted" and why. Never a 0.
 */
export function costParts(
  value: CostMeasured,
  ratesVersion: string | null,
  knownUsd?: number | null,
): { estimate: string | null; missing: string | null } {
  if (value.availability === "available" && value.value !== null)
    return {
      estimate: `${usdText(value.value)}${ratesVersion ? ` · bảng giá ${ratesVersion}` : ""}`,
      missing: null,
    };
  const why = reasonText[value.reason];
  return {
    estimate:
      value.availability === "partial" && knownUsd != null
        ? `${usdText(knownUsd)} (một phần)`
        : null,
    missing: why ?? "chưa có dữ liệu",
  };
}
/** USD of one measured value: a number only when it is really available. */
export function usdState(value: CostMeasured, knownUsd?: number | null): string {
  if (value.availability === "available" && value.value !== null)
    return `${usdText(value.value)} (ước tính)`;
  const why = reasonText[value.reason];
  if (value.availability === "partial") {
    const known = knownUsd == null ? "" : ` · đã biết ${usdText(knownUsd)}`;
    return `Một phần${known}${why ? ` · ${why}` : ""}`;
  }
  return `Chưa có dữ liệu${why ? ` · ${why}` : ""}`;
}
