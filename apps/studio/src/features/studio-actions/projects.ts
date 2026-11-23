import type React from "react";
import type { ActionFx, RunActionOptions } from "./runAction";
import { api } from "../../api";
import { streamActionLabel } from "../../labels";
import type { StudioLayoutPatch } from "../../studio/stageEditor";
import type { StudioCanvasFormat } from "../../studio/studioComposition";
import type {
  AIHost,
  AIHostConfig,
  AIRuntimeCatalogPreparation,
  AIRuntimeMediaSource,
  AIRuntimeSession,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  LiveKitEgress,
  StatusEvent,
  StreamSession,
  GuidedSessionIdentity,
} from "../../types";
import {
  EXECUTION_ALIVE_MESSAGE,
  isP0Execution,
  isRuntimeGone,
  captureTargetGeneration,
  isUseExecutionCommand,
  outcomesLiveFor,
  resolveCommandTarget,
  resolveTargetGeneration,
  routeP0Transition,
  shownExecutions,
} from "./executionOutcome";
import {
  buildLayoutOnlyMetadata,
  buildSavedMetadata,
  isStudioLayoutMergeStatus,
} from "./projectMetadata";
import { asVietnameseLayoutError } from "./assetErrors";
import { refreshExecutionState, sendExecutionCommand } from "./runtime";
import { maxStudioCastMembers, studioCastFromHosts, waitForActiveEgress } from "./support";
import { sameCastChoices, type AvatarChoices } from "../avatar-picker/logic";
import {
  guidedCreateSignature,
  requireFacebookMediaReady,
  requireGuidedReady,
  sendOpeningStart,
  withGuidedErrors,
} from "./guidedSession";

interface ProjectsContext {
  runAction: (<T>(
    key: string,
    label: string,
    action: (fx: ActionFx) => Promise<T>,
    onSuccess?: (result: T, fx: ActionFx) => void,
    options?: RunActionOptions,
  ) => Promise<T | undefined>) & {
    capture?: () => { scope: string; generation: string };
    begin?: (key: string) => number;
    ticket?: () => { seq: number; scope: string };
  };
  activeTenantID: string;
  selectedStream: StreamSession;
  // Optional: marks the Stop button busy during the pre-command state refresh.
  setBusyAction?: (key: string | null) => void;
  // P0-FB-021: flag AND backend capability merchant.outcomes.v1 (D1).
  outcomesFlag: boolean;
  upsertStream: (updated: StreamSession) => void;
  setStreamEvents: React.Dispatch<React.SetStateAction<StatusEvent[]>>;
  activeHost: AIHost;
  activeConfig: AIHostConfig;
  setStreams: React.Dispatch<React.SetStateAction<StreamSession[]>>;
  setToast: React.Dispatch<React.SetStateAction<string>>;
  configs: AIHostConfig[];
  guidedCreateAttemptRef: React.RefObject<{
    signature: string;
    key: string;
    body: Partial<StreamSession>;
  } | null>;
  setSelectedStreamID: React.Dispatch<React.SetStateAction<string>>;
  runtimeSession: AIRuntimeSession | null;
  preparationMode: string;
  liveAvatarSession: LiveAvatarSession | null;
  setRuntimeSession: React.Dispatch<React.SetStateAction<AIRuntimeSession | null>>;
  setRuntimeCatalog: React.Dispatch<React.SetStateAction<AIRuntimeCatalogPreparation | null>>;
  setRuntimeMediaSources: React.Dispatch<React.SetStateAction<AIRuntimeMediaSource[]>>;
  setLiveAvatarSession: React.Dispatch<React.SetStateAction<LiveAvatarSession | null>>;
  setLiveAvatarMediaToken: React.Dispatch<React.SetStateAction<LiveAvatarMediaToken | null>>;
  refreshProfessionalStudio: () => Promise<void>;
  streams: StreamSession[];
  selectedVoiceProfileID: string;
  setLiveKitEgress: React.Dispatch<React.SetStateAction<LiveKitEgress[]>>;
}

