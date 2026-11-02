import { SESSION_AND_FEATURE_CODES } from "../avatar-connections/messages.ts";

// Runtime emits this fixed marker inside the existing error text. The API may wrap it.
// Older Runtime/API releases keep their existing messages when the marker is absent.
export const lemonSliceCreditMessage =
  "LemonSlice hết credit nên người dẫn AI chưa thể hoạt động. Hãy liên hệ quản trị viên để nạp credit LemonSlice rồi chuẩn bị lại phiên.";
export const readySessionExpiredMessage =
  "Phiên chuẩn bị đã hết thời gian chờ lên sóng và người dẫn AI đã được giải phóng. Hãy bắt đầu chuẩn bị lại.";

// BYOK avatar codes (own provider account) that may appear inside a Runtime/API failure text.
const BYOK_CODE =
  /\bAVATAR_(?:PLAN_REQUIRED|KEY_INVALID|OUT_OF_CREDIT|NOT_FOUND|PROVIDER_UNAVAILABLE|CONCURRENCY_LIMIT|CONNECTION_UNAVAILABLE)\b/;

export function avatarCreditMessage(reason: unknown): string | null {
  if (typeof reason !== "string") return null;
  if (/\bLEMONSLICE_CREDIT_EXHAUSTED\b/.test(reason)) return lemonSliceCreditMessage;
  if (/\bRUNTIME_READY_TTL_EXPIRED\b/.test(reason)) return readySessionExpiredMessage;
  const byok = BYOK_CODE.exec(reason);
  if (byok) return SESSION_AND_FEATURE_CODES[byok[0]] ?? null;
  return null;
}
