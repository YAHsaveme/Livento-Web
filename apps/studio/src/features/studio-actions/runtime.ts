import type React from "react";

import { partRepairKey, finishPartRepair } from "./pendingPartRepair";
import { partErrorCode, partRepairMessage, partWorkflowFailure } from "./partRepairMessages";
import { saveScriptDrafts } from "./draftSave";
import { carriedDrafts } from "./merchantScriptDraft";
import { writeScriptDraft } from "./scriptDraftStorage";
import { splitParts } from "./scriptParts";
import type { ActionFx, RunActionOptions } from "./runAction";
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
  MerchantDraftInput,
  MerchantPreparation,
  PartNeedsIntent,
  PartFailed,
  ScriptGeneration,
  StreamSession,
} from "../../types";
import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import { receiptForSession } from "./merchantPreparationReadiness";
import { catalogPreparationFromSession } from "./support";
import { addPending } from "../merchant-outcomes/pendingCommands";
import {
  CommandUnconfirmed,
  EXECUTION_ALIVE_MESSAGE,
  canRunCommand,
  correlates,
  createCommandIntents,
  isP0Execution,
  isRuntimeGone,
  isUnknownSendFailure,
  isUseExecutionCommand,
  outcomesLiveFor,
  requireAppliedCommand,
  captureTargetGeneration,
  requireShownGeneration,
  resolveCommandTarget,
  shownExecutions,
} from "./executionOutcome";
import { DIRECT_INPUT_DISABLED_NOTICE } from "./directInput";
import { startGuidedPreparation, withGuidedErrors } from "./guidedSession";
import {
  BIND_LABEL,
  CONNECT_BUTTON_LABEL,
  ConnectAvatarError,
  connectAvatar as runConnectAvatar,
  type ConnectPhase,
  type ConnectResult,
} from "./connectAvatar";
import { parallelSessionWarning, type PageNames } from "../session-list/model";

// Bounded refresh of the shown execution state before an on-air stop. A failed read invalidates the
// cache so a stale capability can never route a command. Every on-air stop button (Kết thúc and
// Dừng KOL AI) goes through it, so both choose the controlled End command the same way.
export async function refreshExecutionState(tenantID: string, streamID: string): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // A hung Runtime must not hold Stop for the full API timeout: 4s per try.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const loaded = await Promise.race([
        api.getAIRuntimeExecution(tenantID, streamID),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), 4000);
        }),
      ]).finally(() => clearTimeout(timer));
      shownExecutions.observe(tenantID, streamID, loaded);
      return;
    } catch {
      shownExecutions.forget(streamID);
      if (attempt < 1) await new Promise((done) => setTimeout(done, 250));
    }
  }
}

// P0-FB-016: a fresh command_id per click; same-click retries replay it.
const commandIntents = createCommandIntents();

// Rescue command pinned to the generation the operator was shown (F3). Only
// `applied` is success; a rejected reason_code (incl. stale_generation)
// surfaces through runAction's error.
// P0-FB-021, two separate gates (record this in the PR as a deviation for Anh):
//  - COMPLETION TRUTH (flag only): a command is never reported as completed unless a
//    correlated applied response arrived. accepted, an unknown/transport result, or a response
//    for another command/workspace/session/generation is "unconfirmed", not success.
//  - NEW BEHAVIOR (flag AND confirmed backend capability, D1): persisting the opaque pending
//    pointer for reload recovery. Without the capability nothing is stored.
export interface SendCommandOptions {
  // The Web flag.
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
  const truth = options.flag;
  const persist = outcomesLiveFor(options.flag, shownExecutions, tenantID, streamID);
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
        if (persist && typeof window !== "undefined")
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
    if (truth && issued && isUnknownSendFailure(error) && !isRuntimeGone(error))
      throw new CommandUnconfirmed("unknown", issued);
    throw error;
  }
  if (
    truth &&
    !correlates(result, { tenantID, sessionID: streamID, generation, command, commandID: issued })
  )
    throw new CommandUnconfirmed("uncorrelated", issued);
  options.onOutcome?.(result);
  try {
    const applied = requireAppliedCommand(result);
    if (truth && result.outcome.status === "accepted")
      throw new CommandUnconfirmed("accepted", result.outcome.command_id);
    return applied;
  } catch (error) {
    if (result.outcome.reason_code === "stale_generation") {
      // Reload what is shown; the operator retries deliberately, never retargeted.
      void api
        .getAIRuntimeExecution(tenantID, streamID)
        .then((loaded) => shownExecutions.observe(tenantID, streamID, loaded))
        .catch(() => undefined);
    }
    throw error;
  }
}

