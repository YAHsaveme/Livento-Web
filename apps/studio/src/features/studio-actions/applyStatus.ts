// What the owner sees after changing the frame layout: saving, applied, or failed (with the frame put
// back to what is on air). While the session is on air the wording says the change reached viewers.
export type ApplyState = "idle" | "saving" | "applied" | "failed";

export function applyMessage(state: ApplyState, onAir: boolean): string {
  if (state === "saving") return onAir ? "Đang áp dụng lên sóng…" : "Đang lưu…";
  if (state === "applied")
    return onAir ? "Đã áp dụng lên sóng. Người xem thấy thay đổi sau vài giây." : "Đã lưu.";
  if (state === "failed")
    return onAir
      ? "Chưa áp dụng được lên sóng. Khung hình đã trở về đúng như đang phát, hãy thử lại."
      : "Chưa lưu được. Khung hình đã trở về như trước, hãy thử lại.";
  return "";
}

// Runs one change and reports its outcome. Handlers answer false on failure; a throw counts as one.
export async function trackApply<A extends unknown[]>(
  set: (state: ApplyState) => void,
  action: (...args: A) => Promise<boolean>,
  ...args: A
): Promise<boolean> {
  set("saving");
  try {
    const ok = await action(...args);
    set(ok ? "applied" : "failed");
    return ok;
  } catch {
    set("failed");
    return false;
  }
}
