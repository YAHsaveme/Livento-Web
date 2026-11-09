// Fixed convention: 1 credit = 1 billable live minute. The ledger stays in milliseconds; only the
// display changes. Floor (never round up) to one decimal so a shown balance is never more than owned.
// ponytail: local to platform-admin; merge with a shared formatter once the credit batch lands one.
const decimal = new Intl.NumberFormat("vi-VN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});
export function formatCreditMinutes(minutes: number): string {
  // Toward zero (a negative balance never shows as more negative than it is); round(...) only absorbs float noise.
  const tenths = Math.trunc(Math.round(minutes * 100000) / 10000);
  if (tenths === 0 && minutes !== 0) return minutes > 0 ? "<0,1" : ">-0,1";
  return decimal.format(tenths / 10);
}
export const creditsFromMs = (ms: number) => formatCreditMinutes(ms / 60000);
export const creditText = (ms: number) => `${creditsFromMs(ms)} phút live`;
