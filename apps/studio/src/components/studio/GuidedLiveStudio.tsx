import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { readStudioEntryIntent } from "@livento/web-contract";
import { FolderOpen, Plus, RefreshCw, ShieldAlert } from "lucide-react";
import { streamStatusLabel } from "../../labels";
import type { GuidedSessionIdentity, StreamSession } from "../../types";
import { GuidedPlatformIdentity } from "./GuidedPlatformIdentity";
import { FacebookPreparationStatus } from "./FacebookPreparationStatus";
import { StatusPill } from "../common";
import type { StudioExperienceProps, StudioStepIndex } from "./StudioExperienceTypes";
import { StudioJourneyRail } from "./StudioJourneyRail";
import { StudioKolStep } from "./StudioKolStep";
import { StudioOnAirRoom } from "./StudioOnAirRoom";
import { StudioFailedSession } from "./StudioFailedSession";
import { StudioChannelStep, StudioLaunchStep } from "./StudioPreparationSteps";
import { StudioProjectEditor } from "./StudioProjectEditor";
import { StudioProjectLauncher } from "./StudioProjectLauncher";
import { StudioConnectStep } from "./StudioConnectStep";
import { StudioReviewStep } from "./StudioReviewStep";
import { StudioVoiceCommand } from "./StudioVoiceCommand";
import type { StudioVoiceAction } from "./studioVoiceCommands";
import {
  isMerchantPreparationReady,
  isMerchantScriptApproved,
} from "../../features/studio-actions/merchantPreparationReadiness";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import {
  castFromStream,
  channelIsReady,
  channelStepHidden,
  initialStep,
  isScriptAuthorable,
  SCRIPT_FIRST_LAST_STEP,
} from "../../features/studio-actions/guidedStep";
import {
  IDLE_CONNECT_VIEW,
  connectViewAfter,
  type ConnectView,
} from "../../features/studio-actions/connectAvatar";
import { avatarCreditMessage } from "../../features/studio-actions/avatarCreditMessage";
import {
  choiceForAvatar,
  choicesFromCast,
  effectiveChoices,
  type AvatarChoices,
  withVoice,
} from "../../features/avatar-picker/logic";

import {
  forgetOpenSession,
  readOpenSession,
  rememberOpenSession,
  setStudioRoom,
} from "../../studio/openSession";
import { parallelSessionWarning, sessionOptionLabel } from "../../features/session-list/model";

const terminalProjectStatuses = new Set(["ended", "canceled", "failed"]);
const completedEgressStatuses = new Set(["EGRESS_COMPLETE", "EGRESS_FAILED", "EGRESS_ABORTED"]);

