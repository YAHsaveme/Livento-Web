import { Brand } from "./site/components/Brand";
import {
  type WorkspaceCapability,
  workspaceCapabilities,
} from "./components/workspace/workspaceCapabilities";
import { canEditAIHost } from "./components/aiHostProfileRules";
import { canEraseClosers } from "./features/order-tracking/adapter";
import { byokAvatarFlag } from "./features/avatar-connections/adapter";
import { customerApi } from "./customer/api";
import { CreditChip } from "./components/CreditChip";
import { CreditSessionSummary } from "./components/CreditSessionSummary";
import { needsTrialMinutes } from "./components/creditState";
import { AccountControls, openWorkspace } from "./components/AccountControls";
import { WorkspaceOnboarding } from "./components/WorkspaceOnboarding";
import { NotificationInbox } from "./features/notifications/NotificationInbox";
import { VerificationPage } from "./site/auth/VerificationPage";
import { SessionHistoryPanel } from "./features/session-history/SessionHistoryPanel";
import { needsAccountVerification } from "./auth/accountVerification";
import { platformAdminMockFlag } from "./features/platform-admin/mockMode";
import { normalizeRoutePath, readStudioEntryIntent, routePaths } from "@livento/web-contract";
import { readAccessToken, subscribeAccessToken } from "./api/transport";
import { redirectToLogin } from "./auth/session";
import { withSignedArtifactUrls } from "./features/studio-actions/sessionBackdrop";
import { restoredPreparationBinding } from "./features/studio-actions/merchantPreparationReadiness";
import { isPlatformToken, platformAdminFlag } from "./features/platform-admin/session";
import { PlatformAdminDashboard } from "./features/platform-admin/PlatformAdminDashboard";
import { NotFoundPage } from "./site/pages/NotFoundPage";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  entitlementExhausted,
  liveCreditForTenant,
  startLiveCreditReads,
  type LiveCreditEntry,
} from "./api/liveCredits";
import { api, type AIRuntimeScriptSetBindingResponse } from "./api";
import { AIHostPanel } from "./components/AIHostPanel";
import { AnalyticsPanel } from "./components/AnalyticsPanel";
import { ActionToast } from "./components/ActionToast";
import { CommandCenter } from "./components/CommandCenter";
import { RescueControls } from "./components/RescueControls";
import {
  merchantOutcomesFlag,
  viewerCountForDisplay,
} from "./features/merchant-outcomes/availability";
import {
  isP0Execution,
  outcomesLiveFor,
  shownExecutions,
} from "./features/studio-actions/executionOutcome";
import { ModuleHeader, Sidebar, TopBar } from "./components/layout";
import { ModerationPanel } from "./components/ModerationPanel";
import { PlatformPanel } from "./components/PlatformPanel";
import { RealtimePanel } from "./components/RealtimePanel";
import { StreamPanel } from "./components/StreamPanel";
import { UsagePanel } from "./components/UsagePanel";
import { WorkspacePanel } from "./components/WorkspacePanel";
import {
  getStudioRoom,
  readOpenSession,
  rememberOpenSession,
  studioRoomEvent,
} from "./studio/openSession";
import { LiveElsewhereBanner, LiveReentryBanner } from "./components/LiveReentryBanner";
import type { PageNames } from "./features/session-list/model";
import {
  liveElsewhere,
  pickWorkspaceID,
  readOtherWorkspaces,
  readLastWorkspace,
  rememberLastWorkspace,
  type LiveElsewhere,
} from "./studio/workspaceMemory";
import {
  ErrorBoundary,
  OptionalDataCard,
  OptionalLoadingCard,
  RealtimeLossBanner,
} from "./studio/StudioFaults";
import {
  STUDIO_START_ERROR,
  createRequestGate,
  createStartupAttempt,
  focusStartupDestination,
  loadAnalyticsStartup,
  loadOptional,
  optionalLabels,
  realtimeLossNotice,
  type OptionalKey,
  type StartupKey,
  analyticsAnswerAction,
  type StartupState,
} from "./studio/startupData";
import { createAnalyticsActions } from "./features/studio-actions/analytics";
import { createBroadcastActions } from "./features/studio-actions/broadcast";
import { createHostsActions } from "./features/studio-actions/hosts";
import { createMediaActions } from "./features/studio-actions/media";
import { createModerationActions } from "./features/studio-actions/moderation";
import {
  fetchApprovalEvents,
  itemsNeedingOutcome,
} from "./features/studio-actions/moderationOutcome";
import { createPlatformsActions } from "./features/studio-actions/platforms";
import { createProjectsActions } from "./features/studio-actions/projects";
import { createRuntimeActions } from "./features/studio-actions/runtime";
import { avatarCreditMessage } from "./features/studio-actions/avatarCreditMessage";
import { createRunAction } from "./features/studio-actions/runAction";
import { addRealtimeEvent } from "./features/studio-actions/realtimeStore";
import { loadBinding } from "./features/merchant-outcomes/pendingCommands";
import {
  catalogPreparationFromSession,
  readStoredVoiceProfileID,
  resolveCommentRelayIngestURL,
  statusOrder,
} from "./features/studio-actions/support";
import { createVoicesActions } from "./features/studio-actions/voices";
import { createWorkspaceActions } from "./features/studio-actions/workspace";
import { defaultFirstRunHost, runFirstRunSetup } from "./features/studio-actions/firstRun";
import { FirstRunSetup } from "./components/FirstRunSetup";
import { StudioAnalyticsConsent } from "./components/StudioAnalyticsConsent";
import { CustomerFeedbackDialog } from "./components/CustomerFeedbackDialog";
import {
  createProductUsageCollector,
  productUsageEnabled,
  productUsageErrorKind,
  readStudioAnalyticsPreference,
  syncStudioAnalyticsConsent,
} from "./analytics/productUsage";
import { ProductsPanel } from "./components/ProductsPanel";
import { withoutWorkspaceParam } from "./features/media-orders/configRetry";
import { MediaOrdersPanel } from "./features/media-orders/MediaOrdersPanel";
import { useMediaOrdersConfig } from "./features/media-orders/useMediaOrdersConfig";
import {
  defaultSessionID,
  defaultTenantID,
  modules,
  artifacts as seedArtifacts,
  aiConfigs as seedConfigs,
  aiHosts as seedHosts,
  members as seedMembers,
  streams as seedStreams,
  workspaces as seedWorkspaces,
} from "./mockData";
import { createTrailingRunner, startSparsePoll } from "./studio/pollPolicy";
import { forgetLastRealtimeEvent, subscribeToLiventoRealtime } from "./realtime/liventoRealtime";
import { liveFollowInstance } from "./features/live-follow/instance";
import { extractFollowEvent } from "./features/live-follow/liveFollow.ts";
import { LiventoLoader } from "./site/components/LiventoLoader";
// Loaded up front (not only with the lazy Studio chunk): the shared sidebar, advanced menu and the --studio-*
// colour fallbacks live in this sheet, so a first screen other than Studio (new account -> Cài đặt) looked
// different until the person opened the Studio tab.
import "./components/studio/guided-studio.scss";
import type {
  ActivityEvent,
  AIRuntimeAvatar,
  AIRuntimeCatalogPreparation,
  AIRuntimeHealth,
  AIRuntimeMediaSource,
  AIRuntimeSession,
  AnalyticsBreakdownItem,
  AnalyticsCostReport,
  AnalyticsLatencyReport,
  AnalyticsMetric,
  AnalyticsOverview,
  AnalyticsTimeSeries,
  AnalyticsViewerReport,
  Artifact,
  BackendModuleKey,
  BroadcastDestination,
  BudgetSummary,
  CommentRelayGrant,
  ConnectionMode,
  LiveAvatarHealth,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  LiveKitEgress,
  MerchantPreparation,
  LiveMetric,
  ModerationQueueEvent,
  ModerationQueueItem,
  AvatarCatalogItem,
  TTSVoiceList,
  Platform,
  PlatformIntegrationStatus,
  PlatformOAuthConnection,
  PlatformRouteResponse,
  RealtimeConnectionState,
  RealtimeEvent,
  RuleEvaluationResult,
  SessionAssetAttachment,
  SessionCommentReadiness,
  StatusEvent,
  StreamSession,
  TTSVoiceProfile,
  WebTrafficReport,
  WorkspaceInvitation,
} from "./types";

const ProfessionalLiveStudio = lazy(() =>
  import("./components/studio/ProfessionalLiveStudio").then((module) => ({
    default: module.ProfessionalLiveStudio,
  })),
);

const visibleListener = (callback: () => void) => {
  const listener = () => {
    if (document.visibilityState === "visible") callback();
  };
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
};

function App() {
  const token = useSyncExternalStore(subscribeAccessToken, readAccessToken);
  // Same-document navigations (verification hand-off, Back/Forward after it) only change the URL:
  // this component reads window.location on render, so each one needs a single re-render kick.
  const [, setRouteTick] = useState(0);
  useEffect(() => {
    const rerender = () => setRouteTick((tick) => tick + 1);
    window.addEventListener("livento:site-route", rerender);
    window.addEventListener("popstate", rerender);
    return () => {
      window.removeEventListener("livento:site-route", rerender);
      window.removeEventListener("popstate", rerender);
    };
  }, []);
  if (normalizeRoutePath(window.location.pathname) === routePaths.platformAdmin) {
    return platformAdminMockFlag() || platformAdminFlag() ? (
      <PlatformAdminDashboard />
    ) : (
      <NotFoundPage />
    );
  }
  if (isPlatformToken(token)) {
    return (
      <main className="studio-gate">
        <section>
          <h1>Không có quyền vận hành doanh nghiệp</h1>
          <p>Mã quản trị hệ thống chỉ được dùng trong bảng theo dõi nội bộ.</p>
        </section>
      </main>
    );
  }
  if (
    new URLSearchParams(window.location.search).get("verify") === "1" ||
    needsAccountVerification(token)
  )
    return <VerificationPage />;
  return <MerchantApp />;
}

