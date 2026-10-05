import type { ActivityEvent, ConnectionMode } from "../../types";
import { CommandUnconfirmed } from "./executionOutcome";

export interface RunActionDeps {
  setBusyAction: (key: string | null) => void;
  setToast: (message: string) => void;
  addActivity: (
    title: string,
    detail: string,
    source: string,
    tone?: ActivityEvent["tone"],
  ) => void;
  setConnection: () => void;
}

// The one handler every Studio action goes through (used by App and by tests). An execution
// command that is only accepted, or whose result is unknown (P0-FB-021 slice), is reported as
// unconfirmed: no "hoàn tất" toast, no green activity, no failure either.
export function createRunAction(deps: RunActionDeps) {
  return async function runAction<T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
  ): Promise<T | undefined> {
    deps.setBusyAction(key);
    deps.setToast(`${label}...`);
    try {
      const result = await action();
      onSuccess?.(result);
      deps.setToast(`${label} hoàn tất.`);
      deps.addActivity(label, "LIVENTO đã xác nhận thao tác.", "frontend", "good");
      return result;
    } catch (error) {
      if (error instanceof CommandUnconfirmed) {
        const note =
          error.kind === "accepted"
            ? "LIVENTO đã nhận lệnh, chờ xác nhận kết quả."
            : "Chưa xác nhận kết quả lệnh. Hãy kiểm tra lại, không gửi lại tự động.";
        deps.setToast(`${label}: ${note}`);
        deps.addActivity(label, note, "frontend", "warn");
        return undefined;
      }
      const message = error instanceof Error ? error.message : "Lỗi không xác định";
      deps.setToast(`${label} thất bại: ${message}`);
      deps.addActivity(label, message, "frontend", "danger");
      return undefined;
    } finally {
      deps.setBusyAction(null);
      deps.setConnection();
    }
  };
}

export type { ConnectionMode };
