import type { LiventoApi } from "../../api.ts";
import type {
  AIRuntimeMediaSource,
  AIRuntimeSession,
  MerchantPreparation,
  PrepareCheck,
  StreamSession,
} from "../../types.ts";
import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport.ts";
import { guidedErrorMessage, startGuidedPreparation } from "./guidedSession.ts";
import { restoredPreparationBinding } from "./merchantPreparationReadiness.ts";

// "Kết nối avatar": the last step before going live. The script was written and approved earlier with no
// avatar. This runs, in order: checking (read-only pre-check, nothing is started or charged) ->
// starting (Facebook Live binding, then the stream start) -> waiting_active (the avatar comes up) ->
// binding (the server binds the approved script by itself) -> ready (the stream says ready) ->
// preview (the viewing signal). Every phase can be retried; a retry never starts the avatar twice.

export type ConnectPhase =
  "checking" | "starting" | "waiting_active" | "binding" | "ready" | "preview";

export const CONNECT_PHASES: ConnectPhase[] = [
  "checking",
  "starting",
  "waiting_active",
  "binding",
  "ready",
  "preview",
];

export const BIND_LABEL = "Đưa kịch bản vào phiên live";

export const CONNECT_PHASE_LABELS: Record<ConnectPhase, string> = {
  checking: "Kiểm tra điều kiện",
  starting: "Bắt đầu kết nối",
  waiting_active: "Chờ người dẫn AI sẵn sàng",
  binding: BIND_LABEL,
  ready: "Xác nhận phiên sẵn sàng",
  preview: "Xem thử hình avatar",
};

export const CONNECT_BUTTON_LABEL = "Kết nối avatar";
export const CONNECT_KEPT_NOTE = "Kịch bản của bạn vẫn được giữ, bạn không phải soạn lại.";
export const FACTS_CHANGED_MESSAGE =
  "Giá, khuyến mãi, thông tin hoặc danh sách sản phẩm đã đổi sau khi soạn kịch bản. Ở bước Nội dung, bấm “Cập nhật kịch bản” trong khung đỏ rồi duyệt lại.";
const FACTS_CHANGED_CODE = "merchant_facts_changed";
const SCRIPT_CODES = new Set(["script_missing", "script_not_approved"]);
const STARTED_STATUSES = ["preparing", "ready", "live", "paused"];
const READY_STATUSES = ["ready", "live", "paused"];
const MAX_POLL_BLIPS = 3;

export interface ConnectTiming {
  pollMs: number;
  activeAttempts: number; // wait for the avatar to come up
  bindAttempts: number; // wait for the server to bind the approved script
  readyAttempts: number; // wait for the stream to say ready
}

export const DEFAULT_CONNECT_TIMING: ConnectTiming = {
  pollMs: 2000,
  activeAttempts: 120, // up to 4 minutes
  bindAttempts: 30, // up to 60 seconds
  readyAttempts: 30, // up to 60 seconds
};

export type ConnectClient = Pick<
  LiventoApi,
  | "getStream"
  | "getAIRuntimePrepareCheck"
  | "createFacebookLiveBinding"
  | "transitionStream"
  | "getAIRuntimeSession"
  | "getMerchantPreparation"
  | "bindMerchantPreparation"
  | "mintAIRuntimeMediaSources"
>;

export interface ConnectHooks {
  onPhase?: (phase: ConnectPhase) => void;
  // False once the person moved to another workspace or session: stop quietly.
  isCurrent?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
  timing?: ConnectTiming;
  // The owner pressed "Đưa kịch bản vào phiên live": ask the server to bind the approved script instead of waiting for it.
  bindByHand?: boolean;
}

export type BlockedReason = "facts_changed" | "script" | "check_failed";
export type BlockedOutcome = {
  status: "blocked";
  reason: BlockedReason;
  message: string;
  checks: PrepareCheck[];
};

