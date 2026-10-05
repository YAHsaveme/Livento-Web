import type React from "react";
import { api, ApiError } from "../../api";
import type {
  AIRuntimeCatalogPreparation,
  ExecutionCommand,
  ExecutionCommandResponse,
  AIRuntimeMediaSource,
  AIRuntimeRuntimeConfig,
  AIRuntimeSession,
  LiveAvatarHealth,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  MerchantPreparation,
  StreamSession,
} from "../../types";
import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import { catalogPreparationFromSession } from "./support";
import { addPending } from "../merchant-outcomes/pendingCommands";
import {
  CommandUnconfirmed,
  canRunCommand,
  createCommandIntents,
  isP0Execution,
  isRuntimeGone,
  isUnknownSendFailure,
  requireAppliedCommand,
  requireShownGeneration,
  shownExecutions,
} from "./executionOutcome";
import { DIRECT_INPUT_DISABLED_NOTICE } from "./directInput";
import { startGuidedPreparation, withGuidedErrors } from "./guidedSession";

// P0-FB-016: a fresh command_id per click; same-click retries replay it.
const commandIntents = createCommandIntents();

// Rescue command pinned to the generation the operator was shown (F3). Only
// `applied` is success; a rejected reason_code (incl. stale_generation)
// surfaces through runAction's error.
// P0-FB-021: with the Web flag on (decided from the command response itself, independent of capability reads), EVERY entry point registers the
// click's opaque command id as a pending pointer before the first request (so a reload can
// look it up in the durable audit), and an accepted / unknown result is reported as
// unconfirmed instead of success or failure. Callers must say explicitly (no default).
export interface SendCommandOptions {
  // The Web flag. Whether the slice is on is decided here from the shared execution store.
  flag: boolean;
  onOutcome?: (result: ExecutionCommandResponse) => void;
  onIssued?: (commandID: string) => void;
}

export async function sendExecutionCommand(
  tenantID: string,
  streamID: string,
  command: ExecutionCommand,
  shownGeneration: string | undefined | null,
  options: SendCommandOptions,
): Promise<ExecutionCommandResponse> {
  const generation = requireShownGeneration(shownGeneration);
  // Completed-vs-pending is decided from the COMMAND RESPONSE whenever the flag is on, never
  // from a (racy) capability read: only status=applied is done; accepted, an unknown/transport
  // result and anything else never show completion.
  const slice = options.flag;
  let issued = "";
  let result: ExecutionCommandResponse;
  try {
    result = await commandIntents.send(
      (commandID, requestedAt) =>
        api.requestAIRuntimeCommand(
          tenantID,
          streamID,
          command,
          commandID,
          requestedAt,
          generation,
        ),
      (id) => {
        issued = id;
        if (slice && typeof window !== "undefined")
          addPending(
            window.sessionStorage,
            { userID: api.userID, tenantID, sessionID: streamID, generation },
            { command_id: id, command },
          );
        options.onIssued?.(id);
      },
    );
  } catch (error) {
    // No answer is UNKNOWN, not "failed". A dead Runtime keeps its own fallback path.
    if (slice && issued && isUnknownSendFailure(error) && !isRuntimeGone(error))
      throw new CommandUnconfirmed("unknown", issued);
    throw error;
  }
  options.onOutcome?.(result);
  try {
    const applied = requireAppliedCommand(result);
    if (slice && result.outcome.status === "accepted")
      throw new CommandUnconfirmed("accepted", result.outcome.command_id);
    return applied;
  } catch (error) {
    if (result.outcome.reason_code === "stale_generation") {
      // Reload what is shown; the operator retries deliberately, never retargeted.
      void api
        .getAIRuntimeExecution(tenantID, streamID)
        .then((loaded) =>
          shownExecutions.remember(streamID, {
            generation: loaded.state.generation,
            capabilities: loaded.capabilities,
          }),
        )
        .catch(() => undefined);
    }
    throw error;
  }
}

