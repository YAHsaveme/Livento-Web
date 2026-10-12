// Runtime emits this fixed marker inside the existing error text. The API may wrap it.
// Older Runtime/API releases keep their existing messages when the marker is absent.
export const lemonSliceCreditMessage =
  "LemonSlice hết credit nên KOL AI chưa thể hoạt động. Hãy liên hệ quản trị viên để nạp credit LemonSlice rồi chuẩn bị lại phiên.";

export function avatarCreditMessage(reason: unknown): string | null {
  return typeof reason === "string" && /\bLEMONSLICE_CREDIT_EXHAUSTED\b/.test(reason)
    ? lemonSliceCreditMessage
    : null;
}
