import type { CostMeasured } from "./sessionCostContracts.ts";
import { reasonText, usdText } from "./sessionCostFormat.ts";
import type { AvatarCost } from "./tenantCostContracts.ts";

// Reasons the cost API gives for an avatar value it could not compute. Anything else falls back to a generic label.
const avatarReasonText: Record<string, string> = {
  ...reasonText,
  avatar_usd_unknown: "chưa tính được chi phí avatar",
  avatar_usd_partial: "chi phí avatar mới tính được một phần",
  avatar_vnd_unknown: "chưa quy đổi được sang VND",
  avatar_vnd_partial: "chi phí VND mới tính được một phần",
  fx_rate_not_configured: "chưa cấu hình tỷ giá",
  no_paid_revenue_in_window: "chưa có doanh thu trong kỳ",
  tenants_incomplete: "có khách chưa đủ dữ liệu",
};
export const reasonLabel = (reason: string) => avatarReasonText[reason] ?? "chưa có dữ liệu";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
export const vndText = (value: number) => `${whole.format(value)} VND`;
export const percentText = (value: number) => `${number.format(value)}%`;
export const minutesText = (value: number | null) =>
  value === null ? "Không rõ" : `${number.format(value)} phút`;

/**
 * A measured value as text. An unavailable value is "Không rõ" plus why (and, for a partial one, the part
 * already known): it is never rendered as 0.
 */
export function measuredText(
  value: CostMeasured,
  format: (n: number) => string,
  known?: ((n: number) => string) | null,
  knownValue?: number | null,
): string {
  if (value.availability === "available" && value.value !== null) return format(value.value);
  const part =
    value.availability === "partial" && known && knownValue != null
      ? `, đã biết ${known(knownValue)}`
      : "";
  return `Không rõ (${reasonLabel(value.reason)}${part})`;
}

export const avatarUsdText = (a: AvatarCost) => measuredText(a.usd, usdText, usdText, a.known_usd);
export const avatarVndText = (a: AvatarCost) => measuredText(a.vnd, vndText);
export const avatarMarginText = (a: AvatarCost) => measuredText(a.margin_pct, percentText);
/** Revenue is a plain number in the contract (0 = no paid order in the window), shown as such. */
export const revenueText = (a: AvatarCost) => vndText(a.revenue_vnd);

export const fxBanner = "Chưa cấu hình tỷ giá: chi phí VND không rõ";
export const marginNote = "Biên lợi nhuận chỉ trừ chi phí avatar (cận trên)";