interface RuntimeContext {
  upsertStream: (stream: StreamSession) => void;
  refreshProfessionalStudio: () => Promise<void>;
  runAction: <T>(
    key: string,
    label: string,
    action: () => Promise<T>,
    onSuccess?: (result: T) => void,
    options?: { fence?: boolean },
  ) => Promise<T | undefined>;
  activeTenantID: string;
  selectedStream: StreamSession;
  selectedAvatarID: string;
  // P0-FB-021: flag AND backend capability merchant.outcomes.v1 (D1).
  outcomesFlag: boolean;
  setRuntimeSession: React.Dispatch<React.SetStateAction<AIRuntimeSession | null>>;
  setRuntimeCatalog: React.Dispatch<React.SetStateAction<AIRuntimeCatalogPreparation | null>>;
  setMerchantPreparation: React.Dispatch<React.SetStateAction<MerchantPreparation | null>>;
  setMerchantPreparationBinding: React.Dispatch<
    React.SetStateAction<AIRuntimeScriptSetBindingResponse | null>
  >;
  setRuntimeMediaSources: React.Dispatch<React.SetStateAction<AIRuntimeMediaSource[]>>;
  liveAvatarHealth: LiveAvatarHealth | null;
  setLiveAvatarSession: React.Dispatch<React.SetStateAction<LiveAvatarSession | null>>;
  setLiveAvatarMediaToken: React.Dispatch<React.SetStateAction<LiveAvatarMediaToken | null>>;
}