interface RuntimeContext {
  upsertStream: (stream: StreamSession) => void;
  refreshProfessionalStudio: () => Promise<void>;
  runAction: (<T>(
    key: string,
    label: string,
    action: (fx: ActionFx) => Promise<T>,
    onSuccess?: (result: T, fx: ActionFx) => void,
    options?: RunActionOptions,
  ) => Promise<T | undefined>) & {
    capture?: () => { scope: string; generation: string; current?: () => boolean };
    begin?: (key: string) => number;
  };
  activeTenantID: string;
  selectedStream: StreamSession;
  selectedAvatarID: string;
  streams?: StreamSession[];
  pageNames?: PageNames;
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

// Module level: the actions are rebuilt on every render, the stop request must outlive that.
// Per session: stopping one session's generation must not affect another's.
const scriptCancelRequested = new Set<string>();
const scriptKey = (tenantID: string, sessionID: string) => `${tenantID}:${sessionID}`;
const SCRIPT_POLL_MS = 2000;
const SCRIPT_POLL_ATTEMPTS = 450; // up to 15 minutes
const PREPARATION_POLL_MS = 2000;
const PREPARATION_POLL_ATTEMPTS = 120; // up to 4 minutes

export function createRuntimeActions(context: RuntimeContext) {
  const {
    upsertStream,
    refreshProfessionalStudio,
    runAction,
    activeTenantID,
    selectedStream,
    selectedAvatarID,
    streams = [],
    pageNames = {},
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
    // Warn, never block: a second live runs in parallel and shares the minutes of the workspace.
    const warning = parallelSessionWarning(
      streams,
      pageNames,
      "Chuẩn bị phiên này",
      selectedStream.id,
    );
    if (warning && !window.confirm(warning)) return;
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
            // Preparing the KOL AI (avatar session, voice, media) takes a minute or two, not seconds.
            for (let attempt = 0; attempt < PREPARATION_POLL_ATTEMPTS; attempt += 1) {
              try {
                const session = await api.getAIRuntimeSession(activeTenantID, current.id);
                if (session.status === "active") return { session, media_sources: [] };
                if (session.status === "failed" || session.status === "stopped")
                  throw new Error(session.last_error || "Người dẫn chưa thể bắt đầu chuẩn bị.");
              } catch (error) {
                if (!(error instanceof ApiError && error.status === 404)) throw error;
              }
              await new Promise((resolve) => window.setTimeout(resolve, PREPARATION_POLL_MS));
            }
            throw new Error(
              "Người dẫn AI vẫn đang được chuẩn bị, lâu hơn bình thường. Bạn chưa phải làm lại từ đầu: hãy đợi thêm ít phút rồi bấm “Bắt đầu chuẩn bị” một lần nữa để xem tiến độ.",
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

  // Script-first "Kết nối avatar": read-only pre-check, start, wait for the avatar, the server binds the
  // approved script, ready, preview. The screen follows the phases through onPhase and gets back what
  // happened (blocked by a check, a failure and its phase, or done). A pre-migration (legacy) session
  // keeps the old start above.
  async function connectAvatar(
    onPhase: (phase: ConnectPhase) => void,
    options: { bindByHand?: boolean } = {},
  ): Promise<ConnectResult> {
    const mode = await api
      .getStreamReadiness(activeTenantID, selectedStream.id)
      .then((readiness) => readiness.preparation_mode)
      .catch(() => undefined);
    if (mode === "legacy") {
      await startAIRuntime();
      return { status: "legacy" };
    }
    // Warn, never block: a second live runs in parallel and shares the minutes of the workspace.
    const warning = parallelSessionWarning(
      streams,
      pageNames,
      "Chuẩn bị phiên này",
      selectedStream.id,
    );
    if (warning && !window.confirm(warning)) return { status: "cancelled" };
    // Set inside the action: a blocked or failed run still has to tell the screen why.
    const stopped: { result?: ConnectResult } = {};
    const done = await runAction(
      "ai-runtime-start",
      CONNECT_BUTTON_LABEL,
      async (fx) => {
        try {
          const outcome = await runConnectAvatar(api, activeTenantID, selectedStream.id, {
            onPhase,
            isCurrent: fx.current,
            bindByHand: options.bindByHand,
          });
          if (outcome.status === "blocked") {
            stopped.result = outcome;
            throw new Error(outcome.message);
          }
          if (outcome.status === "bind_pending") {
            stopped.result = outcome;
            throw new Error(
              `Kịch bản chưa tự vào phiên. Bấm “${BIND_LABEL}” để dùng kịch bản đã duyệt.`,
            );
          }
          return outcome;
        } catch (error) {
          if (error instanceof ConnectAvatarError) {
            stopped.result = { status: "failed", phase: error.phase, message: error.message };
            // A lost answer can follow a committed start: show the status the server really has.
            if (fx.current())
              await api
                .getStream(activeTenantID, selectedStream.id)
                .then(upsertStream)
                .catch(() => {});
          }
          throw error;
        }
      },
      (outcome) => {
        if (outcome.status !== "ready") return;
        upsertStream(outcome.stream);
        setRuntimeSession(outcome.session);
        setRuntimeCatalog(catalogPreparationFromSession(outcome.session));
        setRuntimeMediaSources(outcome.mediaSources);
        if (outcome.preparation) setMerchantPreparation(outcome.preparation);
        setMerchantPreparationBinding(outcome.binding);
      },
    );
    if (done?.status === "ready") await refreshProfessionalStudio();
    return done ?? stopped.result ?? { status: "cancelled" };
  }

  const shownGeneration = () => shownExecutions.get(selectedStream.id)?.generation;
  // Execution commands are fenced to the context they were ISSUED in (workspace+session, and the
  // generation they are pinned to) when the slice is live (flag AND confirmed capability).
  // Evaluated synchronously at the click, before any await.
  const fenceFor = (generation: string | undefined): RunActionOptions => ({
    fence: outcomesFlag,
    scope: `${activeTenantID}|${selectedStream.id}`,
    generation,
  });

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

  // The command's TARGET generation is the one the merchant SAW at the click (last confirmed for
  // this session, surviving read outages), captured synchronously before any await. After
  // discovery it is only compared (resolveTargetGeneration): moved => no POST; unknown => no POST.
  const issueTarget = () => ({
    generation: captureTargetGeneration(shownExecutions, selectedStream.id),
  });
  const resolveTarget = (target: { generation: string }): string | undefined =>
    resolveCommandTarget(outcomesFlag, shownExecutions, selectedStream.id, target.generation);

  async function stopAIRuntime() {
    const target = issueTarget();
    await runAction(
      "ai-runtime-stop",
      "Dừng người dẫn AI",
      async () => {
        const session = await api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        // End is valid only once on air; before live use the pre-live runtime stop.
        // Server signals only: readiness.preparation_mode and the runtime session marker.
        const onAir = selectedStream.status === "live" || selectedStream.status === "paused";
        const p0OnAir = onAir && (await isP0(session.metadata));
        // Same discovery as "Kết thúc": without it the capability may not be loaded yet and the
        // click would fall to the pre-live stop, which the server refuses while the AI is live.
        if (p0OnAir) await refreshExecutionState(activeTenantID, selectedStream.id);
        if (p0OnAir && canSend("end")) {
          await sendExecutionCommand(
            activeTenantID,
            selectedStream.id,
            "end",
            resolveTarget(target),
            {
              flag: outcomesFlag,
            },
          );
          return api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        }
        return api.stopAIRuntime(activeTenantID, selectedStream.id).catch((error) => {
          if (isUseExecutionCommand(error)) throw new Error(EXECUTION_ALIVE_MESSAGE);
          throw error;
        });
      },
      (session) => {
        setRuntimeSession(session);
        setRuntimeMediaSources([]);
      },
      fenceFor(target.generation || undefined),
    );
  }

  async function interruptAIRuntime() {
    const target = issueTarget();
    await runAction(
      "ai-runtime-interrupt",
      "Ngắt lời người dẫn AI",
      async () => {
        const runtimeSession = await api.getAIRuntimeSession(activeTenantID, selectedStream.id);
        if ((await isP0(runtimeSession.metadata)) && canSend("interrupt")) {
          return sendExecutionCommand(
            activeTenantID,
            selectedStream.id,
            "interrupt",
            resolveTarget(target),
            { flag: outcomesFlag },
          );
        }
        return api.interruptAIRuntime(activeTenantID, selectedStream.id);
      },
      undefined,
      fenceFor(target.generation || undefined),
    );
  }

  const rescueLabels: Record<ExecutionCommand, string> = {
    hold: "Tạm giữ người dẫn AI",
    resume: "Tiếp tục người dẫn AI",
    interrupt: "Ngắt lời người dẫn AI",
    end: "Kết thúc phiên AI ngay",
    emergency_end: "Dừng khẩn cấp người dẫn AI",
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
      fenceFor(expectedGeneration),
    );
  }

  // Tells the AI to open the live with the approved script. Facebook P0 never speaks on its own:
  // the server waits for this owner command, pinned to the execution Studio is showing.
  async function startAIRuntimeOpening(): Promise<boolean> {
    const result = await runAction(
      "ai-runtime-start-opening",
      "Bắt đầu nói (Người dẫn AI mở lời)",
      async () => {
        const seen = captureTargetGeneration(shownExecutions, selectedStream.id); // what the owner sees, captured at the click
        const loaded = await api.getAIRuntimeExecution(activeTenantID, selectedStream.id);
        if (seen && seen !== loaded.state.generation) {
          shownExecutions.observe(activeTenantID, selectedStream.id, loaded);
          throw new Error(
            "Phiên người dẫn AI đã đổi so với màn hình đang xem. Hãy kiểm tra lại rồi thử lần nữa.",
          );
        }
        let response;
        try {
          response = await api.startAIRuntimeOpening(activeTenantID, selectedStream.id, {
            tenant_id: loaded.state.tenant_id,
            business_session_id: loaded.state.business_session_id,
            runtime_session_id: loaded.state.runtime_session_id,
            generation: loaded.state.generation,
          });
        } catch (error) {
          // No answer is UNKNOWN, not "failed": the start may have been committed.
          if (isUnknownSendFailure(error) && !isRuntimeGone(error))
            throw new CommandUnconfirmed("unknown", "");
          throw error;
        }
        if (response.outcome.status === "rejected")
          throw new Error(
            `Máy chủ chưa cho người dẫn AI mở lời (${response.outcome.reason_code || "bị từ chối"}).`,
          );
        // "accepted" means queued, not yet speaking: never reported as done.
        if (response.outcome.status !== "applied")
          throw new CommandUnconfirmed("accepted", response.outcome.command_id);
        return response;
      },
    );
    return result !== undefined;
  }

  async function sayWithAIRuntime(text: string) {
    // P0 is selected from server data only; no say request is sent for it.
    // A failed session read falls back to readiness alone; the API refuses P0 say anyway.
    const session = await api
      .getAIRuntimeSession(activeTenantID, selectedStream.id)
      .catch(() => null);
    if (await isP0(session?.metadata)) {
      await runAction("ai-runtime-say", "Gửi lời dẫn cho người dẫn AI", async () => {
        throw new Error(DIRECT_INPUT_DISABLED_NOTICE);
      });
      return;
    }
    await runAction("ai-runtime-say", "Gửi lời dẫn cho người dẫn AI", () =>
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

  // keepDrafts: start a fresh preparation on the current prices and products but put the saved text
  // back, so a price change after approval is not a dead end. Every product must be approved again.
  async function createMerchantPreparation(keepDrafts = false) {
    const tenantID = activeTenantID,
      sessionID = selectedStream.id,
      storageTenantID = selectedStream.tenant_id; // the review screen keys its drafts on the stream's tenant
    await runAction(
      "merchant-preparation-create",
      keepDrafts ? "Cập nhật kịch bản" : "Chuẩn bị dữ kiện sản phẩm để rà soát",
      async (fx) => {
        const previous = keepDrafts ? await api.getMerchantPreparation(tenantID, sessionID) : null;
        const created = await api.createMerchantPreparation(tenantID, sessionID);
        const drafts = previous ? carriedDrafts(previous, created) : [];
        if (drafts.length === 0) return created;
        try {
          return await api.saveMerchantPreparationDrafts(tenantID, sessionID, drafts);
        } catch {
          // The old text now lives only here: park it as unsaved drafts of the new set (same key the
          // review screen restores from), so the owner sees it and can save it instead of losing it.
          for (const draft of drafts)
            writeScriptDraft(
              `${storageTenantID}:${sessionID}:${created.id}`,
              draft.product_id,
              "",
              splitParts(draft.display_text),
            );
          if (fx.current()) applyMerchantPreparation(created);
          throw new Error(
            "Đã lấy thông tin sản phẩm mới. Nội dung cũ đang hiện lại nhưng chưa lưu, hãy bấm “Lưu bản nháp”.",
          );
        }
      },
      applyMerchantPreparation,
    );
  }

  // A quiet step change refreshes the script already on screen. The explicit stale-review reload
  // can adopt a replacement set. The binding is checked against the script before it counts as ready.
  async function reloadMerchantPreparation(mode?: "review") {
    const issued = runAction.capture?.();
    try {
      const fresh = await api.getMerchantPreparation(activeTenantID, selectedStream.id);
      if (issued?.current?.() === false) return false;
      if (mode === "review") setMerchantPreparation(fresh);
      else setMerchantPreparation((current) => (current?.id === fresh?.id ? fresh : current));
      return true;
    } catch {
      return false;
    }
  }

  async function saveMerchantPreparationDrafts(drafts: MerchantDraftInput[]): Promise<boolean> {
    // Structured save is off until the API ships it; then each product is saved on its own.
    const structured = import.meta.env.VITE_LIVENTO_STRUCTURED_SCRIPT_SAVE === "true";
    const saved = await runAction(
      "merchant-preparation-drafts",
      "Lưu bản thảo kịch bản để rà soát",
      async (fx) =>
        saveScriptDrafts(
          api,
          activeTenantID,
          selectedStream.id,
          drafts,
          structured,
          undefined,
          (done) => {
            if (fx.current()) applyMerchantPreparation(done);
          },
        ),
      applyMerchantPreparation,
    );
    return saved !== undefined;
  }

  // Follows a running generation until it ends, then loads the finished parts into the screen (only
  // if the person is still on the same workspace and session) and reports how it ended.
  async function followGeneration(
    tenantID: string,
    sessionID: string,
    first: ScriptGeneration,
    onProgress: (generation: ScriptGeneration) => void,
    fx: ActionFx,
  ): Promise<ScriptGeneration> {
    let generation = first;
    if (!fx.current()) return generation;
    onProgress(generation);
    for (let attempt = 0; generation.status === "running"; attempt += 1) {
      if (!fx.current()) return generation;
      if (attempt >= SCRIPT_POLL_ATTEMPTS)
        throw new Error("AI vẫn đang soạn, bấm “Kiểm tra lại” để xem.");
      await new Promise((resolve) => window.setTimeout(resolve, SCRIPT_POLL_MS));
      generation = await api.getMerchantScriptGeneration(tenantID, sessionID);
      if (!fx.current()) return generation;
      onProgress(generation);
    }
    const preparation = await api.getMerchantPreparation(tenantID, sessionID);
    if (fx.current()) applyMerchantPreparation(preparation);
    if (scriptCancelRequested.has(scriptKey(tenantID, sessionID)))
      throw new Error("Bạn đã dừng việc soạn. Phần nào đã soạn xong vẫn nằm trong kịch bản.");
    if (generation.status !== "succeeded") {
      const failed = generation.products.filter((item) => item.state === "failed");
      throw new Error(
        failed.length > 0
          ? `Chưa hoàn thành ${failed.length} sản phẩm${failed[0].message ? `: ${failed[0].message}` : ""}. Các phần đã tạo vẫn được giữ. Bạn có thể dùng “Tạo lại phần này” cho phần cần sửa nếu còn lượt.`
          : "AI chưa soạn xong kịch bản. Bạn bấm “AI soạn kịch bản” lại hoặc tự viết.",
      );
    }
    return generation;
  }

  // "AI soạn kịch bản": makes sure the preparation exists, starts generation and follows it until it
  // ends. Progress is reported to the caller.
  async function generateMerchantScript(
    hasPreparation: boolean,
    onProgress: (generation: ScriptGeneration) => void,
  ): Promise<boolean> {
    const tenantID = activeTenantID;
    const sessionID = selectedStream.id;
    scriptCancelRequested.delete(scriptKey(tenantID, sessionID));
    const done = await runAction(
      "merchant-script-generate",
      "AI soạn kịch bản",
      async (fx) => {
        const existing = await api
          .getMerchantScriptGeneration(tenantID, sessionID)
          .catch((error) => {
            if (error instanceof ApiError && error.status === 404) return null;
            throw error;
          });
        if (!fx.current()) return;
        if (existing?.status === "running")
          return followGeneration(tenantID, sessionID, existing, onProgress, fx);
        if (!hasPreparation) {
          const created = await api.createMerchantPreparation(tenantID, sessionID);
          if (fx.current()) applyMerchantPreparation(created);
        }
        const started = await api.startMerchantScriptGeneration(tenantID, sessionID);
        return followGeneration(tenantID, sessionID, started, onProgress, fx);
      },
      undefined,
      { fence: true, scope: runAction.capture?.().scope },
    );
    return done !== undefined;
  }

  async function regenerateMerchantPart(
    productID: string,
    segmentIndex: number,
    versionID: string,
    intent?: "recap" | "intro",
    partID?: string,
  ): Promise<MerchantPreparation | PartNeedsIntent | PartFailed | null> {
    const tenantID = activeTenantID,
      sessionID = selectedStream.id;
    const scope = [
      api.userID || "anonymous",
      tenantID,
      sessionID,
      productID,
      segmentIndex,
      versionID,
      ...(intent ? [intent] : []),
    ];
    // The reason shown beside the part; the toast carries the same text.
    let failure = "";
    let limitReached = false;
    const fail = (message: string): never => {
      failure = message;
      throw new Error(message);
    };
    const done = await runAction(
      "merchant-part-regenerate",
      "AI soạn lại phần này",
      async (fx) => {
        const requestKey = partRepairKey(scope);
        let started: { workflow_id: string };
        try {
          started = await api.regenerateMerchantPart(
            tenantID,
            sessionID,
            productID,
            segmentIndex,
            versionID,
            requestKey,
            intent,
            partID,
          );
        } catch (error) {
          const code = partErrorCode(
            error instanceof ApiError ? error.code : undefined,
            error instanceof Error ? error.message : undefined,
          );
          if (code === "part_brief_unavailable") {
            finishPartRepair(scope, requestKey);
            return { needs_intent: true } as const;
          }
          if (
            error instanceof ApiError &&
            (code === "part_facts_changed" || code !== (error.code || "").toLowerCase())
          ) {
            finishPartRepair(scope, requestKey);
            if (code === "part_failure_limit") limitReached = true;
            fail(partRepairMessage(code, error.message));
          }
          throw error;
        }
        if (!started.workflow_id)
          fail("Máy chủ chưa trả mã tiến trình soạn. Phần cũ vẫn được giữ.");
        for (let attempt = 0; attempt < 120; attempt++) {
          if (!fx.current()) return null;
          const status = await api.getMerchantPartWorkflow(
            tenantID,
            sessionID,
            productID,
            started.workflow_id,
          );
          if (!fx.current()) return null;
          if (status.status === "failed" || status.status === "cancelled") {
            finishPartRepair(scope, requestKey);
            // An older part with no saved purpose: the screen asks the owner instead of showing an error.
            if (partErrorCode(status.error_code) === "part_brief_unavailable")
              return { needs_intent: true } as const;
            fail(partWorkflowFailure(status));
          }
          if (status.status === "completed") {
            const preparation = await api.getMerchantPreparation(tenantID, sessionID);
            finishPartRepair(scope, requestKey);
            if (fx.current()) applyMerchantPreparation(preparation);
            return fx.current() ? preparation : null;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 1000));
        }
        return fail(
          "AI đang xử lý lâu hơn bình thường. Phần cũ vẫn được giữ; bấm lại cùng phần để kiểm tra tiến trình hiện tại.",
        );
      },
      undefined,
      { fence: true, scope: runAction.capture?.().scope },
    );
    return (
      done || (failure ? { failed: failure, ...(limitReached ? { limitReached } : {}) } : null)
    );
  }

  // After a reload the screen asks whether a generation is still running and, if so, keeps following
  // it (progress and the stop button come back). Quiet when nothing is running.
  async function resumeMerchantScriptGeneration(
    onProgress: (generation: ScriptGeneration) => void,
  ): Promise<void> {
    const tenantID = activeTenantID;
    const sessionID = selectedStream.id;
    // The scope is taken before the first await: if the person switches session while this read is
    // pending, the result must not be written into the other session's screen.
    const issued = runAction.capture?.();
    const recoveryCurrent = () => issued?.current?.() ?? true;
    let running: ScriptGeneration;
    try {
      running = await api.getMerchantScriptGeneration(tenantID, sessionID);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        try {
          const policy = await api.getMerchantAuthoringPolicy(tenantID, sessionID);
          if (recoveryCurrent()) onProgress(policy);
        } catch {
          /* Older servers or a not-yet-prepared session can have no policy view. */
        }
      }
      return;
    }
    if (!recoveryCurrent()) return;
    if (running.status !== "running") {
      // A completed generation is durable too: reload its saved versions without generating again.
      // This automatic read never takes busy ownership from a deliberate user action.
      try {
        const preparation = await api.getMerchantPreparation(tenantID, sessionID);
        if (recoveryCurrent()) {
          setMerchantPreparation(preparation);
          onProgress(running);
        }
      } catch {
        // Snapshot hydration can still show the saved script when this optional read fails.
      }
      return;
    }
    scriptCancelRequested.delete(scriptKey(tenantID, sessionID));
    await runAction(
      "merchant-script-generate",
      "AI soạn kịch bản",
      (fx) => followGeneration(tenantID, sessionID, running, onProgress, fx),
      undefined,
      { fence: true, scope: issued?.scope },
    );
  }

  // Not a runAction: it must not take over the busy state of the generation it is stopping.
  async function cancelMerchantScriptGeneration() {
    const key = scriptKey(activeTenantID, selectedStream.id);
    scriptCancelRequested.add(key);
    try {
      await api.cancelMerchantScriptGeneration(activeTenantID, selectedStream.id);
    } catch {
      scriptCancelRequested.delete(key);
    }
  }

  async function submitMerchantPreparation(productIDs: string[]) {
    return runAction(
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
      BIND_LABEL,
      () => api.bindMerchantPreparation(activeTenantID, selectedStream.id),
      (receipt) => setMerchantPreparationBinding(receiptForSession(receipt, selectedStream.id)),
    );
  }

  async function openAIRuntimePreview() {
    await runAction(
      "ai-runtime-preview",
      "Xem thử hình avatar",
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
    connectAvatar,
    stopAIRuntime,
    interruptAIRuntime,
    runRescueCommand,
    sayWithAIRuntime,
    prepareAIRuntimeCatalog,
    createMerchantPreparation,
    reloadMerchantPreparation,
    generateMerchantScript,
    regenerateMerchantPart,
    resumeMerchantScriptGeneration,
    cancelMerchantScriptGeneration,
    saveMerchantPreparationDrafts,
    submitMerchantPreparation,
    approveMerchantPreparation,
    bindMerchantPreparation,
    openAIRuntimePreview,
    startLiveAvatar,
    startAIRuntimeOpening,
    stopLiveAvatar,
    openLiveAvatarPreview,
  };
}