export type ConnectOutcome =
  | {
      status: "ready";
      stream: StreamSession;
      session: AIRuntimeSession;
      preparation: MerchantPreparation | null;
      binding: AIRuntimeScriptSetBindingResponse | null;
      mediaSources: AIRuntimeMediaSource[];
      previewError?: string;
    }
  // The read-only check said no: nothing was started.
  | BlockedOutcome
  // The avatar is active but the server did not bind the approved script in time: bind by hand.
  | { status: "bind_pending"; session: AIRuntimeSession }
  | { status: "cancelled" };

// What the screen gets back from the action: an outcome, a failure with the phase it stopped in, or
// "legacy" (a pre-migration session, started by the old flow).
export type ConnectResult =
  | ConnectOutcome
  | { status: "failed"; phase: ConnectPhase; message: string }
  | { status: "legacy" };

// What the connect step shows between and after runs. Rebuilt from a result, never patched by hand.
export interface ConnectView {
  phase: ConnectPhase | null;
  blocked: BlockedOutcome | null;
  failure: { phase: ConnectPhase; message: string } | null;
  bindPending: boolean;
  previewError: string | null;
}

export const IDLE_CONNECT_VIEW: ConnectView = {
  phase: null,
  blocked: null,
  failure: null,
  bindPending: false,
  previewError: null,
};

export function connectViewAfter(result: ConnectResult): ConnectView {
  switch (result.status) {
    case "blocked":
      return { ...IDLE_CONNECT_VIEW, blocked: result };
    case "failed":
      return {
        ...IDLE_CONNECT_VIEW,
        failure: { phase: result.phase, message: result.message },
      };
    case "bind_pending":
      return { ...IDLE_CONNECT_VIEW, bindPending: true };
    case "ready":
      return { ...IDLE_CONNECT_VIEW, previewError: result.previewError ?? null };
    default:
      return IDLE_CONNECT_VIEW;
  }
}

export class ConnectAvatarError extends Error {
  phase: ConnectPhase;
  constructor(phase: ConnectPhase, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ConnectAvatarError";
    this.phase = phase;
  }
}

class Cancelled extends Error {}

interface Context {
  client: ConnectClient;
  tenantID: string;
  sessionID: string;
  hooks: ConnectHooks;
  timing: ConnectTiming;
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const isNotFound = (error: unknown) => (error as { status?: number } | null)?.status === 404;
// A network blip or a server hiccup is tolerated while polling; a definite answer is not.
const isTransient = (error: unknown) => {
  const { status, code } = (error ?? {}) as { status?: number; code?: string };
  return code === "NETWORK_ERROR" || typeof status !== "number" || status >= 500 || status === 429;
};

export function blockedByChecks(checks: PrepareCheck[]): BlockedOutcome | null {
  const failing = checks.filter((check) => !check.ok);
  if (failing.length === 0) return null;
  const factsChanged = failing.some((check) => check.code === FACTS_CHANGED_CODE);
  const scriptMissing = failing.some((check) => SCRIPT_CODES.has(check.code ?? ""));
  const message = factsChanged
    ? FACTS_CHANGED_MESSAGE
    : failing
        .map((check) => check.message || `Chưa thể kết nối avatar (${check.code || check.id}).`)
        .join(" ");
  return {
    status: "blocked",
    reason: factsChanged ? "facts_changed" : scriptMissing ? "script" : "check_failed",
    message,
    checks: failing,
  };
}

const failureText = (reason: string | undefined, fallback: string) =>
  guidedErrorMessage(new Error(reason || fallback));

const stopped = (context: Context) => context.hooks.isCurrent?.() === false;

async function pause(context: Context) {
  await (context.hooks.sleep ?? wait)(context.timing.pollMs);
  if (stopped(context)) throw new Cancelled();
}

function enter(context: Context, phase: ConnectPhase) {
  if (stopped(context)) throw new Cancelled();
  context.hooks.onPhase?.(phase);
}

async function read<T>(phase: ConnectPhase, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new ConnectAvatarError(phase, guidedErrorMessage(error), { cause: error });
  }
}