function MerchantApp() {
  const [studioPhase, setStudioPhase] = useState<"loading" | "ready" | "setup" | "empty" | "error">(
    "loading",
  );
  const [studioError, setStudioError] = useState("");
  const [startupAttempt, setStartupAttempt] = useState(0);
  const startupStatusRef = useRef<HTMLElement>(null);
  const startupRetryLock = useRef(false);
  useEffect(() => {
    // Warm the lazy Studio chunk while start-up data loads; the same module the Suspense boundary
    // below needs. Without this the Studio tab opened with a second loader after the data gate.
    void import("./components/studio/ProfessionalLiveStudio").catch(() => undefined);
  }, []);
  const [avatarCatalog, setAvatarCatalog] = useState<AvatarCatalogItem[]>([]);
  const [avatarCatalogStatus, setAvatarCatalogStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [ttsVoices, setTTSVoices] = useState<TTSVoiceList>({ voices: [], available: false });
  const [avatarCatalogAttempt, setAvatarCatalogAttempt] = useState(0);
  const [byokAllowed, setByokAllowed] = useState<boolean | undefined>(undefined);
  const [activeTenantID, setActiveTenantID] = useState(defaultTenantID);
  // The open tab lives in the browser history, so Back returns to the previous tab (not to the login
  // page) and a reload stays on the same tab.
  const [activeModule, setActiveModuleState] = useState<BackendModuleKey>(() => {
    const saved = (window.history.state as { livento_module?: string } | null)?.livento_module;
    const requested = new URLSearchParams(window.location.search).get("module");
    return (
      modules.find((item) => item.key === requested)?.key ??
      modules.find((item) => item.key === saved)?.key ??
      "live-studio"
    );
  });
  // Opened from a session (the add-product shortcut or its product link): the products tab can take
  // the person straight back to that session. A visit from the menu carries none of this.
  const [productsEntry, setProductsEntry] = useState<{ add: boolean } | null>(null);
  const moduleRef = useRef(activeModule);
  const setActiveModule = useCallback((next: BackendModuleKey, replace = false) => {
    if (moduleRef.current !== next) {
      // A redirect the app makes by itself must not add a step the person has to Back out of.
      if (replace) window.history.replaceState({ livento_module: next }, "");
      else window.history.pushState({ livento_module: next }, "");
    }
    moduleRef.current = next;
    setActiveModuleState(next);
  }, []);
  useEffect(() => {
    if (activeModule !== "products") setProductsEntry(null);
  }, [activeModule]);
  useEffect(() => {
    // The entry hint chooses the first tab; subsequent navigation is owned by history state.
    const entryURL = new URL(window.location.href);
    entryURL.searchParams.delete("module");
    window.history.replaceState({ livento_module: activeModule }, "", entryURL);
    const onPopState = (event: PopStateEvent) => {
      const saved = (event.state as { livento_module?: string } | null)?.livento_module;
      const key = modules.find((item) => item.key === saved)?.key;
      if (!key) return;
      moduleRef.current = key;
      setActiveModuleState(key);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mediaOrders = useMediaOrdersConfig(activeTenantID, studioPhase === "ready");
  const [analyticsPreference, setAnalyticsPreference] = useState(() =>
    readStudioAnalyticsPreference(api.userID),
  );
  // Server gate: "off" = API disabled/unauthorised/unreachable, so no prompt and no collection.
  const [usageGate, setUsageGate] = useState<"checking" | "on" | "off">("checking");
  const usageUserID = api.userID;
  const [feedbackOpen, setFeedbackOpen] = useState(
    new URLSearchParams(window.location.search).get("feedback") === "1",
  );
  const productUsageRef = useRef<ReturnType<typeof createProductUsageCollector> | null>(null);
  const analyticsRouteRef = useRef(activeModule);
  analyticsRouteRef.current = activeModule;
  useEffect(() => {
    const update = () => setAnalyticsPreference(readStudioAnalyticsPreference(usageUserID));
    window.addEventListener("storage", update);
    window.addEventListener("livento:studio-analytics-preference", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("livento:studio-analytics-preference", update);
    };
  }, [usageUserID]);
  useEffect(() => {
    setAnalyticsPreference(readStudioAnalyticsPreference(usageUserID));
    if (!productUsageEnabled() || studioPhase !== "ready" || !usageUserID) return;
    let current = true;
    void syncStudioAnalyticsConsent(api).then((gate) => {
      if (!current) return;
      setUsageGate(gate);
      setAnalyticsPreference(readStudioAnalyticsPreference(usageUserID));
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioPhase, usageUserID]);
  useEffect(() => {
    if (
      !productUsageEnabled() ||
      usageGate !== "on" ||
      studioPhase !== "ready" ||
      !activeTenantID ||
      analyticsPreference !== "granted"
    )
      return;
    const collector = createProductUsageCollector({
      userID: usageUserID,
      initialRouteKey: analyticsRouteRef.current,
      send: (events) =>
        api
          .request(`/workspaces/${activeTenantID}/analytics/product-usage/events`, {
            method: "POST",
            body: { events },
            optional: true,
          })
          .catch((error: unknown) => {
            if (productUsageErrorKind(error) === "off") setUsageGate("off");
          }),
    });
    productUsageRef.current = collector;
    return () => {
      collector.destroy();
      productUsageRef.current = null;
    };
  }, [studioPhase, activeTenantID, analyticsPreference, usageGate, usageUserID]);
  useEffect(() => {
    productUsageRef.current?.trackScreen(activeModule);
  }, [activeModule, studioPhase, activeTenantID, analyticsPreference]);
  useEffect(() => {
    if (studioPhase !== "ready" || !activeTenantID) return;
    let current = true;
    setAvatarCatalogStatus("loading");
    api
      .listAvatarCatalog(activeTenantID)
      .then((items) => {
        if (!current) return;
        setAvatarCatalog(items);
        setAvatarCatalogStatus("ready");
        // Only to label tenant BYOK avatars; unknown (flag off, no such avatar, read error) = no label.
        setByokAllowed(undefined);
        if (byokAvatarFlag() && items.some((item) => item.custom === true))
          api
            .getAvatarConnections(activeTenantID)
            .then((list) => current && setByokAllowed(list.byok_allowed))
            .catch(() => undefined);
      })
      .catch(() => {
        // Not a silent fallback: the merchant must know which presenter the session will use.
        if (!current) return;
        setAvatarCatalog([]);
        setAvatarCatalogStatus("error");
      });
    return () => {
      current = false;
    };
  }, [studioPhase, activeTenantID, avatarCatalogAttempt]);
  useEffect(() => {
    // A new workspace never shows the previous workspace's voices while its own list loads.
    setTTSVoices({ voices: [], available: false });
    if (studioPhase !== "ready" || !activeTenantID) return;
    let current = true;
    api
      .listTTSVoices(activeTenantID)
      .then((list) => current && setTTSVoices(list))
      .catch(() => current && setTTSVoices({ voices: [], available: false }));
    return () => {
      current = false;
    };
  }, [studioPhase, activeTenantID]);
  const [connection, setConnection] = useState<ConnectionMode>("checking");
  const [workspaces, setWorkspaces] = useState(seedWorkspaces);
  const [members, setMembers] = useState(seedMembers);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [canFirstRun, setCanFirstRun] = useState(false);
  const [firstRunError, setFirstRunError] = useState("");
  const firstRunLock = useRef(false);
  const [firstRunBusy, setFirstRunBusy] = useState(false);
  const [hosts, setHosts] = useState(seedHosts);
  const [configs, setConfigs] = useState(seedConfigs);
  const [streams, setStreams] = useState(seedStreams);
  const [selectedStreamID, setSelectedStreamID] = useState(defaultSessionID);
  const [streamEvents, setStreamEvents] = useState<StatusEvent[]>([]);
  const [moderationItems, setModerationItems] = useState<ModerationQueueItem[]>([]);
  const [approvalEvents, setApprovalEvents] = useState<Record<string, ModerationQueueEvent[]>>({});
  const [, setArtifacts] = useState<Artifact[]>(seedArtifacts);
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(null);
  // P0-FB-021 D1: new behavior needs the Web flag AND the backend capability merchant.outcomes.v1
  // seen on this stream's execution read. Anything else keeps the pre-021 behavior.
  const [liveCreditEntry, setLiveCreditEntry] = useState<LiveCreditEntry | null>(null);
  const [creditAttempt, setCreditAttempt] = useState(0);
  // Data read for another workspace reads as loading until this workspace answers.
  const liveCredit = liveCreditForTenant(liveCreditEntry, activeTenantID);
  // True when the reports could not be read, so demo numbers are never shown as the shop's own.
  // No demo numbers as initial state: until a report is read it is null ("chưa có dữ liệu").
  const [analyticsOverview, setAnalyticsOverview] = useState<AnalyticsOverview | null>(null);
  const [analyticsSeries, setAnalyticsSeries] = useState<AnalyticsTimeSeries | null>(null);
  const [analyticsUsage, setAnalyticsUsage] = useState<AnalyticsBreakdownItem[] | null>(null);
  const [analyticsPlatforms, setAnalyticsPlatforms] = useState<AnalyticsBreakdownItem[] | null>(
    null,
  );
  const [analyticsViewers, setAnalyticsViewers] = useState<AnalyticsViewerReport | null>(null);
  const [analyticsLatency, setAnalyticsLatency] = useState<AnalyticsLatencyReport | null>(null);
  const [analyticsCost, setAnalyticsCost] = useState<AnalyticsCostReport | null>(null);
  // Per optional part: "loading" until it answers, "error" when it failed or timed out, absent = ready.
  const [optionalState, setOptionalState] = useState<Partial<Record<StartupKey, StartupState>>>({});
  const optionalGate = useRef(createRequestGate());
  const [analyticsWebTraffic, setAnalyticsWebTraffic] = useState<WebTrafficReport | "error" | null>(
    null,
  );
  const [analyticsMetric, setAnalyticsMetric] = useState<AnalyticsMetric>("engagements");
  // Activity is kept per workspace|session so A -> B -> A returns A's own timeline.
  const [activityMap, setActivityMap] = useState<Record<string, ActivityEvent[]>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [toastError, setToastError] = useState(false);
  useEffect(() => {
    setToast("");
    setToastError(false);
  }, [activeTenantID, selectedStreamID]);
  useEffect(() => {
    if (studioPhase !== "ready" || !activeTenantID || !selectedStreamID) return;
    let current = true;
    void api
      .listStreamEvents(activeTenantID, selectedStreamID)
      .then((history) => {
        if (!current) return;
        setStreamEvents((known) => {
          const ids = new Set(known.map((event) => event.id));
          return [...known, ...history.filter((event) => !ids.has(event.id))];
        });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [studioPhase, activeTenantID, selectedStreamID]);
  // Live re-entry: which room is on screen, Page names for session labels, and a sparse list refresh
  // so a live session shows (or stops showing) in the banner while the person works elsewhere.
  const [, setRoomTick] = useState(0);
  const [enterNonce, setEnterNonce] = useState(0);
  const [pageNames, setPageNames] = useState<PageNames>({});
  useEffect(() => {
    const changed = () => setRoomTick((value) => value + 1);
    window.addEventListener(studioRoomEvent, changed);
    return () => window.removeEventListener(studioRoomEvent, changed);
  }, []);
  useEffect(() => {
    if (studioPhase !== "ready" || !activeTenantID || connection === "mock") return;
    let current = true;
    setPageNames({});
    // Optional: without names the labels fall back to platform + last 4 characters of the account id.
    api
      .listPlatformConnections(activeTenantID, "facebook")
      .then((items) => {
        if (!current) return;
        const names: PageNames = {};
        for (const item of items) {
          if (!item.account_name) continue;
          names[item.id] = item.account_name;
          if (item.external_account_id) names[item.external_account_id] = item.account_name;
        }
        setPageNames(names);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [studioPhase, connection, activeTenantID]);
  useEffect(() => {
    if (studioPhase !== "ready" || !activeTenantID || connection === "mock") return;
    let current = true;
    const stop = startSparsePoll({
      baseMs: 45_000,
      hidden: () => document.visibilityState === "hidden",
      onShow: visibleListener,
      // A failure (slow, 429) throws so the poll backs off; the screen keeps what it has, no false error.
      read: async () => {
        const fresh = await api.listStreams(activeTenantID);
        if (!current) return;
        setStreams((list) => {
          const known = new Set(list.map((item) => item.id));
          // The selected session has its own, faster poll; take server truth for the others.
          const byID = new Map(fresh.map((item) => [item.id, item]));
          return [
            ...list.map((item) =>
              item.id !== selectedStreamIDRef.current && byID.has(item.id)
                ? (byID.get(item.id) as StreamSession)
                : item,
            ),
            ...fresh.filter((item) => !known.has(item.id)),
          ];
        });
      },
    });
    return () => {
      current = false;
      stop();
    };
  }, [studioPhase, connection, activeTenantID]);
  // Another workspace of this user may have a live session; only suggest it, never switch on our own.
  const [elsewhere, setElsewhere] = useState<LiveElsewhere[]>([]);
  const [elsewhereHidden, setElsewhereHidden] = useState(false);
  // Keyed by the ids (not the array), so a new array with the same workspaces never re-reads.
  const workspaceIDsKey = workspaces
    .map((workspace) => workspace.id)
    .sort()
    .join(",");
  useEffect(() => {
    setElsewhere([]);
    if (studioPhase !== "ready" || !activeTenantID || connection === "mock") return;
    const others = workspaces.filter((workspace) => workspace.id !== activeTenantID).slice(0, 6);
    if (!others.length) return;
    let current = true;
    const stop = startSparsePoll({
      baseMs: 60_000,
      immediate: true,
      hidden: () => document.visibilityState === "hidden",
      onShow: visibleListener,
      // One workspace at a time: never a burst; a 429 (or every read failing) makes the poll back off.
      read: async () => {
        const { found, failure } = await readOtherWorkspaces(
          others,
          (id) => api.listStreams(id),
          () => current,
        );
        if (!current) return;
        if (found.length || !failure) setElsewhere(liveElsewhere(found, activeTenantID));
        if (failure && (!found.length || (failure as { status?: number }).status === 429))
          throw failure;
      },
    });
    return () => {
      current = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- workspaceIDsKey stands for `workspaces`
  }, [studioPhase, connection, activeTenantID, workspaceIDsKey]);
  function enterLiveRoom(sessionID: string) {
    rememberOpenSession(sessionID);
    setSelectedStreamID(sessionID);
    setEnterNonce((value) => value + 1);
    setActiveModule("live-studio");
  }
  useEffect(() => {
    const open = () => setFeedbackOpen(true);
    window.addEventListener("livento:open-feedback", open);
    return () => window.removeEventListener("livento:open-feedback", open);
  }, []);
  const [moderationResult, setModerationResult] = useState<RuleEvaluationResult | null>(null);
  const [platformResult, setPlatformResult] = useState<PlatformRouteResponse | null>(null);
  const [platformIntegrations, setPlatformIntegrations] = useState<PlatformIntegrationStatus[]>([]);
  const [platformConnections, setPlatformConnections] = useState<PlatformOAuthConnection[]>([]);
  const [platformConnectionsLoading, setPlatformConnectionsLoading] = useState(false);
  const [platformConnectionsError, setPlatformConnectionsError] = useState("");
  const [platformConnectionsVersion, setPlatformConnectionsVersion] = useState(0);
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>("facebook");
  const [scriptText, setScriptText] = useState("");
  const [moderationText, setModerationText] = useState("");
  const [platformComment, setPlatformComment] = useState("");
  const [volume, setVolume] = useState(72);
  const [backgroundMusic, setBackgroundMusic] = useState(true);
  const [runtimeHealth, setRuntimeHealth] = useState<AIRuntimeHealth | null>(null);
  const [runtimeSession, setRuntimeSession] = useState<AIRuntimeSession | null>(null);
  const [studioSnapshotSessionID, setStudioSnapshotSessionID] = useState("");
  const [runtimeAvatars, setRuntimeAvatars] = useState<AIRuntimeAvatar[]>([]);
  const [runtimeCatalog, setRuntimeCatalog] = useState<AIRuntimeCatalogPreparation | null>(null);
  const [merchantPreparation, setMerchantPreparation] = useState<MerchantPreparation | null>(null);
  const [merchantPreparationBinding, setMerchantPreparationBinding] =
    useState<AIRuntimeScriptSetBindingResponse | null>(null);
  const [selectedAvatarID, setSelectedAvatarID] = useState("");
  const [runtimeMediaSources, setRuntimeMediaSources] = useState<AIRuntimeMediaSource[]>([]);
  const [liveAvatarHealth, setLiveAvatarHealth] = useState<LiveAvatarHealth | null>(null);
  const [liveAvatarSession, setLiveAvatarSession] = useState<LiveAvatarSession | null>(null);
  const [liveAvatarMediaToken, setLiveAvatarMediaToken] = useState<LiveAvatarMediaToken | null>(
    null,
  );
  const [voiceProfiles, setVoiceProfiles] = useState<TTSVoiceProfile[]>([]);
  const [voiceProfilesState, setVoiceProfilesState] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [selectedVoiceProfileID, setSelectedVoiceProfileID] = useState("");
  // Kept per workspace|session: the stream resumes from last_event_id, so A -> B -> A must not drop A's.
  const [realtimeMap, setRealtimeMap] = useState<Record<string, RealtimeEvent[]>>({});
  const [realtimeState, setRealtimeState] = useState<RealtimeConnectionState>("idle");
  const [realtimeDetail, setRealtimeDetail] = useState("");
  const [liveKitEgress, setLiveKitEgress] = useState<LiveKitEgress[]>([]);
  const [broadcastDestinations, setBroadcastDestinations] = useState<BroadcastDestination[]>([]);
  const [commentRelayGrants, setCommentRelayGrants] = useState<CommentRelayGrant[]>([]);
  const [commentReadiness, setCommentReadiness] = useState<SessionCommentReadiness | null>(null);
  const [studioMedia, setStudioMedia] = useState<Artifact[]>([]);
  const [studioAssets, setStudioAssets] = useState<SessionAssetAttachment[]>([]);
  const signedStudioAssets = useMemo(
    () => withSignedArtifactUrls(studioAssets, studioMedia),
    [studioAssets, studioMedia],
  );
  const guidedCreateAttemptRef = useRef<{
    signature: string;
    key: string;
    body: Partial<StreamSession>;
  } | null>(null);

  const selectedStreamIDRef = useRef(selectedStreamID);
  selectedStreamIDRef.current = selectedStreamID;
  const selectedStream = streams.find((stream) => stream.id === selectedStreamID) || streams[0];
  const activityKey = `${activeTenantID}|${selectedStream.id}`;
  const activity = activityMap[activityKey] ?? [];
  const realtimeEvents = realtimeMap[activityKey] ?? [];
  const realtimeMapRef = useRef(realtimeMap);
  realtimeMapRef.current = realtimeMap;
  const activeHost = hosts.find((host) => host.id === selectedStream.ai_host_id) || hosts[0];
  const activeConfig =
    configs.find((config) => config.id === selectedStream.ai_host_config_id) || configs[0];
  const activeModuleMeta = modules.find((item) => item.key === activeModule) || modules[0];
  const activeMember =
    members.find(
      (member) => member.tenant_id === activeTenantID && member.user_id === api.userID,
    ) ?? null;
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeTenantID) ?? null;
  const currentRole = activeMember?.role;
  const capabilities = workspaceCapabilities(currentRole);
  const can = (capability: WorkspaceCapability) =>
    connection === "mock" || capabilities.has(capability);
  // Shared operator surfaces expose all four write families.
  const canOperate =
    can("stream.manage") &&
    can("aiRuntime.operate") &&
    can("platform.manage") &&
    can("aiHost.edit");

  const studioMetrics = useMemo<LiveMetric[]>(() => {
    const liveCount = streams.filter((stream) => stream.status === "live").length;
    const pendingModeration = moderationItems.filter((item) => item.status === "pending").length;
    const readyPlatforms = platformIntegrations.filter((item) => item.state === "connected").length;
    return [
      {
        label: "Phiên đang trực tiếp",
        value: String(liveCount),
        change: `${streams.length} phiên của không gian làm việc`,
        tone: liveCount > 0 ? "good" : "info",
      },
      {
        label: "Người dẫn AI",
        value: String(hosts.length),
        change: `${configs.length} phiên bản cấu hình`,
        tone: "info",
      },
      {
        label: "Hàng đợi kiểm duyệt",
        value: String(pendingModeration),
        change: "Nội dung đang chờ đội ngũ xem lại",
        tone: pendingModeration > 0 ? "warn" : "good",
      },
      {
        label: "Nền tảng sẵn sàng",
        value: String(readyPlatforms),
        change: `${platformIntegrations.length} kết nối đã kiểm tra`,
        tone: readyPlatforms > 0 ? "good" : "warn",
      },
    ];
  }, [configs.length, hosts.length, moderationItems, platformIntegrations, streams]);

  // One tenant-scoped server balance for every Studio surface. Never predict consumption.
  // One shared discovery: the same store the command senders read (a second App-only fetch
  // could diverge from RescueControls and flip the slice per component).
  useSyncExternalStore(shownExecutions.subscribe, shownExecutions.version);
  const outcomesLive = outcomesLiveFor(
    merchantOutcomesFlag(),
    shownExecutions,
    activeTenantID,
    selectedStream.id,
  );
  const [creditPlan, setCreditPlan] = useState<{
    tenantID: string;
    free: boolean;
    active: boolean;
  } | null>(null);
  useEffect(() => {
    if (!activeTenantID || !["ready", "setup"].includes(studioPhase)) return;
    let current = true;
    void customerApi
      .getEntitlements(activeTenantID)
      .then((plan) => {
        if (current)
          setCreditPlan({
            tenantID: activeTenantID,
            free: plan.plan_code === "free",
            active: plan.plan_code !== "free" && plan.status === "active",
          });
      })
      .catch(() => {
        if (current) setCreditPlan(null);
      });
    return () => {
      current = false;
    };
  }, [activeTenantID, studioPhase]);
  const creditLive = streams.some((stream) => ["live", "ending", "paused"].includes(stream.status));
  useEffect(() => {
    if (!activeTenantID || !["ready", "setup"].includes(studioPhase)) return;
    const tenantID = activeTenantID;
    return startLiveCreditReads({
      read: () => api.getLiveCreditSummary(tenantID, true),
      onState: (state) =>
        setLiveCreditEntry({ tenantID, state, updatedAt: new Date().toISOString() }),
      intervalMs: creditLive ? 15_000 : undefined,
      listen: (refresh) => {
        const onVisible = () => {
          if (document.visibilityState === "visible") refresh();
        };
        window.addEventListener("focus", refresh);
        window.addEventListener("livento:credit-updated", refresh);
        const onStorage = (event: StorageEvent) => {
          if (event.key === "livento.credit.updated") refresh();
        };
        window.addEventListener("storage", onStorage);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
          window.removeEventListener("focus", refresh);
          window.removeEventListener("livento:credit-updated", refresh);
          window.removeEventListener("storage", onStorage);
          document.removeEventListener("visibilitychange", onVisible);
        };
      },
    });
  }, [activeTenantID, studioPhase, creditAttempt, selectedStream.status, creditLive]);

  // P0-FB-015: read the audit trail of approved chat items so an approval that was
  // never delivered is shown truthfully. Re-read on each visit to the module.
  useEffect(() => {
    if (activeModule !== "moderation" || !activeTenantID) return;
    const wanted = itemsNeedingOutcome(moderationItems, approvalEvents);
    if (wanted.length === 0) return;
    let current = true;
    void fetchApprovalEvents(
      (id) => api.listModerationQueueEvents(activeTenantID, id),
      wanted,
    ).then((loaded) => {
      if (current && Object.keys(loaded).length > 0)
        setApprovalEvents((known) => ({ ...known, ...loaded }));
    });
    return () => {
      current = false;
    };
    // approvalEvents is deliberately not a dependency: re-reading happens per visit/item change.
  }, [activeModule, activeTenantID, moderationItems]);

  const liveReadiness = useMemo(() => {
    const statusIndex = statusOrder.indexOf(selectedStream.status);
    return Math.max(12, Math.round(((statusIndex + 1) / statusOrder.length) * 100));
  }, [selectedStream.status]);

  useEffect(() => {
    startupRetryLock.current = false;
    const attempt = createStartupAttempt(() => {
      optionalGate.current.invalidate();
      setStudioError(STUDIO_START_ERROR);
      setConnection("error");
      setStudioPhase("error");
    });
    async function loadInitialState() {
      try {
        // healthz and the cookie refresh are independent reads: start them together. The gateway
        // answer still decides what happens next; the refresh only supplies the token or the
        // signed-out signal. A refresh network failure rejects today and rejects tomorrow (only
        // with a "connected" gateway, where the same throw path as before is taken).
        const gatewayRead = api.checkGateway();
        const sessionRead = api.token
          ? Promise.resolve(true)
          : api.refreshSession().catch((error: unknown) => ({ error }));
        const [mode, session] = await Promise.all([gatewayRead, sessionRead]);
        if (!attempt.current()) return;
        setConnection(mode);
        if (mode === "error")
          throw new Error("LIVENTO tạm thời chưa thể kết nối. Vui lòng thử lại sau.");
        if (mode !== "mock") {
          if (typeof session === "object") throw session.error;
          if (!session) {
            if (!attempt.current()) return;
            redirectToLogin();
            return;
          }
        }
        if (!attempt.current()) return;
        const workspaceList = await api.listWorkspaces();
        if (!attempt.current()) return;
        setWorkspaces(workspaceList);
        const entryContext = readStudioEntryIntent(window.location.search);
        // A new tab or device opens the workspace this user used last (if still theirs), not the first.
        const tenantID = pickWorkspaceID(workspaceList, {
          entry: entryContext.workspaceID,
          tab: window.sessionStorage.getItem("livento.studio.workspace"),
          last: readLastWorkspace(window.localStorage, api.userID),
        });
        if (!tenantID) {
          setStudioPhase("empty");
          return;
        }
        setActiveTenantID(tenantID);
        window.sessionStorage.setItem("livento.studio.workspace", tenantID);
        rememberLastWorkspace(window.localStorage, api.userID, tenantID);
        // The payment return link's ?workspace= is spent now; keeping it would pin this workspace on every reload.
        window.history.replaceState(
          window.history.state,
          "",
          withoutWorkspaceParam(window.location.href),
        );
        // Essential: Studio cannot open without these. Optional parts load on their own (see
        // runOptional) and never block opening.
        for (const key of ["moderation", "budget", "integrations"] as const)
          runOptional(key, tenantID);
        const [memberList, hostList, streamList] = await Promise.all([
          api.listMembers(tenantID),
          api.listAIHosts(tenantID),
          api.listStreams(tenantID),
        ]);
        if (!attempt.current()) return;
        const firstHost = hostList[0];
        const rememberedID = readOpenSession();
        const firstStream =
          streamList.find((stream) => stream.id === entryContext.projectID) ||
          streamList.find(
            (stream) =>
              stream.id === rememberedID &&
              !["ended", "canceled", "failed"].includes(stream.status),
          ) ||
          streamList[0];
        const configList = (
          await Promise.all(hostList.map((host) => api.listAIConfigs(tenantID, host.id)))
        ).flat();
        if (!attempt.current()) return;
        const currentRole = memberList.find((member) => member.user_id === api.userID)?.role;
        const invitationList =
          currentRole === "owner" || currentRole === "admin"
            ? await api.listInvitations(tenantID)
            : [];
        if (!attempt.current()) return;
        if (
          !firstHost ||
          !firstStream ||
          !configList.some((config) => config.status === "active")
        ) {
          setMembers(memberList);
          setInvitations(invitationList);
          setCanFirstRun(currentRole === "owner" || currentRole === "admin");
          setConnection(api.mode);
          setActiveModule("workspace", true);
          setStudioPhase("setup");
          return;
        }
        setMembers(memberList);
        setInvitations(invitationList);
        setHosts(hostList);
        setConfigs(configList);
        setStreams(streamList);
        setSelectedStreamID(firstStream.id);
        selectedStreamIDRef.current = firstStream.id; // the start-up read below compares against it before the next render
        setArtifacts([]);
        setConnection(api.mode);
        setStudioPhase("ready");
        runAnalyticsStartup(tenantID, firstStream.id);
        addActivity(
          "Đồng bộ bảng điều phối",
          "Dữ liệu quản lý đã được cập nhật.",
          "frontend",
          "good",
        );
      } catch {
        if (!attempt.current()) return;
        optionalGate.current.invalidate();
        setStudioError(STUDIO_START_ERROR);
        setConnection("error");
        setStudioPhase("error");
      } finally {
        attempt.finish();
      }
    }
    void loadInitialState();
    return () => {
      attempt.cancel();
      optionalGate.current.invalidate();
    };
  }, [startupAttempt]);

  useEffect(() => {
    if (startupAttempt === 0) return;
    const focused = document.activeElement;
    // Do not take focus back if the person moved to another control while waiting.
    if (focused !== document.body && !startupStatusRef.current?.contains(focused)) return;
    if (studioPhase === "loading" || studioPhase === "error") startupStatusRef.current?.focus();
    else {
      focusStartupDestination(document);
    }
  }, [startupAttempt, studioPhase]);

  useEffect(() => {
    let active = true;
    const integration = platformIntegrations.find((item) => item.platform.id === selectedPlatform);
    setPlatformConnections([]);
    setPlatformConnectionsError("");
    setPlatformConnectionsLoading(false);
    if (!activeTenantID || !integration?.oauth_adapter_available || studioPhase === "loading") {
      setPlatformConnections([]);
      return () => {
        active = false;
      };
    }
    setPlatformConnectionsLoading(true);
    api
      .listPlatformConnections(activeTenantID, selectedPlatform)
      .then((items) => {
        if (active) setPlatformConnections(items);
      })
      .catch(() => {
        if (active) setPlatformConnectionsError("Không thể tải tài khoản đã kết nối. Hãy thử lại.");
      })
      .finally(() => {
        if (active) setPlatformConnectionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    activeTenantID,
    selectedPlatform,
    studioPhase,
    platformIntegrations,
    platformConnectionsVersion,
  ]);

  useEffect(() => {
    if (studioPhase !== "ready" || !activeTenantID || !selectedStreamID) return;
    let mounted = true;
    setRuntimeMediaSources([]);
    setRuntimeCatalog(null);
    setMerchantPreparation(null);
    setMerchantPreparationBinding(null);
    setRuntimeSession(null);
    setLiveAvatarMediaToken(null);
    setLiveAvatarSession(null);
    setVoiceProfilesState("loading");
    setLiveKitEgress([]);
    setCommentReadiness(null);
    setStudioSnapshotSessionID("");
    void fetchStudioSnapshot(activeTenantID, selectedStreamID, activeHost.id).then((snapshot) => {
      if (!mounted) return;
      applyStudioSnapshot(snapshot);
    });
    return () => {
      mounted = false;
    };
  }, [studioPhase, activeTenantID, selectedStreamID, activeHost.id]);

  useEffect(() => {
    if (studioPhase !== "ready" || !activeTenantID || !selectedStreamID) return;
    let active = true;
    const timer = window.setInterval(() => {
      void api
        .getSessionCommentReadiness(activeTenantID, selectedStreamID)
        .then((result) => {
          if (active) setCommentReadiness(result);
        })
        .catch(() => undefined);
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [studioPhase, activeTenantID, selectedStreamID]);

  // The shown session follows the server: a live session that ends or fails (e.g. the speech
  // service dropped) must turn the screen into its ended state instead of keeping live controls.
  useEffect(() => {
    if (studioPhase !== "ready" || connection === "mock" || !activeTenantID || !selectedStreamID) {
      return;
    }
    let active = true;
    const timer = window.setInterval(() => {
      void api
        .getStream(activeTenantID, selectedStreamID)
        .then((fresh) => {
          if (!active) return;
          // Only an end state is taken from a poll: a slow answer that still says "live" must
          // never reopen the controls after the person stopped the session.
          const ended = ["ended", "failed", "canceled"];
          if (!ended.includes(fresh.status)) return;
          setStreams((current) =>
            current.map((item) =>
              item.id === fresh.id && !ended.includes(item.status) ? fresh : item,
            ),
          );
        })
        .catch(() => undefined);
    }, 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [studioPhase, connection, activeTenantID, selectedStreamID]);

  useEffect(() => {
    if (studioPhase !== "ready" || connection === "mock" || !activeTenantID || !selectedStreamID) {
      setRealtimeState(connection === "mock" ? "idle" : "closed");
      return;
    }
    let wasConnected = false;
    const controlReads = createTrailingRunner(1_000);
    // After a reload the buffer is empty but the stored resume point is not: replay from the start
    // (events are merged by event_id, so nothing doubles) instead of losing the earlier chat.
    if (!realtimeMapRef.current[`${activeTenantID}|${selectedStreamID}`]?.length)
      forgetLastRealtimeEvent(activeTenantID, selectedStreamID);
    const subscription = subscribeToLiventoRealtime(api, {
      tenantID: activeTenantID,
      sessionID: selectedStreamID,
      onGap: () => liveFollowInstance?.resync(),
      onState: (state, detail) => {
        setRealtimeState(state);
        if (detail) setRealtimeDetail(detail);
        // Events may have been lost while the stream was down: read the state again.
        if (state === "connected" && wasConnected) liveFollowInstance?.resync();
        if (state === "connected") wasConnected = true;
      },
      onEvent: (event) => {
        // live_follow facts feed their own store, never the chat/feed buffers.
        if (extractFollowEvent(event)) {
          liveFollowInstance?.ingest(event);
          return;
        }
        setRealtimeMap((all) =>
          addRealtimeEvent(all, `${activeTenantID}|${selectedStreamID}`, event),
        );
        if (event.event_type === "ai.runtime.control.event") {
          // A replay after a reload can carry many of these: one read per second per session is enough.
          controlReads.schedule(`${activeTenantID}|${selectedStreamID}`, () => {
            void api
              .getAIRuntimeSession(activeTenantID, selectedStreamID)
              .then(setRuntimeSession)
              .catch(() => undefined);
          });
        }
      },
    });
    return () => {
      controlReads.cancel();
      subscription.close();
    };
  }, [studioPhase, connection, activeTenantID, selectedStreamID]);

  // Live follow only runs while the shown session is live; any other state resets it clean.
  const followLive = ["live", "paused", "ending"].includes(selectedStream.status);
  useEffect(() => {
    if (!liveFollowInstance) return;
    const active =
      studioPhase === "ready" && connection !== "mock" && activeTenantID && selectedStreamID;
    liveFollowInstance.reset(
      active && followLive ? { tenantID: activeTenantID, sessionID: selectedStreamID } : null,
    );
    if (!active || !followLive) return;
    const wake = () => document.visibilityState === "visible" && liveFollowInstance?.resync();
    document.addEventListener("visibilitychange", wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      liveFollowInstance?.reset(null);
    };
  }, [studioPhase, connection, activeTenantID, selectedStreamID, followLive]);

  function runOptional(key: OptionalKey, tenantID: string) {
    const current = optionalGate.current.begin(key);
    setOptionalState((known) => ({ ...known, [key]: "loading" }));
    const done = (ok: boolean) =>
      setOptionalState((known) => ({ ...known, [key]: ok ? undefined : "error" }));
    if (key === "moderation")
      void loadOptional(api, tenantID, key).then((r) => {
        if (!current()) return;
        if (r.ok) setModerationItems(r.value.items);
        done(r.ok);
      });
    else if (key === "budget")
      void loadOptional(api, tenantID, key).then((r) => {
        if (!current()) return;
        if (r.ok) setBudgetSummary(r.value);
        done(r.ok);
      });
    else
      void loadOptional(api, tenantID, key).then((r) => {
        if (!current()) return;
        if (r.ok) setPlatformIntegrations(r.value.items);
        done(r.ok);
      });
  }

  function runAnalyticsStartup(tenantID: string, streamID: string) {
    const current = optionalGate.current.begin("analytics");
    setOptionalState((known) => ({ ...known, analytics: "loading" }));
    void loadAnalyticsStartup(api, tenantID, streamID).then((r) => {
      const action = analyticsAnswerAction(current(), streamID, selectedStreamIDRef.current);
      if (action === "drop") return;
      if (action === "refetch") {
        // The person switched stream while this was loading: re-read for the stream now selected.
        runAnalyticsStartup(tenantID, selectedStreamIDRef.current);
        return;
      }
      if (r.events) setStreamEvents(r.events);
      if (r.overview) setAnalyticsOverview(r.overview);
      if (r.series) setAnalyticsSeries(r.series);
      if (r.usage) setAnalyticsUsage(r.usage);
      if (r.platforms) setAnalyticsPlatforms(r.platforms);
      if (r.viewers) setAnalyticsViewers(r.viewers);
      if (r.latency) setAnalyticsLatency(r.latency);
      if (r.cost) setAnalyticsCost(r.cost);
      setAnalyticsWebTraffic(r.webTraffic);
      setOptionalState((known) => ({
        ...known,
        analytics: api.mode !== "mock" && r.missing ? "error" : undefined,
      }));
    });
  }

  function retryOptional(key: OptionalKey) {
    runOptional(key, activeTenantID);
  }

  function optionalCard(key: OptionalKey) {
    if (optionalState[key] === "loading")
      return <OptionalLoadingCard label={optionalLabels[key]} />;
    return <OptionalDataCard label={optionalLabels[key]} onRetry={() => retryOptional(key)} />;
  }

  function addActivity(
    title: string,
    detail: string,
    source: string,
    tone: ActivityEvent["tone"] = "info",
  ) {
    const now = new Date();
    const key = contextRef.current;
    setActivityMap((all) => ({
      ...all,
      [key]: [
        {
          id: `act-${now.getTime()}`,
          at: now.toISOString(),
          title,
          detail,
          source,
          tone,
        },
        ...(all[key] ?? []).slice(0, 8),
      ],
    }));
  }

  // The context the operator is looking at now (workspace + session). Read live by fenced
  // actions so a late completion for another session cannot write into this one.
  const contextRef = useRef("");
  contextRef.current = `${activeTenantID}|${selectedStream.id}`;
  const streamRef = useRef("");
  streamRef.current = selectedStream.id;
  const runAction = createRunAction({
    getContext: () => contextRef.current,
    getGeneration: () => shownExecutions.generationOf(streamRef.current),
    setBusyAction,
    setToast,
    setToastError,
    addActivity,
    setConnection: () => setConnection(api.mode),
  });

  function upsertStream(updated: StreamSession) {
    setStreams((current) => current.map((stream) => (stream.id === updated.id ? updated : stream)));
    setSelectedStreamID(updated.id);
  }

  async function fetchStudioSnapshot(tenantID: string, sessionID: string, aiHostID: string) {
    setVoiceProfilesState("loading");
    const [
      health,
      runtime,
      avatars,
      egress,
      viewerSnapshot,
      destinations,
      relayGrants,
      commentPath,
      avatarHealth,
      avatarSession,
      mediaLibrary,
      sessionAssets,
      runtimeMedia,
      voiceProfileList,
      preparation,
    ] = await Promise.allSettled([
      api.getAIRuntimeHealth(tenantID),
      api.getAIRuntimeSession(tenantID, sessionID),
      api.listAIRuntimeAvatars(tenantID, aiHostID),
      api.listLiveKitEgress(tenantID, sessionID, true),
      api.getAnalyticsViewers(tenantID, sessionID),
      api.listBroadcastDestinations(tenantID),
      can("platform.manage")
        ? api.listCommentRelayGrants(tenantID, sessionID)
        : Promise.resolve([]),
      api.getSessionCommentReadiness(tenantID, sessionID),
      api.getLiveAvatarHealth(tenantID),
      api.getLiveAvatarSession(tenantID, sessionID),
      api.listStudioMedia(tenantID),
      api.listSessionAssets(tenantID, sessionID),
      api.mode === "mock"
        ? Promise.resolve({ sources: [] })
        : api.mintAIRuntimeMediaSources(tenantID, sessionID),
      api.listTTSVoiceProfiles(tenantID),
      api.getMerchantPreparation(tenantID, sessionID),
    ]);
    return {
      sessionID,
      health: health.status === "fulfilled" ? health.value : null,
      runtime: runtime.status === "fulfilled" ? runtime.value : null,
      avatars: avatars.status === "fulfilled" ? avatars.value : [],
      egress: egress.status === "fulfilled" ? egress.value : [],
      viewers: viewerSnapshot.status === "fulfilled" ? viewerSnapshot.value : null,
      destinations: destinations.status === "fulfilled" ? destinations.value : [],
      commentRelayGrants: relayGrants.status === "fulfilled" ? relayGrants.value : [],
      commentReadiness: commentPath.status === "fulfilled" ? commentPath.value : null,
      liveAvatarHealth: avatarHealth.status === "fulfilled" ? avatarHealth.value : null,
      liveAvatarSession: avatarSession.status === "fulfilled" ? avatarSession.value : null,
      mediaLibrary: mediaLibrary.status === "fulfilled" ? mediaLibrary.value : [],
      sessionAssets: sessionAssets.status === "fulfilled" ? sessionAssets.value : [],
      runtimeMediaSources: runtimeMedia.status === "fulfilled" ? runtimeMedia.value.sources : [],
      voiceProfiles: voiceProfileList.status === "fulfilled" ? voiceProfileList.value : [],
      voiceProfilesLoaded: voiceProfileList.status === "fulfilled",
      preparation: preparation.status === "fulfilled" ? preparation.value : null,
    };
  }

  function applyStudioSnapshot(snapshot: Awaited<ReturnType<typeof fetchStudioSnapshot>>) {
    setStudioSnapshotSessionID(snapshot.sessionID);
    setRuntimeHealth(snapshot.health);
    setRuntimeSession(snapshot.runtime);
    setMerchantPreparation(snapshot.preparation);
    setMerchantPreparationBinding(
      restoredPreparationBinding(snapshot.runtime, snapshot.preparation, snapshot.sessionID),
    );
    setRuntimeCatalog(catalogPreparationFromSession(snapshot.runtime));
    setRuntimeAvatars(snapshot.avatars);
    setLiveKitEgress(snapshot.egress);
    setBroadcastDestinations(snapshot.destinations);
    setCommentRelayGrants(snapshot.commentRelayGrants);
    setCommentReadiness(snapshot.commentReadiness);
    setLiveAvatarHealth(snapshot.liveAvatarHealth);
    setLiveAvatarSession(snapshot.liveAvatarSession);
    setStudioMedia(snapshot.mediaLibrary);
    setStudioAssets(snapshot.sessionAssets);
    setRuntimeMediaSources(snapshot.runtimeMediaSources);
    if (snapshot.voiceProfilesLoaded) {
      setVoiceProfiles(snapshot.voiceProfiles);
      setVoiceProfilesState("ready");
      setSelectedVoiceProfileID((current) => {
        if (
          snapshot.sessionID === studioSnapshotSessionID &&
          snapshot.voiceProfiles.some((profile) => profile.id === current)
        ) {
          return current;
        }
        const project = streams.find((stream) => stream.id === snapshot.sessionID);
        const projectVoiceID =
          typeof project?.metadata?.studio_tts_voice_profile_id === "string"
            ? project.metadata.studio_tts_voice_profile_id
            : "";
        if (snapshot.voiceProfiles.some((profile) => profile.id === projectVoiceID))
          return projectVoiceID;
        const stored = readStoredVoiceProfileID(activeTenantID, snapshot.sessionID);
        return snapshot.voiceProfiles.some((profile) => profile.id === stored) ? stored : "";
      });
    } else {
      setVoiceProfilesState("error");
    }
    if (snapshot.viewers) setAnalyticsViewers(snapshot.viewers);
    if (selectedAvatarID && !snapshot.avatars.some((avatar) => avatar.id === selectedAvatarID)) {
      setSelectedAvatarID("");
    }
  }

  async function refreshProfessionalStudio() {
    await runAction(
      "studio-refresh",
      "Đồng bộ Live Studio",
      () => fetchStudioSnapshot(activeTenantID, selectedStream.id, activeHost.id),
      applyStudioSnapshot,
    );
  }
  const {
    createWorkspace,
    inviteWorkspaceMember,
    updateWorkspaceMemberRole,
    removeWorkspaceMember,
    transferWorkspaceOwnership,
    revokeWorkspaceInvitation,
  } = createWorkspaceActions({
    runAction,
    setWorkspaces,
    activeTenantID,
    setInvitations,
    setMembers,
  });
  const { updateAIHost, createAIHost, createAIConfig, activateAIConfig } = createHostsActions({
    runAction,
    activeTenantID,
    setHosts,
    activeHost,
    activeConfig,
    backgroundMusic,
    volume,
    setConfigs,
  });
  const {
    routePlatformEvent,
    checkPlatformReadiness,
    connectPlatform,
    refreshPlatformConnection,
    disconnectPlatformConnection,
  } = createPlatformsActions({
    reloadCatalog: () => retryOptional("integrations"),
    setToast,
    platformComment,
    runAction,
    activeTenantID,
    selectedStream,
    selectedPlatform,
    setPlatformResult,
    setPlatformIntegrations,
    setPlatformConnections,
  });
  const {
    createBroadcastDestination,
    deleteBroadcastDestination,
    stopStudioEgress,
    startStudioRecording,
    copyOBSBrowserSource,
    createCommentRelay,
    revokeCommentRelay,
  } = createBroadcastActions({
    runAction,
    getScope: () => contextRef.current,
    toastTicket: runAction.ticket,
    showToast: runAction.show,
    activeTenantID,
    setBroadcastDestinations,
    selectedStream,
    setLiveKitEgress,
    setStudioMedia,
    setToast,
    setCommentRelayGrants,
  });
  const {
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
  } = createRuntimeActions({
    outcomesFlag: merchantOutcomesFlag(),
    upsertStream,
    refreshProfessionalStudio,
    runAction,
    activeTenantID,
    selectedStream,
    selectedAvatarID,
    streams,
    pageNames,
    setRuntimeSession,
    setRuntimeCatalog,
    setMerchantPreparation,
    setMerchantPreparationBinding,
    setRuntimeMediaSources,
    liveAvatarHealth,
    setLiveAvatarSession,
    setLiveAvatarMediaToken,
  });
  const {
    selectVoiceProfile,
    refreshVoiceProfiles,
    createVoiceProfile,
    deleteVoiceProfile,
    speakWithLiveAvatar,
    chatWithLiveAvatar,
    commandLiveAvatar,
  } = createVoicesActions({
    setSelectedVoiceProfileID,
    activeTenantID,
    selectedStream,
    setVoiceProfilesState,
    runAction,
    setVoiceProfiles,
    selectedVoiceProfileID,
    directInputDisabled: () => p0Execution,
  });
  const {
    requestMediaJob,
    uploadStudioMedia,
    attachStudioMedia,
    updateStudioAsset,
    detachStudioAsset,
  } = createMediaActions({
    scriptText,
    setToast,
    runAction,
    activeTenantID,
    selectedStream,
    activeConfig,
    activeHost,
    setStudioMedia,
    setStudioAssets,
  });
  const { evaluateModeration, approveModeration } = createModerationActions({
    moderationText,
    setToast,
    runAction,
    activeTenantID,
    setModerationResult,
    selectedStream,
    setModerationItems,
  });
  const { reloadBudget, saveBudgetPolicy, reloadAnalytics, changeAnalyticsMetric } =
    createAnalyticsActions({
      runAction,
      activeTenantID,
      setBudgetSummary,
      analyticsMetric,
      selectedStreamID,
      setAnalyticsOverview,
      setAnalyticsSeries,
      setAnalyticsUsage,
      setAnalyticsPlatforms,
      setAnalyticsViewers,
      setAnalyticsLatency,
      setAnalyticsCost,
      setAnalyticsWebTraffic,
      setAnalyticsMetric,
      beginAnalytics: () => optionalGate.current.begin("analytics"),
      currentStreamID: () => selectedStreamIDRef.current,
      refetchForCurrentStream: () =>
        runAnalyticsStartup(activeTenantID, selectedStreamIDRef.current),
      markAnalyticsLoaded: () => setOptionalState((known) => ({ ...known, analytics: undefined })),
    });
  // P0-FB-016 F3: remember the execution state shown to the operator so on-air
  // controls pin that generation; reload when the stream or runtime changes.
  const [readinessMode, setReadinessMode] = useState({ streamID: "", mode: "" });
  const preparationMode = readinessMode.streamID === selectedStream.id ? readinessMode.mode : "";
  useEffect(() => {
    if (!activeTenantID || !selectedStream.id || selectedStream.platform !== "facebook") return;
    let current = true;
    api
      .getStreamReadiness(activeTenantID, selectedStream.id)
      .then(
        (r) =>
          current && setReadinessMode({ streamID: selectedStream.id, mode: r.preparation_mode }),
      )
      .catch(
        () =>
          current &&
          // keep the last known mode for this stream; no flicker on a transient failure
          setReadinessMode((prev) =>
            prev.streamID === selectedStream.id ? prev : { streamID: selectedStream.id, mode: "" },
          ),
      );
    return () => {
      current = false;
    };
  }, [activeTenantID, selectedStream.id, selectedStream.platform, selectedStream.status]);
  const p0Execution = isP0Execution(
    selectedStream.platform,
    runtimeSession?.metadata,
    preparationMode,
  );
  const p0StreamID = p0Execution ? selectedStream.id : "";
  const runtimeRowID = runtimeSession?.id;
  const [avatarNotice, setAvatarNotice] = useState({ key: "", message: "" });
  const avatarNoticeKey = `${activeTenantID}/${p0StreamID}/${runtimeRowID ?? ""}`;
  useEffect(() => {
    if (!p0StreamID || !activeTenantID) return;
    shownExecutions.forget(p0StreamID); // runtime/stream change: never keep a stale entry
    // Confirmed eligibility survives reloads and read outages (separate from command readiness).
    if (
      merchantOutcomesFlag() &&
      loadBinding(window.sessionStorage, {
        userID: api.userID,
        tenantID: activeTenantID,
        sessionID: p0StreamID,
      })
    )
      shownExecutions.confirmEligibility(activeTenantID, p0StreamID);
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const read = async () => {
      let notice = null;
      try {
        const loaded = await api.getAIRuntimeExecution(activeTenantID, p0StreamID);
        if (current) shownExecutions.observe(activeTenantID, p0StreamID, loaded);
      } catch (error) {
        if (!current) return;
        shownExecutions.forget(p0StreamID);
        notice = avatarCreditMessage(error instanceof Error ? error.message : "");
      }
      if (!current) return;
      if (notice) setAvatarNotice({ key: avatarNoticeKey, message: notice });
      attempts++;
      // Requery after terminal convergence: cleanup may finish just after the status event.
      // Read errors never imply TTL without the exact marker. Old servers keep their fallback.
      if (
        !notice &&
        (["preparing", "ready"].includes(selectedStream.status) ||
          (["failed", "canceled", "ended"].includes(selectedStream.status) && attempts < 25))
      ) {
        timer = setTimeout(read, 10_000);
      }
    };
    void read();
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [activeTenantID, p0StreamID, runtimeRowID, selectedStream.status, avatarNoticeKey]);

  const {
    transitionStream,
    createStream,
    createGuidedSession,
    saveStudioCast,
    duplicateStudioProject,
    saveStudioProject,
    launchGuidedStream,
    launchFacebookStream,
  } = createProjectsActions({
    outcomesFlag: merchantOutcomesFlag(),
    runAction,
    setBusyAction,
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
  });

  async function startFirstRun() {
    if (!canFirstRun || !activeTenantID || firstRunLock.current) return;
    firstRunLock.current = true;
    setFirstRunBusy(true);
    setFirstRunError("");
    try {
      await runFirstRunSetup(api, activeTenantID, defaultFirstRunHost);
      setActiveModule("platform", true);
      window.location.reload();
    } catch {
      setFirstRunError(
        "Chưa thể chuẩn bị không gian làm việc của bạn. Vui lòng kiểm tra kết nối rồi bấm Thử lại. Phần đã chuẩn bị sẽ được giữ lại.",
      );
      firstRunLock.current = false;
      setFirstRunBusy(false);
    }
  }

  function workspacePanel() {
    return (
      <>
        <WorkspacePanel
          workspaces={workspaces}
          activeTenantID={activeTenantID}
          members={members}
          invitations={invitations}
          currentUserID={api.userID}
          busyAction={busyAction}
          onCreateWorkspace={async (name) => {
            if (sessionActive) {
              setToast("Kết thúc phiên hiện tại trước khi tạo và chuyển không gian làm việc.");
              return;
            }
            await createWorkspace(name);
          }}
          onInvite={inviteWorkspaceMember}
          onRole={updateWorkspaceMemberRole}
          onRemove={removeWorkspaceMember}
          onTransfer={transferWorkspaceOwnership}
          onRevoke={revokeWorkspaceInvitation}
        />
        {usageGate === "on" && (
          <StudioAnalyticsConsent
            mode="settings"
            preference={analyticsPreference}
            client={api}
            onUnavailable={() => setUsageGate("off")}
            onPreferenceChange={() =>
              setAnalyticsPreference(readStudioAnalyticsPreference(usageUserID))
            }
          />
        )}
      </>
    );
  }

  function renderActiveModule() {
    switch (activeModule) {
      case "live-studio":
        return (
          <Suspense fallback={<LiventoLoader compact label="Đang mở Studio LIVENTO" />}>
            <ProfessionalLiveStudio
              key={enterNonce}
              pageNames={pageNames}
              streams={streams}
              selectedStream={selectedStream}
              hosts={hosts}
              configs={configs}
              activeHost={activeHost}
              runtimeHealth={runtimeHealth}
              runtimeSession={runtimeSession}
              avatarNotice={avatarNotice.key === avatarNoticeKey ? avatarNotice.message : ""}
              p0Execution={p0Execution}
              executionControls={
                p0Execution ? (
                  <RescueControls
                    key={`${activeTenantID}:${selectedStream.id}`}
                    tenantID={activeTenantID}
                    stream={selectedStream}
                    runtimeKey={runtimeSession?.id}
                    canOperate={can("aiRuntime.operate")}
                    busyAction={busyAction}
                    onCommand={runRescueCommand}
                    onForceEmergencyStop={() =>
                      void transitionStream("emergency-stop", "Dừng khẩn cấp từ phòng live")
                    }
                  />
                ) : null
              }
              avatars={runtimeAvatars}
              runtimeCatalog={runtimeCatalog}
              selectedAvatarID={selectedAvatarID}
              mediaSources={runtimeMediaSources}
              liveAvatarHealth={liveAvatarHealth}
              liveAvatarSession={liveAvatarSession}
              liveAvatarMediaToken={liveAvatarMediaToken}
              voiceProfiles={voiceProfiles}
              voiceProfilesState={voiceProfilesState}
              selectedVoiceProfileID={selectedVoiceProfileID}
              realtimeEvents={realtimeEvents}
              realtimeState={realtimeState}
              realtimeDetail={realtimeDetail}
              viewers={analyticsViewers}
              moderationItems={moderationItems}
              integrations={platformIntegrations}
              egress={liveKitEgress}
              destinations={broadcastDestinations}
              commentRelayGrants={commentRelayGrants}
              commentReadiness={commentReadiness}
              commentRelayIngestURL={resolveCommentRelayIngestURL()}
              mediaLibrary={studioMedia}
              sessionAssets={signedStudioAssets}
              snapshotSessionID={studioSnapshotSessionID}
              canOperate={canOperate}
              canEraseClosers={canEraseClosers(currentRole)}
              busyAction={busyAction}
              onSelectStream={setSelectedStreamID}
              onSelectAvatar={setSelectedAvatarID}
              onRefresh={() => void refreshProfessionalStudio()}
              avatarCatalog={avatarCatalog}
              avatarCatalogStatus={avatarCatalogStatus}
              byokAllowed={byokAllowed}
              ttsVoices={ttsVoices}
              onPreviewVoice={(voiceID, text) => api.previewTTSVoice(activeTenantID, voiceID, text)}
              onRetryAvatarCatalog={() => setAvatarCatalogAttempt((count) => count + 1)}
              onCreateGuidedSession={(hostIDs, identity, choices) => {
                productUsageRef.current?.trackFeature("project_create", "live-studio");
                return createGuidedSession(hostIDs, identity, choices);
              }}
              onDuplicateProject={duplicateStudioProject}
              onViewResult={
                import.meta.env.VITE_SESSION_HISTORY_ENABLED === "true"
                  ? () => setActiveModule("analytics")
                  : undefined
              }
              onSaveProject={saveStudioProject}
              onUploadMedia={uploadStudioMedia}
              onAttachMedia={attachStudioMedia}
              onUpdateMedia={updateStudioAsset}
              onDetachMedia={detachStudioAsset}
              onSaveCast={saveStudioCast}
              onLaunchGuided={launchGuidedStream}
              onLaunchFacebook={launchFacebookStream}
              onStartOpening={() => void startAIRuntimeOpening()}
              onStartRuntime={startAIRuntime}
              onConnectAvatar={connectAvatar}
              onStopRuntime={() => void stopAIRuntime()}
              onInterruptRuntime={() => void interruptAIRuntime()}
              onSay={(text) => void sayWithAIRuntime(text)}
              onPrepareCatalog={() => {
                productUsageRef.current?.trackFeature("live_prepare", "live-studio");
                return prepareAIRuntimeCatalog();
              }}
              merchantPreparation={merchantPreparation}
              merchantPreparationBinding={merchantPreparationBinding}
              onCreateMerchantPreparation={createMerchantPreparation}
              onReloadMerchantPreparation={reloadMerchantPreparation}
              onGenerateMerchantScript={generateMerchantScript}
              onRegenerateMerchantPart={regenerateMerchantPart}
              onResumeMerchantScript={resumeMerchantScriptGeneration}
              onCancelMerchantScript={cancelMerchantScriptGeneration}
              onSaveMerchantPreparationDrafts={saveMerchantPreparationDrafts}
              onSubmitMerchantPreparation={submitMerchantPreparation}
              onApproveMerchantPreparation={approveMerchantPreparation}
              onBindMerchantPreparation={bindMerchantPreparation}
              onOpenPreview={() => void openAIRuntimePreview()}
              onStartLiveAvatar={() => void startLiveAvatar()}
              onStopLiveAvatar={() => void stopLiveAvatar()}
              onOpenLiveAvatarPreview={() => void openLiveAvatarPreview()}
              onSelectVoiceProfile={selectVoiceProfile}
              onRefreshVoiceProfiles={() => void refreshVoiceProfiles()}
              onCreateVoiceProfile={createVoiceProfile}
              onDeleteVoiceProfile={deleteVoiceProfile}
              onLiveAvatarSpeak={(text) => void speakWithLiveAvatar(text)}
              onLiveAvatarChat={(message) => void chatWithLiveAvatar(message)}
              onLiveAvatarCommand={(command) => void commandLiveAvatar(command)}
              onTransition={(action, reason) => void transitionStream(action, reason)}
              onOpenModeration={() => setActiveModule("moderation")}
              onOpenPlatforms={() => setActiveModule("platform")}
              onOpenHosts={() => setActiveModule("ai-host")}
              onOpenProducts={(intent) => {
                setProductsEntry({ add: intent === "add" });
                setActiveModule("products");
              }}
              onConnectPlatform={(platform) => void connectPlatform(platform)}
              onCreateDestination={(input) => void createBroadcastDestination(input)}
              onDeleteDestination={(id) => void deleteBroadcastDestination(id)}
              onStopEgress={(id) => void stopStudioEgress(id)}
              onStartRecording={() => void startStudioRecording()}
              onCopyOBSBrowserSource={() => void copyOBSBrowserSource()}
              onCreateCommentRelay={createCommentRelay}
              onRevokeCommentRelay={revokeCommentRelay}
            />
          </Suspense>
        );
      case "workspace":
        return workspacePanel();
      case "products":
        return (
          <ProductsPanel
            tenantID={activeTenantID}
            sessions={streams}
            selectedSessionID={streams.length > 0 ? selectedStream.id : ""}
            onSelectSession={setSelectedStreamID}
            canManage={capabilities.has("product.manage")}
            startWithNewProduct={productsEntry?.add === true}
            onBackToSession={productsEntry ? () => setActiveModule("live-studio") : undefined}
          />
        );
      case "media-orders":
        return <MediaOrdersPanel tenantID={activeTenantID} config={mediaOrders} />;
      case "ai-host":
        return (
          <AIHostPanel
            canEdit={canEditAIHost(currentRole)}
            onUpdateHost={updateAIHost}
            hosts={hosts}
            configs={configs}
            activeHost={activeHost}
            activeConfig={activeConfig}
            volume={volume}
            backgroundMusic={backgroundMusic}
            busyAction={busyAction}
            onVolume={setVolume}
            onBackgroundMusic={setBackgroundMusic}
            onCreateHost={createAIHost}
            onCreateConfig={createAIConfig}
            onActivateConfig={activateAIConfig}
          />
        );
      case "stream":
        if (!canOperate)
          return <button onClick={() => setActiveModule("live-studio")}>Về Studio</button>;
        return (
          <StreamPanel
            streams={streams}
            selectedStream={selectedStream}
            streamEvents={streamEvents}
            readiness={liveReadiness}
            busyAction={busyAction}
            onSelect={setSelectedStreamID}
            onTransition={transitionStream}
            onCreateStream={(title, platform, accountID) => {
              productUsageRef.current?.trackFeature("project_create", "stream");
              void createStream(title, platform, accountID);
            }}
            onEnsureRoom={() =>
              runAction("livekit-room", "Đảm bảo phòng LiveKit", () =>
                api.ensureLiveKitRoom(activeTenantID, selectedStream.id),
              )
            }
          />
        );
      case "platform":
        if (optionalState.integrations) return optionalCard("integrations");
        return (
          <PlatformPanel
            tenantID={activeTenantID}
            canOperate={can("platform.manage")}
            connectionsLoading={platformConnectionsLoading}
            connectionsError={platformConnectionsError}
            onReloadConnections={() => {
              setPlatformConnectionsVersion((value) => value + 1);
              retryOptional("integrations");
            }}
            platform={selectedPlatform}
            integrations={platformIntegrations}
            connections={platformConnections}
            comment={platformComment}
            result={platformResult}
            busyAction={busyAction}
            onPlatform={setSelectedPlatform}
            onComment={setPlatformComment}
            onRoute={routePlatformEvent}
            onReadiness={checkPlatformReadiness}
            onConnectPlatform={connectPlatform}
            onRefreshConnection={refreshPlatformConnection}
            onDisconnectConnection={disconnectPlatformConnection}
          />
        );
      case "moderation":
        if (optionalState.moderation) return optionalCard("moderation");
        return (
          <ModerationPanel
            items={moderationItems}
            approvalEvents={approvalEvents}
            text={moderationText}
            result={moderationResult}
            busyAction={busyAction}
            onText={setModerationText}
            onEvaluate={evaluateModeration}
            onApprove={approveModeration}
          />
        );
      case "assets":
        return <p>Ảnh và video nằm trong Thư viện của Studio.</p>;
      case "realtime":
        return (
          <RealtimePanel
            events={activity}
            streamEvents={streamEvents.filter((event) => event.session_id === selectedStreamID)}
            realtimeEvents={realtimeEvents.filter(
              (event) => !event.session_id || event.session_id === selectedStreamID,
            )}
            connection={connection}
            realtimeState={realtimeState}
          />
        );
      case "usage":
        return (
          <UsagePanel
            tenantID={activeTenantID}
            summary={budgetSummary}
            workspaceName={
              workspaces.find((workspace) => workspace.id === activeTenantID)?.name ||
              "không gian làm việc này"
            }
            liveCredit={liveCredit}
            merchantOutcomes={outcomesLive}
            busyAction={busyAction}
            onReload={() => {
              setCreditAttempt((value) => value + 1);
              void reloadBudget();
            }}
            onSave={(update) => void saveBudgetPolicy(update)}
          />
        );
      case "analytics":
        if (optionalState.analytics === "loading")
          return <OptionalLoadingCard label={optionalLabels.analytics} />;
        if (
          optionalState.analytics === "error" ||
          !analyticsOverview ||
          !analyticsSeries ||
          !analyticsUsage ||
          !analyticsPlatforms ||
          !analyticsViewers ||
          !analyticsLatency ||
          !analyticsCost
        )
          return (
            <section className="studio-content-summary">
              <strong>Chưa tải được số liệu thống kê</strong>
              <p>
                Số liệu có thể đang bận hoặc tạm thời chưa đọc được. Phần phát live vẫn dùng bình
                thường. Bấm “Thử lại” để tải lại.
              </p>
              <button
                type="button"
                className="studio-secondary-button"
                onClick={() => void reloadAnalytics()}
                disabled={busyAction === "analytics-reload"}
              >
                Thử lại
              </button>
            </section>
          );
        return (
          <AnalyticsPanel
            overview={analyticsOverview}
            series={analyticsSeries}
            usage={analyticsUsage}
            platforms={analyticsPlatforms}
            viewers={analyticsViewers}
            latency={analyticsLatency}
            cost={analyticsCost}
            webTraffic={analyticsWebTraffic}
            metric={analyticsMetric}
            busy={busyAction === "analytics-reload"}
            onMetric={changeAnalyticsMetric}
            onReload={() => void reloadAnalytics()}
          />
        );
      case "audit":
        return (
          <RealtimePanel
            events={activity}
            streamEvents={streamEvents.filter((event) => event.session_id === selectedStreamID)}
            realtimeEvents={realtimeEvents.filter(
              (event) => !event.session_id || event.session_id === selectedStreamID,
            )}
            connection={connection}
            realtimeState={realtimeState}
          />
        );
      case "command":
        if (!canOperate)
          return <button onClick={() => setActiveModule("live-studio")}>Về Studio</button>;
      default:
        return (
          <>
            <CommandCenter
              tenantID={activeTenantID}
              metrics={studioMetrics}
              selectedStream={selectedStream}
              activeHost={activeHost}
              activeConfig={activeConfig}
              readiness={liveReadiness}
              viewerCount={viewerCountForDisplay(outcomesLive, analyticsViewers, selectedStream.id)}
              activity={activity}
              connection={connection}
              busyAction={busyAction}
              onCreateStream={() => setActiveModule("stream")}
              onMediaJob={requestMediaJob}
              onRoutePlatform={routePlatformEvent}
              onEvaluate={evaluateModeration}
              scriptText={scriptText}
              onScriptChange={setScriptText}
              entitlementExhausted={entitlementExhausted(liveCredit, selectedStream.id)}
              merchantOutcomes={outcomesLive}
              rescueControls={
                // Server signals only: readiness.preparation_mode and the runtime
                // session's execution_contract. Buttons stay capability-driven.
                p0Execution ? (
                  <RescueControls
                    tenantID={activeTenantID}
                    stream={selectedStream}
                    runtimeKey={runtimeSession?.id}
                    canOperate={can("aiRuntime.operate")}
                    busyAction={busyAction}
                    onCommand={runRescueCommand}
                    onForceEmergencyStop={() =>
                      void transitionStream("emergency-stop", "Dừng khẩn cấp từ bảng cứu hộ")
                    }
                  />
                ) : null
              }
            />
            <ModerationPanel
              operations
              items={[]}
              approvalEvents={{}}
              text={moderationText}
              result={moderationResult}
              busyAction={busyAction}
              onText={setModerationText}
              onEvaluate={evaluateModeration}
              onApprove={approveModeration}
            />
          </>
        );
    }
  }

  const sessionActive =
    studioPhase === "ready" &&
    streams.some((stream) =>
      ["preparing", "ready", "live", "paused", "ending"].includes(stream.status),
    );
  const topbarAccountControls = (
    <AccountControls
      variant="topbar"
      workspaces={workspaces}
      activeTenantID={activeTenantID}
      sessionActive={sessionActive}
      member={activeMember}
      workspaceName={activeWorkspace?.name}
    />
  );
  const sidebarAccountControls = (
    <AccountControls
      variant="sidebar"
      sessionActive={sessionActive}
      member={activeMember}
      workspaceName={activeWorkspace?.name}
    />
  );
  if (studioPhase === "empty") return <WorkspaceOnboarding />;
  if (studioPhase === "setup") {
    return (
      <>
        <div className="studio-account-strip">
          {topbarAccountControls}
          {sidebarAccountControls}
          <CreditChip
            free={creditPlan?.tenantID === activeTenantID && creditPlan.free}
            key={activeTenantID}
            state={liveCredit}
            updatedAt={
              liveCreditEntry?.tenantID === activeTenantID ? liveCreditEntry.updatedAt : undefined
            }
            workspaceName={
              workspaces.find((workspace) => workspace.id === activeTenantID)?.name ||
              "không gian làm việc này"
            }
            onRetry={() => setCreditAttempt((value) => value + 1)}
            onNavigate={() => {
              setActiveModule("usage", true);
            }}
          />
        </div>
        {activeModule === "usage" ? (
          <main className="content-grid">
            <h1>Số dư & sử dụng</h1>
            <button type="button" onClick={() => setActiveModule("live-studio", true)}>
              Về thiết lập Studio
            </button>
            {renderActiveModule()}
          </main>
        ) : (
          <FirstRunSetup
            busy={firstRunBusy}
            canCreate={canFirstRun}
            error={firstRunError}
            onStart={startFirstRun}
          />
        )}
      </>
    );
  }

  if (studioPhase !== "ready") {
    const loading = studioPhase === "loading";
    return (
      <div className="studio-gate studio-startup-gate" data-lv-theme="dark">
        <Brand compact />
        {loading ? (
          <section ref={startupStatusRef} className="studio-startup-status" tabIndex={-1}>
            <LiventoLoader compact label="Đang chuẩn bị dữ liệu vận hành" />
          </section>
        ) : (
          <section ref={startupStatusRef} tabIndex={-1} aria-labelledby="startup-error-title">
            <span>Không thể mở Studio</span>
            <h1 id="startup-error-title">Studio tạm thời chưa sẵn sàng</h1>
            <p role="status">{studioError}</p>
            <div>
              <button
                className="studio-gate-primary"
                type="button"
                onClick={() => {
                  if (startupRetryLock.current) return;
                  startupRetryLock.current = true;
                  setStudioPhase("loading");
                  setStudioError("");
                  setStartupAttempt((value) => value + 1);
                }}
              >
                Thử lại
              </button>
              <a className="studio-gate-secondary" href="/lien-he">
                Liên hệ triển khai
              </a>
              <a href="/">Về trang chủ</a>
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className={activeModule === "live-studio" ? "app-shell app-shell-studio" : "app-shell"}>
      <a className="public-skip-link" href="#studio-main">
        Bỏ qua điều hướng
      </a>
      <Sidebar
        activeModule={activeModule}
        onSelect={setActiveModule}
        connection={connection}
        canOperate={canOperate}
        accountControls={sidebarAccountControls}
        showMediaOrders={mediaOrders.enabled}
      />
      <div className="app-main">
        <ActionToast
          message={toast}
          error={toastError}
          onClose={() => setToast("")}
          onRetry={
            toastError && toast.startsWith("Mở trang kết nối Facebook")
              ? () => void connectPlatform("facebook")
              : undefined
          }
        />
        {usageGate === "on" && (
          <StudioAnalyticsConsent
            mode="prompt"
            preference={analyticsPreference}
            client={api}
            onUnavailable={() => setUsageGate("off")}
            onPreferenceChange={() =>
              setAnalyticsPreference(readStudioAnalyticsPreference(usageUserID))
            }
          />
        )}
        <RealtimeLossBanner
          message={realtimeLossNotice(
            realtimeState,
            connection,
            studioPhase === "ready",
            selectedStream.status === "live",
          )}
        />
        {studioPhase === "ready" && !elsewhereHidden && elsewhere.length > 0 && (
          <LiveElsewhereBanner
            items={elsewhere}
            onSwitch={(item) => openWorkspace(item.workspaceID, item.sessionID)}
            onHide={() => setElsewhereHidden(true)}
          />
        )}
        {studioPhase === "ready" && (
          <LiveReentryBanner
            streams={streams}
            openRoomID={activeModule === "live-studio" ? getStudioRoom() : ""}
            pageNames={pageNames}
            onEnter={enterLiveRoom}
          />
        )}
        {["stream", "command", "realtime", "audit"].includes(activeModule) && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => setActiveModule("live-studio")}
          >
            Về Studio
          </button>
        )}
        <TopBar
          credit={
            <CreditChip
              free={creditPlan?.tenantID === activeTenantID && creditPlan.free}
              key={activeTenantID}
              state={liveCredit}
              updatedAt={
                liveCreditEntry?.tenantID === activeTenantID ? liveCreditEntry.updatedAt : undefined
              }
              workspaceName={
                workspaces.find((workspace) => workspace.id === activeTenantID)?.name ||
                "không gian làm việc này"
              }
              onRetry={() => setCreditAttempt((value) => value + 1)}
              onNavigate={(target) => {
                setActiveModule("usage", true);
                window.setTimeout(
                  () =>
                    document
                      .getElementById(target === "topup" ? "nap-them-credit" : "credit-history")
                      ?.scrollIntoView({ block: "start" }),
                  100,
                );
              }}
            />
          }
          connection={connection}
          accountControls={topbarAccountControls}
          notifications={
            import.meta.env.VITE_NOTIFICATION_INBOX_ENABLED === "true" &&
            activeTenantID && (
              <ErrorBoundary key={`inbox-${activeTenantID}-${api.userID}`} label="Thông báo">
                <NotificationInbox
                  key={`${activeTenantID}-${api.userID}`}
                  tenantID={activeTenantID}
                  onNavigate={(action) => {
                    const target = {
                      billing: "workspace",
                      usage: "usage",
                      history: "analytics",
                      connections: "platform",
                    } as const;
                    setActiveModule(target[action.kind]);
                  }}
                />
              </ErrorBoundary>
            )
          }
          onFeedback={() => setFeedbackOpen(true)}
          onSupport={() => window.dispatchEvent(new Event("livento:open-support"))}
          onRefresh={() => {
            void api.checkGateway().then(setConnection);
            retryOptional("integrations");
          }}
        />
        <CustomerFeedbackDialog
          open={feedbackOpen}
          tenantID={activeTenantID}
          onClose={() => setFeedbackOpen(false)}
        />
        <main id="studio-main" tabIndex={-1} className="content-grid" aria-live="polite">
          <section
            data-module={activeModule}
            className={
              activeModule === "live-studio" ? "module-band studio-surface-band" : "module-band"
            }
          >
            {activeModule !== "live-studio" && <ModuleHeader module={activeModuleMeta} />}
            {["live-studio", "command", "stream"].includes(activeModule) &&
              !["live", "paused", "ending", "ended", "failed"].includes(selectedStream.status) &&
              needsTrialMinutes(
                liveCredit,
                creditPlan?.tenantID === activeTenantID ? creditPlan.active : null,
              ) && (
                <div className="policy-copy trial-notice" role="status">
                  <p>
                    Không gian làm việc của bạn chưa có phút live. Liên hệ Livento để nhận gói dùng
                    thử.
                  </p>
                  <a href="/lien-he">Liên hệ Livento</a>
                </div>
              )}
            {["live-studio", "command", "stream"].includes(activeModule) && (
              <CreditSessionSummary state={liveCredit} stream={selectedStream} />
            )}
            {activeModule === "analytics" &&
              import.meta.env.VITE_SESSION_HISTORY_ENABLED === "true" && (
                <ErrorBoundary key={`history-${activeTenantID}`} label="Lịch sử live">
                  <SessionHistoryPanel
                    key={activeTenantID}
                    tenantID={activeTenantID}
                    canEraseClosers={canEraseClosers(currentRole)}
                  />
                </ErrorBoundary>
              )}
            <ErrorBoundary key={activeModule} label={activeModuleMeta.label}>
              {renderActiveModule()}
            </ErrorBoundary>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
