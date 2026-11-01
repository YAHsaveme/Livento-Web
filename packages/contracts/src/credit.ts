/** Presentation only. Ledger values and frozen checkout grants stay in milliseconds. */
export const creditConversionText =
  "1 credit = 1 phút live được tính phí. Hạn dùng theo từng gói. Phút hết hạn không được hoàn tiền.";

/** Neutral trial wording; quantities and validity come from the issued plan, never from UI copy. */
export const trialPolicyText =
  "Dùng thử (nếu có) do quản trị cấp; số phút và thời hạn theo thông tin gói thanh toán.";

const numbers = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

function display(value: number, tenths: number): string {
  if (value === 0) return "0";
  const sign = value < 0 ? "−" : "";
  return sign + (tenths === 0 ? "<0,1" : numbers.format(tenths / 10));
}

/** Truncate the magnitude to a tenth; preserve negative balances, including tiny overdraws. */
export function formatCredit(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isSafeInteger(ms)) return "—";
  return display(ms, Math.floor(Math.abs(ms) / 6_000));
}

/** Catalog live_credit_minutes uses the same display policy, without changing the catalog. */
export function formatCreditAmount(minutes: number | null | undefined): string {
  if (
    typeof minutes !== "number" ||
    !Number.isFinite(minutes) ||
    Math.abs(minutes) > Number.MAX_SAFE_INTEGER / 60_000
  )
    return "—";
  return display(minutes, Math.floor(Math.abs(minutes) * 10));
}
