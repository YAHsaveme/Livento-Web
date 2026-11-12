import { formatCredit } from "@livento/web-contract";
import type { LiveCreditState } from "../types";

export function needsTrialMinutes(state: LiveCreditState, hasActivePlan: boolean | null) {
  return (
    hasActivePlan === false &&
    state.kind === "ready" &&
    state.summary.balance_ms !== null &&
    state.summary.balance_ms <= 0
  );
}

export function creditPresentation(state: LiveCreditState) {
  if (state.kind === "loading")
    return { tone: "loading", amount: "", message: "Đang tải số dư phút live" };
  if (state.kind === "off")
    return {
      tone: "unknown",
      amount: "—",
      message: "Số dư chưa được bật cho không gian làm việc này.",
    };
  if (state.kind === "forbidden")
    return { tone: "unknown", amount: "—", message: "Bạn không có quyền xem số dư." };
  if (state.kind !== "ready" || state.summary.balance_ms === null)
    return { tone: "error", amount: "—", message: "Chưa tải được số dư" };
  const balance = state.summary.balance_ms;
  return {
    tone: balance <= 0 ? "empty" : balance < 300000 ? "low" : "normal",
    amount: formatCredit(balance),
    message:
      balance < 0
        ? "Số dư đang âm, chờ đối soát."
        : balance === 0
          ? "Đã hết phút live"
          : balance < 300000
            ? "Phút live sắp hết"
            : "Số dư",
  };
}

export function spokenCredit(amount: string) {
  return amount
    .replace("−", "âm ")
    .replace("<", "dưới ")
    .replaceAll(".", "")
    .replace(",", " phẩy ");
}

/** Outside click while focus is inside the popover: return focus to the chip unless the click lands on another interactive element. */
export function shouldRestoreFocus(
  target: EventTarget | null,
  focusInside: boolean | undefined,
): boolean {
  if (!focusInside) return false;
  const el = target as { closest?: (s: string) => unknown } | null;
  return !el?.closest?.(
    "a[href],button,input,select,textarea,summary,[tabindex],[contenteditable]",
  );
}