function failedStream(stream: StreamSession, phase: ConnectPhase) {
  return new ConnectAvatarError(
    phase,
    failureText(stream.failure_reason, "Phiên đã lỗi trong lúc kết nối avatar."),
  );
}

async function startOnce({ client, tenantID, sessionID }: Context): Promise<StreamSession> {
  try {
    return await startGuidedPreparation(client, tenantID, sessionID);
  } catch (error) {
    // The answer can be lost after the server committed the start: look before deciding anything.
    const latest = await client.getStream(tenantID, sessionID).catch(() => null);
    if (latest && STARTED_STATUSES.includes(latest.status)) return latest;
    throw new ConnectAvatarError(
      "starting",
      latest
        ? guidedErrorMessage(error)
        : "Chưa xác nhận được phiên đã bắt đầu kết nối hay chưa. Hãy kiểm tra mạng rồi bấm lại; hệ thống sẽ không kết nối trùng.",
      { cause: error },
    );
  }
}

async function waitForActive(context: Context): Promise<AIRuntimeSession> {
  const { client, tenantID, sessionID, timing } = context;
  let blips = 0;
  for (let attempt = 0; attempt < timing.activeAttempts; attempt += 1) {
    if (attempt > 0) await pause(context);
    try {
      const session = await client.getAIRuntimeSession(tenantID, sessionID);
      blips = 0;
      if (session.status === "active") return session;
      if (session.status === "failed" || session.status === "stopped")
        throw new ConnectAvatarError(
          "waiting_active",
          failureText(session.last_error, "Người dẫn chưa thể bắt đầu chuẩn bị."),
        );
    } catch (error) {
      if (error instanceof ConnectAvatarError) throw error;
      if (isNotFound(error)) {
        // No runtime row yet; the stream may have failed instead of the avatar starting.
        const latest = await client.getStream(tenantID, sessionID).catch(() => null);
        if (latest?.status === "failed") throw failedStream(latest, "waiting_active");
      } else if (!isTransient(error) || (blips += 1) > MAX_POLL_BLIPS) {
        throw new ConnectAvatarError("waiting_active", guidedErrorMessage(error), { cause: error });
      }
    }
  }
  throw new ConnectAvatarError(
    "waiting_active",
    `Người dẫn AI vẫn đang được chuẩn bị, lâu hơn bình thường. ${CONNECT_KEPT_NOTE} Hãy bấm “${CONNECT_BUTTON_LABEL}” lần nữa để xem tiến độ.`,
  );
}

// The server binds the approved script by itself right after the avatar is active; its receipt is the
// binding written on the runtime session. Running out of time is not an error: the owner binds by hand.
async function waitForBinding(context: Context, active: AIRuntimeSession) {
  const { client, tenantID, sessionID, timing } = context;
  let preparation: MerchantPreparation | null = null;
  for (let attempt = 0; attempt < timing.bindAttempts; attempt += 1) {
    if (attempt > 0) await pause(context);
    try {
      preparation ??= await client.getMerchantPreparation(tenantID, sessionID);
      active = await client.getAIRuntimeSession(tenantID, sessionID);
    } catch {
      continue; // read again on the next turn
    }
    if (active.status === "failed" || active.status === "stopped")
      throw new ConnectAvatarError(
        "binding",
        failureText(active.last_error, "Người dẫn đã dừng trước khi gắn kịch bản."),
      );
    const binding = restoredPreparationBinding(active, preparation, sessionID);
    if (binding) return { session: active, preparation, binding };
  }
  return { session: active, preparation, binding: null };
}

