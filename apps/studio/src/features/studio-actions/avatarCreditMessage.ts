import { SESSION_AND_FEATURE_CODES } from "../avatar-connections/messages.ts";

// Runtime emits this fixed marker inside the existing error text. The API may wrap it.
// Older Runtime/API releases keep their existing messages when the marker is absent.
export const lemonSliceCreditMessage =
  "Nhà cung cấp avatar đã hết hạn mức nên người dẫn AI chưa thể hoạt động. Hãy liên hệ quản trị viên để nạp thêm hạn mức rồi chuẩn bị lại phiên.";
export const readySessionLikelyExpiredMessage =
  "Phiên chuẩn bị đã dừng trước khi lên sóng, có thể do quá 10 phút chưa phát. Hãy tạo lại phiên để chuẩn bị lại.";
export const readySessionExpiredMessage =
  "Phiên chuẩn bị đã hết hạn sau 10 phút không lên sóng. Hãy tạo lại phiên để chuẩn bị lại.";

// BYOK avatar codes (own provider account) that may appear inside a Runtime/API failure text.
const BYOK_CODE =
  /\bAVATAR_(?:PLAN_REQUIRED|KEY_INVALID|OUT_OF_CREDIT|NOT_FOUND|PROVIDER_UNAVAILABLE|CONCURRENCY_LIMIT|CONNECTION_UNAVAILABLE)\b/;

// Runtime stops an unused ready session as execution_failed:runtime_error (no dedicated code reaches
// failure_reason), so that exact text counts as the likely ready expiry only when the session never broadcast.
export function avatarCreditMessage(reason: unknown, neverBroadcast = false): string | null {
  if (typeof reason !== "string") return null;
  if (/\bLEMONSLICE_CREDIT_EXHAUSTED\b/.test(reason)) return lemonSliceCreditMessage;
  if (/\bRUNTIME_READY_TTL_EXPIRED\b/.test(reason)) return readySessionExpiredMessage;
  if (neverBroadcast && reason === "execution_failed:runtime_error")
    return readySessionLikelyExpiredMessage;
  const byok = BYOK_CODE.exec(reason);
  if (byok) return SESSION_AND_FEATURE_CODES[byok[0]] ?? null;
  return null;
}
