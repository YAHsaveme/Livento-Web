import type { ActivityEvent } from "../../types";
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
  // The CURRENT workspace/session key. Actions run with `fence` capture it when they start; if it
  // differs when they finish, the result belongs to another context and is not shown there.
  getContext?: () => string;
}

export interface RunActionOptions {
  fence?: boolean;
}

// The one handler every Studio action goes through (used by App and by tests). Execution
// commands (P0-FB-021, flag on) are fenced: a delayed completion issued in session A never writes
// a toast, an activity row, its onSuccess state or the busy state into the context the operator
// is looking at now. An execution command that is only accepted, or whose result is unknown, is
// reported as unconfirmed: no "hoàn tất" toast, no green activity, no failure either.
// Shared across instances: App builds a new runAction every render.
let latest = 0;

export function createRunAction(deps: RunActionDeps) {
  return async function runAction<T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
    options?: RunActionOptions,
  ): Promise<T | undefined> {
    const token = ++latest;
    const issuedIn = options?.fence ? deps.getContext?.() : undefined;
    const sameContext = () =>
      issuedIn === undefined || deps.getContext === undefined || deps.getContext() === issuedIn;
    deps.setBusyAction(key);
    deps.setToast(`${label}...`);
    try {
      const result = await action();
      if (!sameContext()) return result;
      onSuccess?.(result);
      deps.setToast(`${label} hoàn tất.`);
      deps.addActivity(label, "LIVENTO đã xác nhận thao tác.", "frontend", "good");
      return result;
    } catch (error) {
      if (!sameContext()) return undefined;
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
      // Only the newest action owns the busy state (a late completion of an older one, or of
      // another context, must not clear what the current screen is doing).
      if (token === latest) {
        deps.setBusyAction(null);
        deps.setConnection();
      }
    }
  };
}