async function waitForReady(context: Context): Promise<StreamSession> {
  const { client, tenantID, sessionID, timing } = context;
  let blips = 0;
  for (let attempt = 0; attempt < timing.readyAttempts; attempt += 1) {
    if (attempt > 0) await pause(context);
    try {
      const stream = await client.getStream(tenantID, sessionID);
      blips = 0;
      if (stream.status === "failed") throw failedStream(stream, "ready");
      if (READY_STATUSES.includes(stream.status)) return stream;
    } catch (error) {
      if (error instanceof ConnectAvatarError) throw error;
      if (!isTransient(error) || (blips += 1) > MAX_POLL_BLIPS)
        throw new ConnectAvatarError("ready", guidedErrorMessage(error), { cause: error });
    }
  }
  throw new ConnectAvatarError(
    "ready",
    `Phiên chưa được xác nhận sẵn sàng, lâu hơn bình thường. ${CONNECT_KEPT_NOTE} Hãy bấm “${CONNECT_BUTTON_LABEL}” lần nữa để kiểm tra lại.`,
  );
}

async function run(context: Context): Promise<ConnectOutcome> {
  const { client, tenantID, sessionID } = context;

  enter(context, "checking");
  let stream = await read("checking", () => client.getStream(tenantID, sessionID));
  if (stream.status === "draft" || stream.status === "scheduled") {
    const report = await read("checking", () =>
      client.getAIRuntimePrepareCheck(tenantID, sessionID),
    );
    const blocked: BlockedOutcome | null =
      blockedByChecks(report.checks) ??
      (report.ok
        ? null
        : {
            status: "blocked",
            reason: "check_failed",
            message: "Chưa thể kết nối avatar lúc này. Hãy thử lại sau ít phút.",
            checks: [],
          });
    if (blocked) return blocked;
    enter(context, "starting");
    stream = await startOnce(context);
  } else if (stream.status === "failed") {
    throw failedStream(stream, "checking");
  } else if (!STARTED_STATUSES.includes(stream.status)) {
    throw new ConnectAvatarError("checking", "Phiên đã kết thúc, không thể kết nối avatar.");
  }

  enter(context, "waiting_active");
  const active = await waitForActive(context);

  enter(context, "binding");
  if (context.hooks.bindByHand) {
    try {
      await client.bindMerchantPreparation(tenantID, sessionID);
    } catch (error) {
      if ((error as { code?: string } | null)?.code === "MERCHANT_FACTS_CHANGED")
        return {
          status: "blocked",
          reason: "facts_changed",
          message: FACTS_CHANGED_MESSAGE,
          checks: [],
        };
      throw new ConnectAvatarError("binding", guidedErrorMessage(error), { cause: error });
    }
  }
  const bound = await waitForBinding(context, active);
  if (!bound.binding) return { status: "bind_pending", session: bound.session };

  enter(context, "ready");
  stream = await waitForReady(context);

  enter(context, "preview");
  let mediaSources: AIRuntimeMediaSource[] = [];
  let previewError: string | undefined;
  try {
    mediaSources = (await client.mintAIRuntimeMediaSources(tenantID, sessionID)).sources;
  } catch (error) {
    // Not fatal: the session is ready; the preview button on the review step can mint it again.
    previewError = guidedErrorMessage(error);
  }
  return { status: "ready", stream, ...bound, mediaSources, previewError };
}

// One run per session at a time: a double click joins the run in flight instead of starting another.
const inFlight = new Map<string, Promise<ConnectOutcome>>();

export function connectAvatar(
  client: ConnectClient,
  tenantID: string,
  sessionID: string,
  hooks: ConnectHooks = {},
): Promise<ConnectOutcome> {
  const key = `${tenantID}:${sessionID}`;
  const running = inFlight.get(key);
  if (running) return running;
  const timing = hooks.timing ?? DEFAULT_CONNECT_TIMING;
  const started: Promise<ConnectOutcome> = run({ client, tenantID, sessionID, hooks, timing })
    .catch((error: unknown): ConnectOutcome => {
      if (error instanceof Cancelled) return { status: "cancelled" };
      throw error;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, started);
  return started;
}
