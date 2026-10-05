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
  // CURRENT workspace+session key and generation of what the operator is looking at now.
  getContext?: () => string;
  getGeneration?: () => string;
}

// ONE issued-context token per command. Everything a command shows (final toast, activity row,
// fallback toasts, onSuccess state, busy-state clear) goes through this module and is compared
// with the LIVE context:
//  - other workspace/session: nothing is shown (not success, not failure, not busy);
//  - same session but the generation moved on: no success / unconfirmed feedback (it belongs to
//    the old generation), but a failure, including a stale_generation rejection, is still shown.
// The fence applies whenever the Web flag is on (it only stops writes into the wrong screen); it
// does not depend on capability discovery, which may still be running when the command is issued.
// Callers that await before runAction must capture the scope BEFORE their first await
// (`runAction.capture()`), and may pass the generation they end up pinning to.
export interface RunActionOptions {
  fence?: boolean;
  scope?: string;
  // Pass `generation: undefined` explicitly to skip the generation comparison.
  generation?: string;
}

// What an action may show while it runs (e.g. a fallback notice). Same token, same fence.
export interface ActionFx {
  toast: (message: string) => void;
}

// Shared across instances: App builds a new runAction every render.
let latest = 0;

export function createRunAction(deps: RunActionDeps) {
  async function runAction<T>(
    key: string,
    label: string,
    action: (fx: ActionFx) => Promise<T>,
    onSuccess?: (result: T) => void,
    options?: RunActionOptions,
  ): Promise<T | undefined> {
    const token = ++latest;
    const fenced = Boolean(options?.fence) && deps.getContext !== undefined;
    const issuedScope = fenced ? (options?.scope ?? deps.getContext?.()) : undefined;
    const issuedGeneration = !fenced
      ? undefined
      : options && "generation" in options
        ? options.generation
        : deps.getGeneration?.();
    const scopeSame = () => !fenced || deps.getContext?.() === issuedScope;
    const generationSame = () =>
      !fenced ||
      issuedGeneration === undefined ||
      issuedGeneration === "" ||
      deps.getGeneration === undefined ||
      deps.getGeneration() === issuedGeneration;
    const fx: ActionFx = {
      toast: (message) => {
        if (scopeSame() && generationSame()) deps.setToast(message);
      },
    };
    deps.setBusyAction(key);
    deps.setToast(`${label}...`);
    try {
      const result = await action(fx);
      if (!scopeSame() || !generationSame()) return result;
      onSuccess?.(result);
      deps.setToast(`${label} hoàn tất.`);
      deps.addActivity(label, "LIVENTO đã xác nhận thao tác.", "frontend", "good");
      return result;
    } catch (error) {
      if (!scopeSame()) return undefined;
      if (error instanceof CommandUnconfirmed) {
        if (!generationSame()) return undefined;
        const note =
          error.kind === "accepted"
            ? "LIVENTO đã nhận lệnh, chờ xác nhận kết quả."
            : error.kind === "uncorrelated"
              ? "Phản hồi không khớp lệnh đã gửi; chưa xác nhận kết quả."
              : "Chưa xác nhận kết quả lệnh. Hãy làm mới trạng thái trước khi thử lại; hệ thống không gửi lại tự động.";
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
  }
  // The context a caller must capture BEFORE its first await.
  runAction.capture = () => ({
    scope: deps.getContext?.() ?? "",
    generation: deps.getGeneration?.() ?? "",
  });
  return runAction;
}

export type RunActionFn = ReturnType<typeof createRunAction>;
