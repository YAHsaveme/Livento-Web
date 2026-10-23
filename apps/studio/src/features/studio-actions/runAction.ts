import { actionSuccessMessage } from "./actionMessage";
import type { ActivityEvent } from "../../types";
import { CommandUnconfirmed } from "./executionOutcome";

export interface RunActionDeps {
  setBusyAction: (key: string | null) => void;
  setToast: (message: string) => void;
  setToastError?: (error: boolean) => void;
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
  // Busy ownership already taken at the click (`runAction.begin`) by a caller that awaits before
  // runAction; this action then neither re-sets busy nor steals the token.
  busy?: number;
  // Toast ownership taken at the click (`runAction.ticket`) by a caller that continues after
  // runAction returns (e.g. clipboard); the follow-up toast uses `runAction.show` with it.
  ticket?: ToastTicket;
}

export interface ToastTicket {
  seq: number;
  scope: string;
}

// What an action may show while it runs (e.g. a fallback notice). Same token, same fence.
export interface ActionFx {
  toast: (message: string) => void;
  // True while the live context still equals the issued one (re-check after any async gap).
  current: () => boolean;
}

// Shared across instances: App builds a new runAction every render.
let latest = 0;
let busyOwner = 0;
let busyScope = "";
// Toast ownership: every action takes a sequence number when it first writes a toast. A result
// from an older action never replaces a newer notice (including an unclosed newer error).
let toastSeq = 0;

export function createRunAction(deps: RunActionDeps) {
  async function runAction<T>(
    key: string,
    label: string,
    action: (fx: ActionFx) => Promise<T>,
    onSuccess?: (result: T, fx: ActionFx) => void,
    options?: RunActionOptions,
  ): Promise<T | undefined> {
    const fenced = deps.getContext !== undefined;
    const issuedScope = fenced ? (options?.scope ?? deps.getContext?.()) : undefined;
    const issuedGeneration = !options?.fence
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
    // Take a toast sequence only when this action may write at all. An action issued for another
    // scope (e.g. after a slow discovery) takes none up front, so it cannot hide a newer error;
    // it takes one at completion only if its own scope is current again.
    const mayWrite = () => scopeSame() && generationSame();
    // Order is fixed when the action is issued: a late action may take a sequence at completion
    // only if no newer notice appeared since it was issued (it can never hide a newer one).
    const issuedAt = toastSeq;
    let mySeq = options?.ticket?.seq ?? (mayWrite() ? ++toastSeq : 0);
    const showToast = (message: string, isError: boolean) => {
      if (!mySeq) {
        // A failure of this scope stays visible even if only the generation moved on.
        if (isError ? !scopeSame() : !mayWrite()) return;
        if (toastSeq !== issuedAt) return;
        mySeq = ++toastSeq;
      }
      if (mySeq !== toastSeq) return;
      deps.setToastError?.(isError);
      deps.setToast(message);
    };
    const fx: ActionFx = {
      toast: (message) => {
        if (scopeSame() && generationSame()) showToast(message, false);
      },
      current: () => scopeSame() && generationSame(),
    };
    // Startup writes (initial toast, busy set, token acquisition) obey the same issued-context
    // check: an action that only starts after a slow discovery, when the operator is already
    // elsewhere, writes nothing and cannot take over the current screen's busy ownership.
    const startsCurrent = scopeSame() && generationSame();
    const ownedToken = options?.busy;
    const token = ownedToken ?? (startsCurrent ? ++latest : 0);
    if (startsCurrent) {
      if (token === latest) {
        busyOwner = token;
        busyScope = issuedScope ?? deps.getContext?.() ?? "";
      }
      if (ownedToken === undefined) deps.setBusyAction(key);
      showToast(`${label}…`, false);
    } else if (ownedToken !== undefined && ownedToken === latest) {
      busyOwner = 0;
      deps.setBusyAction(null); // the busy taken in the old context must not linger here
    }
    try {
      const result = await action(fx);
      if (!fx.current()) return result;
      onSuccess?.(result, fx);
      showToast(actionSuccessMessage(key, label, result), false);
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
        showToast(`${label}: ${note}`, true);
        deps.addActivity(label, note, "frontend", "warn");
        return undefined;
      }
      const message = error instanceof Error ? error.message : "Lỗi không xác định";
      showToast(`${label} thất bại: ${message}`, true);
      deps.addActivity(label, message, "frontend", "danger");
      return undefined;
    } finally {
      // Only the newest action owns the busy state (a late completion of an older one, or of
      // another context, must not clear what the current screen is doing).
      if (token !== 0 && token === latest) {
        busyOwner = 0;
        deps.setBusyAction(null);
        deps.setConnection();
      }
    }
  }
  // For callers that await before runAction (Stop discovery): take the busy state at the click.
  // Toast ownership taken now, for a caller that shows a toast after runAction returns.
  runAction.ticket = (): ToastTicket => ({
    seq: ++toastSeq,
    scope: deps.getContext?.() ?? "",
  });
  runAction.show = (ticket: ToastTicket, message: string, isError = false) => {
    if (ticket.seq !== toastSeq || (deps.getContext?.() ?? "") !== ticket.scope) return;
    deps.setToastError?.(isError);
    deps.setToast(message);
  };
  runAction.begin = (key: string): number => {
    const token = ++latest;
    busyOwner = token;
    busyScope = deps.getContext?.() ?? "";
    deps.setBusyAction(key);
    return token;
  };
  // The context a caller must capture BEFORE its first await.
  runAction.capture = () => {
    const token = latest;
    const scope = deps.getContext?.() ?? "";
    const generation = deps.getGeneration?.() ?? "";
    const scopeIdle = () => busyOwner === 0 || busyScope !== scope;
    const idle = scopeIdle();
    return {
      scope,
      generation,
      // A background read must not acquire action ownership or apply a result across a user
      // action, even if that action has already finished by the time the read returns.
      current: () =>
        idle &&
        scopeIdle() &&
        latest === token &&
        (deps.getContext?.() ?? "") === scope &&
        (deps.getGeneration?.() ?? "") === generation,
    };
  };
  return runAction;
}

export type RunActionFn = ReturnType<typeof createRunAction>;