export function createProjectsActions(context: ProjectsContext) {
  const {
    runAction,
    activeTenantID,
    selectedStream,
    upsertStream,
    setStreamEvents,
    activeHost,
    activeConfig,
    setStreams,
    setToast,
    configs,
    guidedCreateAttemptRef,
    setSelectedStreamID,
    runtimeSession,
    preparationMode,
    liveAvatarSession,
    setRuntimeSession,
    setRuntimeCatalog,
    setRuntimeMediaSources,
    setLiveAvatarSession,
    setLiveAvatarMediaToken,
    refreshProfessionalStudio,
    streams,
    selectedVoiceProfileID,
    setLiveKitEgress,
    setBusyAction,
    outcomesFlag,
  } = context;
  const refreshShownExecution = () => refreshExecutionState(activeTenantID, selectedStream.id);

  async function transitionStream(action: string, reason: string) {
    // Context captured BEFORE the first await (execution discovery below): the action targets
    // THIS workspace+session even if the operator switches while discovery runs.
    const issuedScope = runAction.capture?.().scope;
    // The generation the merchant SAW at the click (last confirmed, survives outages). After the
    // discovery await it is only compared, never read as the value to send.
    const issuedGeneration = captureTargetGeneration(shownExecutions, selectedStream.id);
    const p0 = isP0Execution(selectedStream.platform, runtimeSession?.metadata, preparationMode);
    const onAir = selectedStream.status === "live" || selectedStream.status === "paused";
    const stopFlow = p0 && onAir && (action === "stop" || action === "emergency-stop");
    // ONE issued-context token for the whole Stop/Emergency flow (every outcome of it: final
    // toast, activity, fallback notice, onSuccess state, busy clear). It applies whenever the Web
    // flag is on, because capability discovery may still be running when the operator clicks.
    let busyToken: number | undefined;
    if (stopFlow) {
      // busy is taken at the click through the same token the final clear will use
      if (runAction.begin) busyToken = runAction.begin(`stream-${action}`);
      else setBusyAction?.(`stream-${action}`);
    }
    // Toast order is taken at the click too, so a command that finishes after a switch (or a later
    // command in the same session) can never replace a newer notice.
    const ticket = stopFlow ? runAction.ticket?.() : undefined;
    const fenceOpts = {
      fence: outcomesFlag && stopFlow,
      scope: issuedScope,
      busy: busyToken,
      ticket,
    };
    if (stopFlow) await refreshShownExecution();
    // P0-FB-016 F2: on a P0 stream with rescue commands advertised, Stop and
    // Emergency run End / Emergency End; business pause/resume is refused. The
    // legacy transition stays for non-P0 streams and when the capability is off.
    const shown = shownExecutions.get(selectedStream.id);
    const route = routeP0Transition(
      action,
      p0,
      shown?.capabilities,
      Boolean(runtimeSession),
      selectedStream.status === "live" || selectedStream.status === "paused",
    );
    // Server-decided legacy route; a 409 use_execution_command means the
    // execution is alive, which is stated plainly instead of a refresh loop.
    // The business Stop/Emergency fallback is an unpinned mutation: with the flag on it is guarded
    // by the same captured-generation check as the command (moved => no POST, stale notice).
    // Nothing known at the click (""): the server decides, as before.
    const guardLegacy = () => {
      if (outcomesFlag && stopFlow && issuedGeneration !== "")
        resolveTargetGeneration(shownExecutions, selectedStream.id, issuedGeneration);
    };
    const legacyTransition = () => {
      guardLegacy();
      return api
        .transitionStream(activeTenantID, selectedStream.id, action, reason)
        .catch((error) => {
          if (isUseExecutionCommand(error)) throw new Error(EXECUTION_ALIVE_MESSAGE);
          throw error;
        });
    };
    if (route.kind === "blocked") {
      await runAction(
        `stream-${action}`,
        streamActionLabel(action),
        async () => {
          throw new Error(route.message);
        },
        undefined,
        fenceOpts,
      );
      return;
    }
    if (route.kind === "command") {
      const command = route.command;
      await runAction(
        `stream-${action}`, // the Stop / Emergency button the operator pressed shows busy
        streamActionLabel(action),
        (fx) =>
          sendExecutionCommand(
            activeTenantID,
            selectedStream.id,
            command,
            resolveCommandTarget(
              outcomesFlag,
              shownExecutions,
              selectedStream.id,
              issuedGeneration,
            ),
            { flag: outcomesFlag },
          ).catch(async (error) => {
            // The Runtime cannot take the command (gone / failed phase): fall back
            // once to the business route; the server decides.
            if (!isRuntimeGone(error)) throw error;
            shownExecutions.forget(selectedStream.id);
            // through the same issued-context token: never shown in another session
            fx.toast("Runtime không phản hồi: đang kết thúc qua đường nghiệp vụ.");
            return legacyTransition();
          }),
        async (_result, fx) => {
          const fresh = (await api.listStreams(activeTenantID)).find(
            (stream) => stream.id === selectedStream.id,
          );
          // re-check the issued context after the async gap: a gen-3 snapshot must never
          // overwrite the stream the operator is looking at now
          if (fresh && fx.current()) upsertStream(fresh);
        },
        { ...fenceOpts, generation: issuedGeneration || undefined },
      );
      return;
    }
    await runAction(
      `stream-${action}`,
      `Chuyển trạng thái: ${streamActionLabel(action)}`,
      legacyTransition,
      (updated) => {
        upsertStream(updated);
        setStreamEvents((current) => [
          {
            id: `evt-${Date.now()}`,
            tenant_id: activeTenantID,
            session_id: selectedStream.id,
            from_status: selectedStream.status,
            to_status: updated.status,
            reason,
            occurred_at: new Date().toISOString(),
          },
          ...current,
        ]);
      },
      fenceOpts,
    );
  }

  async function createStream(title: string, platform: string, platformAccountID: string) {
    await runAction(
      "stream-create",
      "Tạo phiên trực tiếp",
      () =>
        api.createStream(activeTenantID, {
          ai_host_id: activeHost.id,
          ai_host_config_id: activeConfig.id,
          title,
          platform: platform as StreamSession["platform"],
          platform_account_id: platformAccountID,
          priority: 78,
          auto_start: false,
          // Without a status the API makes it "scheduled", which would present the placeholder start as a real plan.
          status: "draft",
          scheduled_start_at: new Date(Date.now() + 30 * 60_000).toISOString(),
        }),
      (stream) => setStreams((current) => [stream, ...current]),
    );
  }

  async function createGuidedSession(
    hostIDs: string[],
    identity: GuidedSessionIdentity,
    choices: AvatarChoices,
  ): Promise<string | null> {
    if (hostIDs.length > maxStudioCastMembers) {
      setToast(`Mỗi phiên hỗ trợ tối đa ${maxStudioCastMembers} người dẫn AI.`);
      return null;
    }
    const primaryHostID = hostIDs[0];
    const { members: cast, missingHostIDs } = studioCastFromHosts(hostIDs, configs, [], choices);
    const config = cast[0];
    if (!primaryHostID || !config || missingHostIDs.length > 0) {
      setToast(
        "Mỗi người dẫn trong đội hình cần một cấu hình đang hoạt động. Hãy hoàn tất cấu hình trước khi tạo phiên.",
      );
      return null;
    }
    const signature = guidedCreateSignature(activeTenantID, hostIDs, identity, choices);
    let attempt = guidedCreateAttemptRef.current;
    if (!attempt || attempt.signature !== signature) {
      const now = new Date();
      attempt = {
        signature,
        key: `studio-create-${crypto.randomUUID()}`,
        body: {
          ai_host_id: primaryHostID,
          ai_host_config_id: config.ai_host_config_id,
          title: `Phiên livestream ${now.toLocaleDateString("vi-VN")}`,
          description: "Phiên được tạo từ Studio hướng dẫn của LIVENTO.",
          ...identity,
          status: "draft",
          priority: 78,
          auto_start: false,
          scheduled_start_at: new Date(now.getTime() + 30 * 60_000).toISOString(),
          cast,
          metadata: {
            ai_host_ids: hostIDs,
            studio_cast_confirmed: true,
            studio_setup_version: 1,
          },
        },
      };
      guidedCreateAttemptRef.current = attempt;
    }
    const created = await runAction(
      "studio-session-create",
      "Tạo phiên livestream mới",
      () => withGuidedErrors(() => api.createStream(activeTenantID, attempt.body, attempt.key)),
      (stream) => {
        guidedCreateAttemptRef.current = null;
        setStreams((current) => [stream, ...current]);
        setSelectedStreamID(stream.id);
      },
    );
    return created?.id || null;
  }

  async function saveStudioCast(hostIDs: string[], choices: AvatarChoices): Promise<boolean> {
    if (hostIDs.length > maxStudioCastMembers) {
      setToast(`Mỗi phiên hỗ trợ tối đa ${maxStudioCastMembers} người dẫn AI.`);
      return false;
    }
    // Nothing changed: do not re-submit a choice the server may no longer accept for new picks
    // (a retired avatar or a lapsed plan keeps working for the session that already saved it).
    if (sameCastChoices(selectedStream.cast, hostIDs, choices)) return true;
    if (!["draft", "scheduled"].includes(selectedStream.status)) {
      setToast(
        "Phiên đã bắt đầu chuẩn bị nên không thể đổi đội hình. Hãy tạo phiên mới để chọn thêm người dẫn AI.",
      );
      return false;
    }
    const { members: cast, missingHostIDs } = studioCastFromHosts(
      hostIDs,
      configs,
      selectedStream.cast || [],
      choices,
    );
    if (missingHostIDs.length > 0) {
      setToast("Mỗi người dẫn trong đội hình cần một cấu hình đang hoạt động trước khi lưu.");
      return false;
    }
    const runtimeNeedsStop =
      runtimeSession?.stream_session_id === selectedStream.id &&
      !["stopped", "failed"].includes(runtimeSession.status);
    const liveAvatarNeedsStop =
      liveAvatarSession?.stream_session_id === selectedStream.id &&
      !["stopped", "failed"].includes(liveAvatarSession.status);
    const updated = await runAction(
      "studio-cast-save",
      "Lưu đội hình người dẫn AI",
      async () => {
        if (liveAvatarNeedsStop) await api.stopLiveAvatar(activeTenantID, selectedStream.id);
        if (runtimeNeedsStop) await api.stopAIRuntime(activeTenantID, selectedStream.id);
        return api.replaceStreamCast(activeTenantID, selectedStream.id, cast);
      },
      (stream) => {
        setRuntimeSession(null);
        setRuntimeCatalog(null);
        setRuntimeMediaSources([]);
        setLiveAvatarSession(null);
        setLiveAvatarMediaToken(null);
        upsertStream(stream);
      },
    );
    if (!updated && (runtimeNeedsStop || liveAvatarNeedsStop)) void refreshProfessionalStudio();
    return Boolean(updated);
  }

  async function duplicateStudioProject(sourceID: string): Promise<string | null> {
    const source = streams.find((stream) => stream.id === sourceID);
    const duplicated = await runAction(
      "studio-project-duplicate",
      "Tạo bản chỉnh sửa an toàn",
      () =>
        api.duplicateStream(
          activeTenantID,
          sourceID,
          source ? `Bản chỉnh sửa ${source.title}` : undefined,
          `studio-duplicate-${crypto.randomUUID()}`,
        ),
      (stream) => {
        setStreams((current) => [stream, ...current]);
        setSelectedStreamID(stream.id);
      },
    );
    return duplicated?.id || null;
  }

  async function saveStudioProject(input: {
    title?: string;
    script?: string;
    canvasFormat?: StudioCanvasFormat;
    studioLayout?: StudioLayoutPatch;
  }): Promise<boolean> {
    const layoutOnly =
      input.studioLayout !== undefined &&
      Object.keys(input).length === 1 &&
      isStudioLayoutMergeStatus(selectedStream.status);
    const layoutSave = input.studioLayout !== undefined && Object.keys(input).length === 1;
    const savedMetadata = layoutOnly
      ? buildLayoutOnlyMetadata(selectedStream.metadata || {}, input.studioLayout!)
      : buildSavedMetadata(
          selectedStream.metadata || {},
          input,
          selectedVoiceProfileID,
          new Date().toISOString(),
        );
    const updated = await runAction(
      "studio-project-save",
      "Lưu phiên",
      async () => {
        try {
          return await api.updateStream(activeTenantID, selectedStream.id, {
            ...(input.title !== undefined ? { title: input.title } : {}),
            metadata: savedMetadata,
          });
        } catch (error) {
          // Recover stale draft state even if the first reconciliation after
          // a lost start response failed during a brief connection outage.
          await api
            .getStream(activeTenantID, selectedStream.id)
            .then((current) => {
              if (current.status !== selectedStream.status) upsertStream(current);
            })
            .catch(() => {});
          // Moving the host or the order card: say why in Vietnamese. A title or script save keeps
          // the server's own text.
          if (layoutSave) asVietnameseLayoutError(error);
          throw error;
        }
      },
      upsertStream,
    );
    return Boolean(updated);
  }

  async function launchGuidedStream(destinationIDs: string[]): Promise<boolean> {
    if (selectedStream.platform !== "facebook" && destinationIDs.length === 0) {
      setToast("Hãy chọn ít nhất một điểm phát trước khi lên sóng.");
      return false;
    }
    const launched = await runAction(
      "studio-go-live",
      "Phát trực tiếp",
      () =>
        withGuidedErrors(async () => {
          let current = await requireGuidedReady(api, activeTenantID, selectedStream.id);
          let startedEgress: LiveKitEgress | null = null;
          try {
            startedEgress = await api.startLiveKitEgress(
              activeTenantID,
              current.id,
              destinationIDs,
            );
            startedEgress = await waitForActiveEgress(activeTenantID, current.id, startedEgress);
            current = await api.transitionStream(
              activeTenantID,
              current.id,
              "go-live",
              "Đầu ra phát sóng đã hoạt động và chủ sở hữu xác nhận từ Studio",
            );
            return { stream: current, egress: startedEgress };
          } catch (error) {
            if (startedEgress?.egress_id) {
              await api
                .stopLiveKitEgress(activeTenantID, current.id, startedEgress.egress_id)
                .catch(() => undefined);
            }
            throw error;
          }
        }),
      (result) => {
        upsertStream(result.stream);
        setLiveKitEgress((current) => [
          result.egress,
          ...current.filter((item) => item.egress_id !== result.egress.egress_id),
        ]);
      },
    );
    return launched?.stream.status === "live";
  }
  async function launchFacebookStream(): Promise<boolean> {
    const seenGeneration = captureTargetGeneration(shownExecutions, selectedStream.id);
    const launched = await runAction(
      "studio-go-live",
      "Phát trực tiếp",
      () =>
        withGuidedErrors(async () => {
          const current = await requireFacebookMediaReady(api, activeTenantID, selectedStream.id);
          let stream: StreamSession;
          try {
            stream = await api.transitionStream(
              activeTenantID,
              current.id,
              "go-live",
              "Chủ sở hữu xác nhận phát trực tiếp Facebook từ Studio",
            );
          } catch (error) {
            // The server publishes the Live before it finishes the transition, so a lost or failed
            // response may still have gone live: show the server's state, never guess.
            await api
              .getStream(activeTenantID, current.id)
              .then((latest) => {
                if (latest.status !== selectedStream.status) upsertStream(latest);
              })
              .catch(() => {});
            throw error;
          }
          // Going live is the owner's consent for the AI to open. Done here, in the same action,
          // so it cannot be lost between two chained clicks; a failure never undoes the go-live.
          try {
            await sendOpeningStart(api, activeTenantID, current.id, seenGeneration);
          } catch (error) {
            // The Live is already on air: show it, then report the failure (a thrown error is what
            // the owner is actually shown; a success toast would replace any warning).
            upsertStream(stream);
            const why = error instanceof Error ? error.message : "lỗi không xác định";
            throw new Error(
              `Đã phát trực tiếp nhưng chưa gửi được lệnh mở lời (${why}). Bấm "Bắt đầu nói" trong phòng phát.`,
            );
          }
          return stream;
        }),
      upsertStream,
    );
    return launched?.status === "live";
  }
  return {
    transitionStream,
    createStream,
    createGuidedSession,
    saveStudioCast,
    duplicateStudioProject,
    saveStudioProject,
    launchGuidedStream,
    launchFacebookStream,
  };
}