export function createRuntimeActions(context: RuntimeContext) {
  const {
    upsertStream,
    refreshProfessionalStudio,
    runAction,
    activeTenantID,
    selectedStream,
    selectedAvatarID,
    outcomesFlag,
    setRuntimeSession,
    setRuntimeCatalog,
    setMerchantPreparation,
    setMerchantPreparationBinding,
    setRuntimeMediaSources,
    liveAvatarHealth,
    setLiveAvatarSession,
    setLiveAvatarMediaToken,
  } = context;
  function applyMerchantPreparation(preparation: MerchantPreparation) {
    setMerchantPreparation(preparation);
    setMerchantPreparationBinding(null);
  }
  async function startAIRuntime() {
    const prepared = await runAction(
      "ai-runtime-start",
      "Bắt đầu chuẩn bị",
      () =>
        withGuidedErrors(async () => {
          let current: StreamSession;
          try {
            current = await startGuidedPreparation(api, activeTenantID, selectedStream.id);
          } catch (error) {
            // A lost response can follow a committed start. Reconcile the status
            // so the editor will not attempt a draft-only save on the next retry.
            await api
              .getStream(activeTenantID, selectedStream.id)
              .then(upsertStream)
              .catch(() => {});
            throw error;
          }
          upsertStream(current);
          const readiness = await api.getStreamReadiness(activeTenantID, current.id);
          if (readiness.preparation_mode !== "legacy") {
            // FIND-1 owns start/adoption for P0. Retrying the UI only polls the
            // existing generation and cannot create a second Runtime session.
            for (let attempt = 0; attempt < 16; attempt += 1) {
              try {
                const session = await api.getAIRuntimeSession(activeTenantID, current.id);
                if (session.status === "active") return { session, media_sources: [] };
                if (session.status === "failed" || session.status === "stopped")
                  throw new Error(session.last_error || "KOL chưa thể bắt đầu chuẩn bị.");
              } catch (error) {
                if (!(error instanceof ApiError && error.status === 404)) throw error;
              }
              await new Promise((resolve) => window.setTimeout(resolve, 750));
            }
            throw new Error(
              "Phiên đang chuẩn bị; máy chủ chưa xác nhận KOL hoạt động. Hãy đồng bộ lại.",
            );
          }
          const result = await api.startAIRuntimeSession(activeTenantID, selectedStream.id, {
            avatar_id: selectedAvatarID || undefined,
            is_sandbox: selectedStream.status !== "live",
          });
          const runtimeConfig = selectedStream.metadata?.ai_runtime_config;
          try {
            if (
              runtimeConfig &&
              typeof runtimeConfig === "object" &&
              !Array.isArray(runtimeConfig)
            ) {
              await api.applyAIRuntimeConfig(
                activeTenantID,
                selectedStream.id,
                runtimeConfig as AIRuntimeRuntimeConfig,
              );
            }
            return result;
          } catch (error) {
            await api.stopAIRuntime(activeTenantID, selectedStream.id).catch(() => undefined);
            throw error;
          }
        }),
      (result) => {
        setRuntimeSession(result.session);
        setRuntimeCatalog(catalogPreparationFromSession(result.session));
        setRuntimeMediaSources(result.media_sources || []);
      },
    );
    // A successful refresh must not overwrite a preparation error with a
    // misleading success toast.
    if (prepared) await refreshProfessionalStudio();
  }

  const shownGeneration = () => shownExecutions.get(selectedStream.id)?.generation;

  // Server signals only. No readiness request off Facebook; if readiness cannot be
  // read, fall back to the session marker (the API still refuses legacy calls on
  // rescue-marked sessions with 409, so a wrong fallback fails safe).
  async function isP0(sessionMetadata: Record<string, unknown> | undefined) {
    if (selectedStream.platform !== "facebook") return false;
    const mode = await api
      .getStreamReadiness(activeTenantID, selectedStream.id)
      .then((readiness) => readiness.preparation_mode)
      .catch(() => undefined);
    return isP0Execution(selectedStream.platform, sessionMetadata, mode);
  }

  // The execution command is used only when the Runtime advertises it.
  const canSend = (command: ExecutionCommand) =>
    canRunCommand(shownExecutions.get(selectedStream.id)?.capabilities, command);

  async function stopAIRuntime() {
    await runAction(
      "ai-runtime-stop",
      "Dừng KOL AI",
      async () => {
        const session = await api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        // End is valid only once on air; before live use the pre-live runtime stop.
        // Server signals only: readiness.preparation_mode and the runtime session marker.
        const onAir = selectedStream.status === "live" || selectedStream.status === "paused";
        if (onAir && (await isP0(session.metadata)) && canSend("end")) {
          await sendExecutionCommand(activeTenantID, selectedStream.id, "end", shownGeneration(), {
            flag: outcomesFlag,
          });
          return api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        }
        return api.stopAIRuntime(activeTenantID, selectedStream.id);
      },
      (session) => {
        setRuntimeSession(session);
        setRuntimeMediaSources([]);
      },
      { fence: outcomesFlag },
    );
  }

  async function interruptAIRuntime() {
    await runAction(
      "ai-runtime-interrupt",
      "Ngắt lời KOL AI",
      async () => {
        const runtimeSession = await api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        if ((await isP0(runtimeSession.metadata)) && canSend("interrupt")) {
          return sendExecutionCommand(
            activeTenantID,
            selectedStream.id,
            "interrupt",
            shownGeneration(),
            { flag: outcomesFlag },
          );
        }
        return api.interruptAIRuntime(activeTenantID, selectedStream.id);
      },
      undefined,
      { fence: outcomesFlag },
    );
  }

  const rescueLabels: Record<ExecutionCommand, string> = {
    hold: "Tạm giữ KOL AI",
    resume: "Tiếp tục KOL AI",
    interrupt: "Ngắt lời KOL AI",
    end: "Kết thúc phiên AI ngay",
    emergency_end: "Dừng khẩn cấp KOL AI",
  };

  // P0 rescue controls (Command Center). Never touches business pause/stop.
  async function runRescueCommand(
    command: ExecutionCommand,
    expectedGeneration: string | undefined,
    onOutcome?: (result: ExecutionCommandResponse) => void,
    onIssued?: (commandID: string) => void,
  ) {
    return runAction(
      `ai-runtime-${command}`,
      rescueLabels[command],
      () =>
        sendExecutionCommand(activeTenantID, selectedStream.id, command, expectedGeneration, {
          flag: outcomesFlag,
          onOutcome,
          onIssued,
        }),
      undefined,
      { fence: outcomesFlag },
    );
  }

  async function sayWithAIRuntime(text: string) {
    // P0 is selected from server data only; no say request is sent for it.
    // A failed session read falls back to readiness alone; the API refuses P0 say anyway.
    const session = await api
      .getAIRuntimeSession(activeTenantID, selectedStream.id)
      .catch(() => null);
    if (await isP0(session?.metadata)) {
      await runAction("ai-runtime-say", "Gửi lời dẫn cho KOL AI", async () => {
        throw new Error(DIRECT_INPUT_DISABLED_NOTICE);
      });
      return;
    }
    await runAction("ai-runtime-say", "Gửi lời dẫn cho KOL AI", () =>
      api.sayWithAIRuntime(activeTenantID, selectedStream.id, text),
    );
  }

  async function prepareAIRuntimeCatalog() {
    await runAction(
      "merchant-preparation-create",
      "Chuẩn bị dữ kiện sản phẩm để rà soát",
      () => api.createMerchantPreparation(activeTenantID, selectedStream.id),
      applyMerchantPreparation,
    );
  }

  async function createMerchantPreparation() {
    await runAction(
      "merchant-preparation-create",
      "Chuẩn bị dữ kiện sản phẩm để rà soát",
      () => api.createMerchantPreparation(activeTenantID, selectedStream.id),
      applyMerchantPreparation,
    );
  }

  async function saveMerchantPreparationDrafts(
    drafts: Array<{ product_id: string; display_text: string; spoken_text?: string }>,
  ) {
    await runAction(
      "merchant-preparation-drafts",
      "Lưu bản thảo kịch bản để rà soát",
      () => api.saveMerchantPreparationDrafts(activeTenantID, selectedStream.id, drafts),
      applyMerchantPreparation,
    );
  }

  async function submitMerchantPreparation(productIDs: string[]) {
    await runAction(
      "merchant-preparation-review",
      "Kiểm tra kịch bản theo dữ kiện đã duyệt",
      () => api.submitMerchantPreparation(activeTenantID, selectedStream.id, productIDs),
      applyMerchantPreparation,
    );
  }

  async function approveMerchantPreparation(
    productIDs: string[],
    versionIDs: Record<string, string>,
  ) {
    await runAction(
      "merchant-preparation-approve",
      "Phê duyệt kịch bản đã kiểm tra",
      () =>
        api.approveMerchantPreparation(activeTenantID, selectedStream.id, productIDs, versionIDs),
      applyMerchantPreparation,
    );
  }

  async function bindMerchantPreparation() {
    // A failed/stale bind attempt must not leave a prior receipt looking ready.
    setMerchantPreparationBinding(null);
    await runAction(
      "merchant-preparation-bind",
      "Gắn đúng kịch bản đã phê duyệt vào phiên phát",
      () => api.bindMerchantPreparation(activeTenantID, selectedStream.id),
      setMerchantPreparationBinding,
    );
  }

  async function openAIRuntimePreview() {
    await runAction(
      "ai-runtime-preview",
      "Mở màn hình KOL AI",
      () => api.mintAIRuntimeMediaSources(activeTenantID, selectedStream.id),
      (result) => setRuntimeMediaSources(result.sources),
    );
  }

  async function startLiveAvatar() {
    await runAction(
      "live-avatar-start",
      liveAvatarHealth?.sandbox_default
        ? "Bắt đầu avatar tương tác dùng thử"
        : "Bắt đầu avatar tương tác",
      () =>
        api.startLiveAvatarSession(activeTenantID, selectedStream.id, {
          is_sandbox: liveAvatarHealth?.sandbox_default ?? true,
          quality: "high",
          encoding: "H264",
        }),
      (result) => {
        setLiveAvatarSession(result.session);
        setLiveAvatarMediaToken(result.media || null);
      },
    );
  }

  async function stopLiveAvatar() {
    await runAction(
      "live-avatar-stop",
      "Dừng LiveAvatar",
      () => api.stopLiveAvatar(activeTenantID, selectedStream.id),
      (session) => {
        setLiveAvatarSession(session);
        setLiveAvatarMediaToken(null);
      },
    );
  }

  async function openLiveAvatarPreview() {
    await runAction(
      "live-avatar-preview",
      "Mở màn hình avatar tương tác",
      () => api.getLiveAvatarMedia(activeTenantID, selectedStream.id),
      setLiveAvatarMediaToken,
    );
  }
  return {
    startAIRuntime,
    stopAIRuntime,
    interruptAIRuntime,
    runRescueCommand,
    sayWithAIRuntime,
    prepareAIRuntimeCatalog,
    createMerchantPreparation,
    saveMerchantPreparationDrafts,
    submitMerchantPreparation,
    approveMerchantPreparation,
    bindMerchantPreparation,
    openAIRuntimePreview,
    startLiveAvatar,
    stopLiveAvatar,
    openLiveAvatarPreview,
  };
}