export function GuidedLiveStudio(props: StudioExperienceProps) {
  const {
    streams,
    selectedStream,
    activeHost,
    runtimeHealth,
    runtimeSession,
    runtimeCatalog,
    liveAvatarSession,
    mediaSources,
    liveAvatarMediaToken,
    integrations,
    destinations,
    egress,
    canOperate,
    busyAction,
  } = props;
  const snapshotReady = props.snapshotSessionID === selectedStream.id;
  const creditNotice =
    props.avatarNotice ||
    (selectedStream.status === "failed"
      ? avatarCreditMessage(selectedStream.failure_reason, !selectedStream.actual_start_at)
      : null);
  const runtimeBelongsToStream = runtimeSession?.stream_session_id === selectedStream.id;
  const runtimeActive =
    snapshotReady && runtimeBelongsToStream && runtimeSession?.status === "active";
  // Script-first: the receipt is matched to this session by id below, so the screen does not also wait
  // for the runtime row it happens to be holding.
  const catalogReady = Boolean(
    snapshotReady &&
    (SCRIPT_FIRST_FLOW || runtimeBelongsToStream) &&
    isMerchantPreparationReady(
      props.merchantPreparation,
      props.merchantPreparationBinding,
      selectedStream.id,
    ),
  );
  // The script is approved (no avatar needed): what lets the owner leave the "Nội dung" step.
  const scriptApproved = snapshotReady && isMerchantScriptApproved(props.merchantPreparation);
  // Writing and approving the script needs only a stream that can still go live; the old order also
  // needed the avatar running.
  const canAuthor = SCRIPT_FIRST_FLOW ? isScriptAuthorable(selectedStream.status) : runtimeActive;
  const liveAvatarActive =
    snapshotReady &&
    liveAvatarSession?.stream_session_id === selectedStream.id &&
    liveAvatarSession.status === "active" &&
    liveAvatarSession.connection_state === "connected";
  const activeMedia = mediaSources.length > 0 ? mediaSources : liveAvatarMediaToken;
  const [creatingNew, setCreatingNew] = useState(false);
  const [creationIdentity, setCreationIdentity] = useState<GuidedSessionIdentity | null>(null);
  // The open session survives leaving this screen (Products tab, F5, Back) so the person returns to
  // the session they were preparing instead of the project list.
  const [entryMode, setEntryMode] = useState<"launcher" | "studio">(() =>
    readOpenSession() === selectedStream.id && !terminalProjectStatuses.has(selectedStream.status)
      ? "studio"
      : "launcher",
  );
  // When a live session ends, say so and go back to the project list instead of leaving a dead room.
  const [endedNotice, setEndedNotice] = useState("");
  const previousStatus = useRef({ id: selectedStream.id, status: selectedStream.status });
  useEffect(() => {
    const before = previousStatus.current;
    previousStatus.current = { id: selectedStream.id, status: selectedStream.status };
    if (
      before.id === selectedStream.id &&
      ["live", "paused", "ending"].includes(before.status) &&
      terminalProjectStatuses.has(selectedStream.status)
    ) {
      setEndedNotice(
        `Phiên “${selectedStream.title}” đã kết thúc. Bạn có thể xem lại thông tin trong danh sách, hoặc tạo bản chỉnh sửa từ phiên này để phát lại.`,
      );
      forgetOpenSession();
      setEntryMode("launcher");
    }
  }, [selectedStream.id, selectedStream.status, selectedStream.title]);
  const showLauncher = () => {
    forgetOpenSession();
    setEntryMode("launcher");
  };
  const [openedProjectID, setOpenedProjectID] = useState("");
  const [createdSessionID, setCreatedSessionID] = useState("");
  const [selectedDestinationIDs, setSelectedDestinationIDs] = useState<string[]>(() =>
    destinationIDsFromStream(selectedStream, destinations),
  );
  const channelReady = channelIsReady(selectedStream, selectedDestinationIDs, SCRIPT_FIRST_FLOW);
  const channelHidden = channelStepHidden(selectedStream, SCRIPT_FIRST_FLOW);
  // The Page is picked when the session is created; one that has none cannot go on from the first step.
  const pageMissing = channelHidden && !creatingNew && !channelReady;
  const stepFor = (stream: StreamSession, channel: boolean) =>
    initialStep({
      stream,
      scriptFirst: SCRIPT_FIRST_FLOW,
      scriptApproved,
      channelReady: channel,
      runtimeActive,
      catalogReady,
    });
  const [step, setStep] = useState<StudioStepIndex>(() => stepFor(selectedStream, channelReady));
  // A price edited in Products must show here (red box on Nội dung and Lên sóng) without a reload.
  // The callback is rebuilt on every App render; a ref keeps it out of the deps (no fetch loop).
  const reloadPreparation = useRef(props.onReloadMerchantPreparation);
  reloadPreparation.current = props.onReloadMerchantPreparation;
  useEffect(() => {
    void reloadPreparation.current?.();
  }, [step, selectedStream.id]);
  // What the connect step shows between runs; the run itself is the "ai-runtime-start" action.
  const [connect, setConnect] = useState<ConnectView>(IDLE_CONNECT_VIEW);
  const [selectedHostIDs, setSelectedHostIDs] = useState<string[]>(() =>
    castFromStream(selectedStream, activeHost.id),
  );
  const [pickedAvatars, setPickedAvatars] = useState<AvatarChoices>(() =>
    choicesFromCast(selectedStream.cast),
  );
  // What will be saved: an explicit pick, else the default avatar, so the merchant always sees a real choice.
  const avatarChoices = effectiveChoices(selectedHostIDs, pickedAvatars, props.avatarCatalog);
  const [voiceFeedback, setVoiceFeedback] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const castDisplayName =
    selectedHostIDs.length > 1
      ? `${activeHost.name} · đội hình ${selectedHostIDs.length}`
      : activeHost.name;
  const isOnAir = !creatingNew && ["live", "paused", "ending"].includes(selectedStream.status);
  const recordingEgress = egress.find(
    (item) => Boolean(item.recording_artifact_id) && !completedEgressStatuses.has(item.status),
  );
  const observedStreamID = useRef(selectedStream.id);
  const restoredOpenSession = useRef(false);
  const destinationHydratedStreamID = useRef("");
  const recoveredStepStreamID = useRef("");
  const freshJourneyStreamID = useRef("");
  const shadowBridgeHandled = useRef(false);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [creatingNew, isOnAir, selectedStream.id, step]);

  useEffect(() => {
    if (observedStreamID.current === selectedStream.id) return;
    observedStreamID.current = selectedStream.id;
    const continuesCreatedJourney = createdSessionID === selectedStream.id;
    freshJourneyStreamID.current = continuesCreatedJourney ? selectedStream.id : "";
    destinationHydratedStreamID.current = "";
    recoveredStepStreamID.current = "";
    setCreatingNew(false);
    setCreatedSessionID("");
    const savedDestinationIDs = destinationIDsFromStream(selectedStream, destinations);
    setSelectedHostIDs(castFromStream(selectedStream, activeHost.id));
    setPickedAvatars(choicesFromCast(selectedStream.cast));
    setSelectedDestinationIDs(savedDestinationIDs);
    setConnect(IDLE_CONNECT_VIEW);
    setStep(
      continuesCreatedJourney
        ? 1
        : stepFor(
            selectedStream,
            SCRIPT_FIRST_FLOW
              ? channelIsReady(selectedStream, savedDestinationIDs, true)
              : savedDestinationIDs.length > 0,
          ),
    );
  }, [
    activeHost.id,
    catalogReady,
    createdSessionID,
    destinations,
    openedProjectID,
    runtimeActive,
    scriptApproved,
    selectedStream,
  ]);

  useEffect(() => {
    if (
      !snapshotReady ||
      creatingNew ||
      entryMode !== "studio" ||
      freshJourneyStreamID.current === selectedStream.id
    )
      return;
    const savedDestinationIDs = destinationIDsFromStream(selectedStream, destinations);
    if (destinationHydratedStreamID.current !== selectedStream.id) {
      destinationHydratedStreamID.current = selectedStream.id;
      setSelectedDestinationIDs(savedDestinationIDs);
      setStep(
        stepFor(
          selectedStream,
          channelIsReady(selectedStream, savedDestinationIDs, SCRIPT_FIRST_FLOW),
        ),
      );
    } else if (!SCRIPT_FIRST_FLOW && catalogReady && runtimeActive) {
      // Delayed preparation recovery may finish after the rest of the snapshot.
      // Advance once; later polls must not take over manual navigation.
      if (recoveredStepStreamID.current !== selectedStream.id) {
        setStep(stepFor(selectedStream, channelReady));
      }
    }
    if (!SCRIPT_FIRST_FLOW && catalogReady && runtimeActive)
      recoveredStepStreamID.current = selectedStream.id;
  }, [
    catalogReady,
    creatingNew,
    destinations,
    openedProjectID,
    runtimeActive,
    scriptApproved,
    selectedStream,
    snapshotReady,
    channelReady,
    entryMode,
  ]);

  useEffect(() => {
    const activeIDs = new Set(
      destinations.filter((item) => item.status === "active").map((item) => item.id),
    );
    setSelectedDestinationIDs((current) => current.filter((id) => activeIDs.has(id)));
  }, [destinations]);

  useEffect(() => {
    if (entryMode === "studio" && !creatingNew) rememberOpenSession(selectedStream.id);
  }, [entryMode, creatingNew, selectedStream.id]);
  // Tell the re-entry banner which room is really on screen (hidden while inside the live room).
  useEffect(() => {
    setStudioRoom(entryMode === "studio" && !creatingNew ? selectedStream.id : "");
    return () => setStudioRoom("");
  }, [entryMode, creatingNew, selectedStream.id]);

  useEffect(() => {
    if (restoredOpenSession.current || !snapshotReady) return;
    restoredOpenSession.current = true;
    if (
      readOpenSession() === selectedStream.id &&
      !terminalProjectStatuses.has(selectedStream.status)
    )
      setEntryMode("studio");
  }, [snapshotReady, selectedStream.id, selectedStream.status]);

  useEffect(() => {
    if (shadowBridgeHandled.current) return;
    shadowBridgeHandled.current = true;
    const url = new URL(window.location.href);
    const { intent, projectID } = readStudioEntryIntent(url.searchParams);
    let handled = false;

    if (intent === "new") {
      setEntryMode("studio");
      setCreatingNew(true);
      setCreatedSessionID("");
      setPickedAvatars({});
      setSelectedHostIDs([activeHost.id]);
      setSelectedDestinationIDs([]);
      setStep(0);
      handled = true;
    } else if (projectID) {
      const project = streams.find((item) => item.id === projectID);
      if (project && intent === "duplicate") {
        if (!canOperate) {
          setVoiceFeedback(
            "Bạn đang ở chế độ quan sát nên không thể tạo bản chỉnh sửa từ phiên này.",
          );
        } else {
          setVoiceFeedback(`Đang tạo bản chỉnh sửa từ ${project.title}.`);
          void duplicateAndOpen(project.id).then((duplicatedID) => {
            if (!duplicatedID)
              setVoiceFeedback("Chưa thể tạo bản chỉnh sửa. Hãy thử lại từ danh sách phiên.");
          });
        }
      } else if (project && !terminalProjectStatuses.has(project.status)) {
        destinationHydratedStreamID.current = "";
        recoveredStepStreamID.current = "";
        freshJourneyStreamID.current = "";
        setOpenedProjectID(project.id);
        props.onSelectStream(project.id);
        setEntryMode("studio");
        setStep(1);
      } else if (project) {
        setVoiceFeedback(
          "Phiên đã kết thúc cần được xác nhận tạo bản chỉnh sửa trong danh sách phiên.",
        );
      }
      handled = Boolean(project);
    }

    if (handled) {
      url.searchParams.delete("intent");
      url.searchParams.delete("project");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [activeHost.id, canOperate, props, streams]);

  function startNewJourney() {
    // Warn, never block: a second live runs in parallel and shares the minutes of the workspace.
    const warning = parallelSessionWarning(streams, props.pageNames || {}, "Tạo phiên mới");
    if (warning && !window.confirm(warning)) return;
    setEntryMode("studio");
    setCreatingNew(true);
    setCreatedSessionID("");
    setPickedAvatars({});
    setSelectedHostIDs([activeHost.id]);
    setSelectedDestinationIDs([]);
    setStep(0);
  }

  async function runConnect(bindByHand = false) {
    setConnect({ ...IDLE_CONNECT_VIEW, phase: "checking" });
    const result = await props.onConnectAvatar(
      (phase) => setConnect((view) => ({ ...view, phase })),
      { bindByHand },
    );
    setConnect(connectViewAfter(result));
  }

  async function continueFromKolStep() {
    if (creatingNew) {
      if (!creationIdentity) return;
      const sessionID = await props.onCreateGuidedSession(
        selectedHostIDs,
        creationIdentity,
        avatarChoices,
      );
      if (!sessionID) return;
      freshJourneyStreamID.current = sessionID;
      setCreatedSessionID(sessionID);
      setEntryMode("studio");
      setStep(1);
      return;
    }
    if (await props.onSaveCast(selectedHostIDs, avatarChoices)) setStep(1);
  }

  const connectedChannelCount =
    selectedStream.platform === "facebook" ? Number(channelReady) : selectedDestinationIDs.length;

  // Check again / go live / end. Script-first shows it inside the "Lên sóng" page once the avatar is
  // connected; the old order shows it as its own last step.
  const goLiveControls =
    selectedStream.platform === "facebook" ? (
      <FacebookPreparationStatus
        stream={selectedStream}
        canOperate={canOperate}
        busyAction={busyAction}
        onLaunch={props.onLaunchFacebook}
        onEnd={() =>
          props.onTransition("stop", "Kết thúc phiên đang chuẩn bị từ Studio sau xác nhận hai bước")
        }
      />
    ) : (
      <StudioLaunchStep
        stream={selectedStream}
        hostCount={selectedHostIDs.length}
        channelCount={connectedChannelCount}
        canOperate={canOperate}
        runtimeActive={runtimeActive}
        catalogReady={catalogReady}
        busyAction={busyAction}
        onLaunch={() => props.onLaunchGuided(selectedDestinationIDs)}
      />
    );

  // Facebook duplication is refused by the API (400), so for Facebook the normal creation flow
  // starts again with the source session's cast and avatar/voice choices pre-filled. TikTok
  // duplicates into a new draft. Every entry point (launcher, voice, failed panel) goes through here.
  const duplicating = useRef(false);
  async function duplicateAndOpen(sourceID: string) {
    if (duplicating.current) return null;
    const source = streams.find((item) => item.id === sourceID);
    if (source?.platform === "facebook") {
      startNewJourney();
      setSelectedHostIDs(castFromStream(source, activeHost.id));
      setPickedAvatars(choicesFromCast(source.cast));
      return sourceID;
    }
    duplicating.current = true;
    try {
      const duplicatedID = await props.onDuplicateProject(sourceID);
      if (duplicatedID) {
        setOpenedProjectID(duplicatedID);
        setStep(1);
        setEntryMode("studio");
      }
      return duplicatedID;
    } finally {
      duplicating.current = false;
    }
  }

  async function startFromFailedSession(failed: StreamSession) {
    setRecoveryError("");
    if (duplicating.current) return;
    if (await duplicateAndOpen(failed.id)) return;
    setRecoveryError("Chưa tạo được phiên mới từ phiên lỗi. Hãy thử lại sau ít phút.");
  }

  async function handleVoiceCommand(action: StudioVoiceAction) {
    const mutationUnavailable = !canOperate || Boolean(busyAction);
    const explainMutationUnavailable = () =>
      setVoiceFeedback(
        !canOperate
          ? "Bạn đang ở chế độ quan sát nên lệnh thay đổi phiên không được thực hiện."
          : "Studio đang xử lý một thao tác khác. Hãy thử lại khi thao tác hoàn tất.",
      );
    const navigateToStep = (nextStep: StudioStepIndex, label: string) => {
      if (entryMode !== "studio" || isOnAir) {
        setVoiceFeedback("Lệnh chuyển bước chỉ dùng khi đang chuẩn bị phiên.");
        return;
      }
      setStep(nextStep);
      setVoiceFeedback(`Đã mở bước ${label}.`);
    };

    switch (action) {
      case "new_project":
        if (mutationUnavailable) return explainMutationUnavailable();
        startNewJourney();
        setVoiceFeedback("Đã mở quy trình tạo phiên mới tại bước chọn người dẫn AI.");
        return;
      case "open_latest_project": {
        const project = mostRecentProject(streams);
        if (!project) {
          setVoiceFeedback("Bạn chưa có phiên đã lưu. Hãy nói “Phiên mới”.");
          return;
        }
        if (terminalProjectStatuses.has(project.status)) {
          if (mutationUnavailable) return explainMutationUnavailable();
          setVoiceFeedback("Đang tạo bản chỉnh sửa từ phiên gần nhất.");
          if (!(await duplicateAndOpen(project.id)))
            setVoiceFeedback("Chưa thể tạo bản chỉnh sửa từ phiên gần nhất.");
          return;
        }
        destinationHydratedStreamID.current = "";
        recoveredStepStreamID.current = "";
        freshJourneyStreamID.current = "";
        setOpenedProjectID(project.id);
        setStep(1);
        props.onSelectStream(project.id);
        setEntryMode("studio");
        setVoiceFeedback(`Đã mở phiên ${project.title}.`);
        return;
      }
      case "open_projects":
        showLauncher();
        setVoiceFeedback("Đã mở danh sách phiên.");
        return;
      case "refresh":
        if (busyAction) return explainMutationUnavailable();
        props.onRefresh();
        setVoiceFeedback("Đang đồng bộ dữ liệu Studio.");
        return;
      case "go_to_kol":
        navigateToStep(0, "Người dẫn AI");
        return;
      case "go_to_content":
        navigateToStep(1, "Nội dung");
        return;
      case "go_to_channels":
        if (channelHidden) navigateToStep(0, "Người dẫn AI, nơi chọn Page");
        else navigateToStep(2, "Kênh phát");
        return;
      case "go_to_review":
        navigateToStep(3, SCRIPT_FIRST_FLOW ? "Lên sóng" : "Kiểm tra");
        return;
      case "go_to_launch":
        navigateToStep(
          SCRIPT_FIRST_FLOW ? SCRIPT_FIRST_LAST_STEP : 4,
          SCRIPT_FIRST_FLOW ? "Lên sóng" : "Sẵn sàng",
        );
        return;
      case "open_preview":
        props.onOpenPreview();
        setVoiceFeedback("Đã mở tín hiệu xem trước.");
        return;
      case "open_platforms":
        props.onOpenPlatforms();
        setVoiceFeedback("Đã mở quản lý kênh phát.");
        return;
      case "open_moderation":
        props.onOpenModeration();
        setVoiceFeedback("Đã mở khu vực kiểm duyệt bình luận.");
        return;
      case "interrupt_kol":
        if (!isOnAir) {
          setVoiceFeedback("Lệnh ngắt lời người dẫn chỉ dùng khi phiên đang phát.");
          return;
        }
        if (mutationUnavailable) return explainMutationUnavailable();
        props.onInterruptRuntime();
        setVoiceFeedback("Đã gửi lệnh ngắt lời người dẫn AI.");
        return;
      case "pause_stream":
        // P0-FB-016 / FLAG-016-1: business pause is not an AI Hold substitute.
        if (props.p0Execution) {
          setVoiceFeedback(
            "Phiên AI P0 không tạm dừng phiên bằng giọng nói; hãy dùng nút Tạm giữ AI ngay trong phòng live.",
          );
          return;
        }
        if (selectedStream.status !== "live") {
          setVoiceFeedback(
            selectedStream.status === "paused"
              ? "Phiên đã ở trạng thái tạm dừng."
              : "Chỉ có thể tạm dừng khi phiên đang phát.",
          );
          return;
        }
        if (mutationUnavailable) return explainMutationUnavailable();
        props.onTransition("pause", "Tạm dừng phiên live bằng lệnh giọng nói một lần");
        setVoiceFeedback("Đã gửi lệnh tạm dừng phiên.");
        return;
      case "resume_stream":
        if (selectedStream.status !== "paused") {
          setVoiceFeedback(
            selectedStream.status === "live"
              ? "Phiên đang phát bình thường."
              : "Chỉ có thể tiếp tục một phiên đang tạm dừng.",
          );
          return;
        }
        if (mutationUnavailable) return explainMutationUnavailable();
        props.onTransition("resume", "Tiếp tục phiên live bằng lệnh giọng nói một lần");
        setVoiceFeedback("Đã gửi lệnh tiếp tục phiên.");
        return;
      case "start_recording":
        if (selectedStream.status !== "live") {
          setVoiceFeedback("Chỉ có thể ghi hình khi phiên đang phát.");
          return;
        }
        if (mutationUnavailable) return explainMutationUnavailable();
        if (recordingEgress) {
          setVoiceFeedback("Phiên này đang được ghi hình.");
          return;
        }
        props.onStartRecording();
        setVoiceFeedback("Đã gửi lệnh bắt đầu ghi hình.");
        return;
      case "stop_recording":
        if (!recordingEgress) {
          setVoiceFeedback("Phiên này chưa ghi hình nên không có bản ghi đang chạy để dừng.");
          return;
        }
        if (mutationUnavailable) return explainMutationUnavailable();
        props.onStopEgress(recordingEgress.egress_id);
        setVoiceFeedback("Đã gửi lệnh dừng ghi hình.");
        return;
      case "guarded_launch":
        setVoiceFeedback(
          "Vì an toàn, lệnh giọng nói không thể phát trực tiếp. Hãy kiểm tra bước Sẵn sàng rồi nhấn nút Phát trực tiếp.",
        );
        return;
      case "guarded_end":
        setVoiceFeedback(
          "Vì an toàn, lệnh giọng nói không thể kết thúc phiên. Hãy nhấn Kết thúc và xác nhận lần hai trên màn hình.",
        );
        return;
      case "help":
        setVoiceFeedback(
          "Bạn có thể chuyển bước, mở phiên, đồng bộ, xem trước, quản lý kênh, tạm dừng, tiếp tục hoặc ghi hình bằng giọng nói.",
        );
        return;
      default:
        setVoiceFeedback("Chưa nhận ra lệnh đó. Hãy dùng một câu ngắn giống các gợi ý bên dưới.");
    }
  }

  const voiceControl = (
    <StudioVoiceCommand
      feedback={voiceFeedback}
      suggestions={voiceSuggestions(entryMode, isOnAir, selectedStream.status, step, channelHidden)}
      onCommand={(action) => void handleVoiceCommand(action)}
    />
  );

  if (entryMode === "launcher") {
    return (
      <div className="guided-studio is-project-launcher">
        {creditNotice && (
          <p className="merchant-script-next" role="alert">
            {creditNotice}
          </p>
        )}
        {!canOperate && <PermissionBanner />}
        {endedNotice && (
          <p className="merchant-script-next" role="status">
            {endedNotice}{" "}
            <button
              type="button"
              className="session-products-link"
              onClick={() => setEndedNotice("")}
            >
              Đã hiểu
            </button>
          </p>
        )}
        <StudioProjectLauncher
          streams={streams}
          pageNames={props.pageNames}
          hosts={props.hosts}
          busyAction={busyAction}
          canOperate={canOperate}
          voiceControl={voiceControl}
          onCreate={startNewJourney}
          onOpen={(id) => {
            destinationHydratedStreamID.current = "";
            recoveredStepStreamID.current = "";
            freshJourneyStreamID.current = "";
            setOpenedProjectID(id);
            setStep(1);
            props.onSelectStream(id);
            setEntryMode("studio");
          }}
          onDuplicate={duplicateAndOpen}
          onViewResult={props.onViewResult}
        />
      </div>
    );
  }

  if (isOnAir) {
    return (
      <div className="guided-studio">
        <StudioToolbar
          {...props}
          onNewJourney={startNewJourney}
          onProjects={() => showLauncher()}
          voiceControl={voiceControl}
        />
        {!canOperate && <PermissionBanner />}
        <StudioOnAirRoom
          stream={selectedStream}
          hostName={castDisplayName}
          media={activeMedia}
          mediaLibrary={props.mediaLibrary}
          sessionAssets={props.sessionAssets}
          isLiveAvatarActive={liveAvatarActive}
          canOperate={canOperate}
          canEraseClosers={props.canEraseClosers}
          busyAction={busyAction}
          events={props.realtimeEvents}
          realtimeState={props.realtimeState}
          realtimeDetail={props.realtimeDetail}
          viewerCount={props.viewers?.summary?.latest_viewers || 0}
          peakViewerCount={props.viewers?.summary?.peak_viewers || 0}
          moderationItems={props.moderationItems}
          integrations={integrations}
          egress={egress}
          commentRelayGrants={props.commentRelayGrants}
          commentReadiness={snapshotReady ? props.commentReadiness : null}
          commentRelayIngestURL={props.commentRelayIngestURL}
          runtimeActive={runtimeActive}
          onNarrate={props.onLiveAvatarSpeak}
          onSay={props.onSay}
          directInputDisabled={props.p0Execution}
          executionControls={props.executionControls}
          onInterrupt={props.onInterruptRuntime}
          onTransition={props.onTransition}
          onOpenModeration={props.onOpenModeration}
          onOpenPlatforms={props.onOpenPlatforms}
          onOpenPreview={props.onOpenPreview}
          onStopRuntime={props.onStopRuntime}
          onStartOpening={selectedStream.platform === "facebook" ? props.onStartOpening : undefined}
          onStopEgress={props.onStopEgress}
          onStartRecording={props.onStartRecording}
          onCopyOBSBrowserSource={props.onCopyOBSBrowserSource}
          onCreateCommentRelay={props.onCreateCommentRelay}
          onRevokeCommentRelay={props.onRevokeCommentRelay}
          onSaveLayout={props.onSaveProject}
          onUploadMedia={props.onUploadMedia}
          onAttachMedia={props.onAttachMedia}
          onUpdateMedia={props.onUpdateMedia}
          onDetachMedia={props.onDetachMedia}
        />
      </div>
    );
  }

  if (selectedStream.status === "failed" && !creatingNew) {
    return (
      <div className="guided-studio">
        <StudioToolbar
          {...props}
          onNewJourney={startNewJourney}
          onProjects={() => showLauncher()}
          voiceControl={voiceControl}
        />
        {!canOperate && <PermissionBanner />}
        <StudioFailedSession
          title={selectedStream.title}
          reasonMessage={creditNotice}
          error={recoveryError}
          canOperate={canOperate}
          busy={Boolean(busyAction)}
          onCreateNew={() => void startFromFailedSession(selectedStream)}
          onProjects={() => showLauncher()}
        />
      </div>
    );
  }

  return (
    <div className="guided-studio">
      {creditNotice && (
        <p className="merchant-script-next" role="alert">
          {creditNotice}
        </p>
      )}
      <StudioToolbar
        {...props}
        onNewJourney={startNewJourney}
        onProjects={() => showLauncher()}
        creatingNew={creatingNew}
        voiceControl={voiceControl}
      />
      {!canOperate && <PermissionBanner />}
      <StudioJourneyRail current={step} skipChannel={channelHidden} onNavigate={setStep} />

      <div
        className="studio-current-step"
        key={`${selectedStream.id}-${step}-${creatingNew ? "new" : "existing"}`}
      >
        {step === 0 && (
          <>
            {creatingNew && (
              <GuidedPlatformIdentity
                tenantID={selectedStream.tenant_id}
                disabled={!canOperate || Boolean(busyAction)}
                onChange={setCreationIdentity}
                onOpenPlatforms={props.onOpenPlatforms}
              />
            )}
            {pageMissing && (
              <section className="studio-step-surface" aria-labelledby="page-missing-title">
                <h2 id="page-missing-title">Phiên này chưa chọn Page Facebook</h2>
                <p role="alert">
                  Cần chọn Page trước khi kết nối avatar. Hãy tạo phiên mới và chọn Page ở bước này.
                </p>
                <button type="button" className="studio-primary-button" onClick={startNewJourney}>
                  Tạo phiên mới và chọn Page
                </button>
                <button
                  type="button"
                  className="studio-secondary-button"
                  onClick={props.onOpenPlatforms}
                >
                  Quản lý kết nối
                </button>
              </section>
            )}
            <StudioKolStep
              hosts={props.hosts}
              configs={props.configs}
              selectedIDs={selectedHostIDs}
              canOperate={canOperate && !pageMissing && (!creatingNew || Boolean(creationIdentity))}
              busy={busyAction === "studio-cast-save" || busyAction === "studio-session-create"}
              creatingNew={creatingNew}
              avatarCatalog={props.avatarCatalog}
              avatarCatalogStatus={props.avatarCatalogStatus}
              byokAllowed={props.byokAllowed}
              onRetryCatalog={props.onRetryAvatarCatalog}
              ttsVoices={props.ttsVoices}
              onPreviewVoice={props.onPreviewVoice}
              avatarChoices={avatarChoices}
              onAvatarChange={(hostID, item, keepVoice) =>
                setPickedAvatars((current) => ({
                  ...current,
                  [hostID]: choiceForAvatar(item, keepVoice),
                }))
              }
              onVoiceChange={(hostID, voiceID) =>
                setPickedAvatars((current) => ({
                  ...current,
                  [hostID]: withVoice(avatarChoices[hostID] ?? current[hostID], voiceID),
                }))
              }
              onChange={setSelectedHostIDs}
              onContinue={() => void continueFromKolStep()}
              onManageHosts={props.onOpenHosts}
            />
          </>
        )}

        {step === 1 && (
          <StudioProjectEditor
            key={`${selectedStream.tenant_id}:${selectedStream.id}`}
            stream={selectedStream}
            onManageProducts={props.onOpenProducts}
            hosts={props.hosts}
            avatarCatalog={props.avatarCatalog}
            hostID={activeHost.id}
            hostName={castDisplayName}
            mediaLibrary={props.mediaLibrary}
            sessionAssets={props.sessionAssets}
            runtimeHealth={runtimeHealth}
            runtimeActive={runtimeActive}
            canAuthor={canAuthor}
            scriptApproved={scriptApproved}
            runtimeStartedAt={runtimeSession?.started_at || runtimeSession?.created_at}
            catalog={runtimeCatalog}
            voiceProfiles={props.voiceProfiles}
            voiceProfilesState={props.voiceProfilesState}
            selectedVoiceProfileID={props.selectedVoiceProfileID}
            canOperate={canOperate}
            busyAction={busyAction}
            onSave={props.onSaveProject}
            onUpload={props.onUploadMedia}
            onAttach={props.onAttachMedia}
            onUpdate={props.onUpdateMedia}
            onDetach={props.onDetachMedia}
            onStartRuntime={props.onStartRuntime}
            onPrepareCatalog={props.onPrepareCatalog}
            merchantPreparation={props.merchantPreparation}
            merchantPreparationBinding={props.merchantPreparationBinding}
            onCreateMerchantPreparation={props.onCreateMerchantPreparation}
            onGenerateMerchantScript={props.onGenerateMerchantScript}
            onRegenerateMerchantPart={props.onRegenerateMerchantPart}
            onCancelMerchantScript={props.onCancelMerchantScript}
            onResumeMerchantScript={props.onResumeMerchantScript}
            onReloadMerchantPreparation={props.onReloadMerchantPreparation}
            onSaveMerchantPreparationDrafts={props.onSaveMerchantPreparationDrafts}
            onSubmitMerchantPreparation={props.onSubmitMerchantPreparation}
            onApproveMerchantPreparation={props.onApproveMerchantPreparation}
            onBindMerchantPreparation={props.onBindMerchantPreparation}
            onSelectVoiceProfile={props.onSelectVoiceProfile}
            onRefreshVoiceProfiles={props.onRefreshVoiceProfiles}
            onCreateVoiceProfile={props.onCreateVoiceProfile}
            onDeleteVoiceProfile={props.onDeleteVoiceProfile}
            onContinue={() => {
              setOpenedProjectID("");
              setStep(channelHidden ? 3 : 2);
            }}
          />
        )}

        {step === 2 && selectedStream.platform === "facebook" && (
          <FacebookPreparationStatus
            stream={selectedStream}
            canOperate={canOperate}
            busyAction={busyAction}
            onEnd={() =>
              props.onTransition(
                "stop",
                "Kết thúc phiên đang chuẩn bị từ Studio sau xác nhận hai bước",
              )
            }
            onContinue={() => setStep(3)}
          />
        )}
        {step === 2 && selectedStream.platform !== "facebook" && (
          <StudioChannelStep
            integrations={integrations}
            commentReadiness={snapshotReady ? props.commentReadiness : null}
            runtimeActive={runtimeActive}
            realtimeState={props.realtimeState}
            destinations={destinations}
            selectedDestinationIDs={selectedDestinationIDs}
            canOperate={canOperate}
            busyAction={busyAction}
            onSelectedDestinationIDs={setSelectedDestinationIDs}
            onConnectPlatform={props.onConnectPlatform}
            onCreateDestination={props.onCreateDestination}
            onDeleteDestination={props.onDeleteDestination}
            onContinue={() => setStep(3)}
          />
        )}

        {step === 3 && SCRIPT_FIRST_FLOW && (
          <StudioConnectStep
            stream={selectedStream}
            hostName={castDisplayName}
            media={activeMedia}
            mediaLibrary={props.mediaLibrary}
            sessionAssets={props.sessionAssets}
            runtimeActive={runtimeActive}
            runtimeStartedAt={runtimeSession?.started_at || runtimeSession?.created_at}
            scriptApproved={scriptApproved}
            factsChanged={props.merchantPreparation?.facts_changed === true}
            catalogReady={catalogReady}
            channelReady={channelReady}
            voiceProfileName={
              props.voiceProfiles.find((profile) => profile.id === props.selectedVoiceProfileID)
                ?.display_name
            }
            canOperate={canOperate}
            busyAction={busyAction}
            connect={connect}
            onConnect={() => void runConnect()}
            onBindByHand={() => void runConnect(true)}
            onBackToContent={() => setStep(1)}
            onOpenPreview={props.onOpenPreview}
            onSave={props.onSaveProject}
            onUpload={props.onUploadMedia}
            onAttach={props.onAttachMedia}
            onUpdate={props.onUpdateMedia}
            onDetach={props.onDetachMedia}
            goLive={goLiveControls}
          />
        )}
        {step === 3 && !SCRIPT_FIRST_FLOW && (
          <StudioReviewStep
            stream={selectedStream}
            hostName={castDisplayName}
            media={activeMedia}
            sessionAssets={props.sessionAssets}
            isRuntimeActive={runtimeActive}
            isCatalogReady={catalogReady}
            isChannelReady={channelReady}
            voiceProfileName={
              props.voiceProfiles.find((profile) => profile.id === props.selectedVoiceProfileID)
                ?.display_name
            }
            liveAvatarActive={liveAvatarActive}
            canOperate={canOperate}
            busyAction={busyAction}
            onOpenPreview={props.onOpenPreview}
            onNarrate={props.onLiveAvatarSpeak}
            onInterrupt={props.onInterruptRuntime}
            onContinue={() => setStep(4)}
          />
        )}

        {step === 4 && !SCRIPT_FIRST_FLOW && goLiveControls}
      </div>
    </div>
  );
}

function StudioToolbar({
  streams,
  pageNames,
  selectedStream,
  busyAction,
  onSelectStream,
  onRefresh,
  onNewJourney,
  onProjects,
  creatingNew = false,
  voiceControl,
}: StudioExperienceProps & {
  onNewJourney: () => void;
  onProjects: () => void;
  creatingNew?: boolean;
  voiceControl?: ReactNode;
}) {
  return (
    <header className="studio-toolbar">
      <label>
        <span>Phiên làm việc</span>
        <select
          value={selectedStream.id}
          onChange={(event) => onSelectStream(event.target.value)}
          disabled={creatingNew}
        >
          {streams.map((stream) => (
            <option key={stream.id} value={stream.id}>
              {sessionOptionLabel(stream, pageNames)}
            </option>
          ))}
        </select>
      </label>
      <StatusPill
        label={creatingNew ? "Phiên mới" : streamStatusLabel(selectedStream.status)}
        tone={selectedStream.status === "live" ? "good" : "info"}
      />
      <div className="studio-toolbar-actions">
        {voiceControl}
        <button
          type="button"
          className="studio-secondary-button"
          onClick={onProjects}
          disabled={Boolean(busyAction)}
        >
          <FolderOpen size={16} /> Danh sách phiên
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={onNewJourney}
          disabled={Boolean(busyAction)}
        >
          <Plus size={16} /> Phiên mới
        </button>
        <button
          type="button"
          className="studio-icon-button"
          onClick={onRefresh}
          disabled={Boolean(busyAction)}
          aria-label="Đồng bộ dữ liệu Studio"
          title="Đồng bộ dữ liệu Studio"
        >
          <RefreshCw size={17} />
        </button>
      </div>
    </header>
  );
}

function PermissionBanner() {
  return (
    <div className="studio-permission-banner" role="status">
      <ShieldAlert size={18} />
      <span>
        Bạn đang ở chế độ quan sát. Chỉ chủ sở hữu hoặc quản trị viên mới có thể thay đổi phiên.
      </span>
    </div>
  );
}

function destinationIDsFromStream(
  stream: StreamSession,
  destinations: StudioExperienceProps["destinations"],
) {
  const value = stream.metadata?.broadcast_destination_ids;
  if (!Array.isArray(value)) return [];
  const activeIDs = new Set(
    destinations.filter((item) => item.status === "active").map((item) => item.id),
  );
  return value.filter((item): item is string => typeof item === "string" && activeIDs.has(item));
}

function mostRecentProject(streams: StreamSession[]) {
  return [...streams].sort((left, right) => {
    const liveDelta =
      Number(["live", "paused"].includes(right.status)) -
      Number(["live", "paused"].includes(left.status));
    if (liveDelta) return liveDelta;
    return (
      Date.parse(right.updated_at || right.created_at || right.scheduled_start_at) -
      Date.parse(left.updated_at || left.created_at || left.scheduled_start_at)
    );
  })[0];
}

function voiceSuggestions(
  entryMode: "launcher" | "studio",
  isOnAir: boolean,
  status: StreamSession["status"],
  step: StudioStepIndex,
  channelHidden: boolean,
) {
  if (entryMode === "launcher") return ["Phiên mới", "Mở phiên gần nhất", "Trợ giúp"];
  if (isOnAir) {
    return status === "paused"
      ? ["Tiếp tục livestream", "Mở bình luận", "Ghi hình"]
      : ["Tạm dừng livestream", "Mở bình luận", "Ghi hình"];
  }
  const following = SCRIPT_FIRST_FLOW
    ? ["Bước nội dung", "Bước kênh phát", "Bước lên sóng", "Mở xem trước"]
    : ["Bước nội dung", "Bước kênh phát", "Bước kiểm tra", "Bước sẵn sàng", "Mở xem trước"];
  const nextStep = (channelHidden ? following.filter((_, index) => index !== 1) : following)[
    channelHidden && step > 1 ? step - 1 : step
  ];
  return [nextStep, "Mở phiên", "Đồng bộ"];
}
