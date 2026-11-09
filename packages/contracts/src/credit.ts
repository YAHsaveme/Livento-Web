/** Presentation only. Ledger values and frozen checkout grants stay in milliseconds. */
export const creditConversionText =
  "Phút live, lượt ảnh và lượt video tính riêng. Hạn dùng theo từng gói. Phần hết hạn không được hoàn tiền.";

/** Trial grants are account-specific; presentation must not invent quantities. */
export const trialPolicyText =
  "Liên hệ quản trị để kiểm tra quyền dùng thử. Số phút và hạn dùng được xác nhận khi cấp; xem thông tin được cấp trong tài khoản trước khi sử dụng.";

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
