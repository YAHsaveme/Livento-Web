import type { PageNames } from "../../features/session-list/model";
import type { ReactNode } from "react";
import type { AvatarChoices } from "../../features/avatar-picker/logic";
import type {
  AvatarCatalogItem,
  TTSVoiceList,
  AIHost,
  AIHostConfig,
  AIRuntimeAvatar,
  AIRuntimeCatalogPreparation,
  AIRuntimeHealth,
  AIRuntimeMediaSource,
  AIRuntimeSession,
  AnalyticsViewerReport,
  BroadcastDestination,
  CommentRelayGrant,
  CreateBroadcastDestinationInput,
  CreatedCommentRelayGrant,
  LiveKitEgress,
  LiveAvatarHealth,
  LiveAvatarMediaToken,
  LiveAvatarSession,
  MerchantDraftInput,
  MerchantPreparation,
  PartNeedsIntent,
  PartFailed,
  ScriptGeneration,
  ModerationQueueItem,
  Platform,
  PlatformIntegrationStatus,
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  SessionCommentReadiness,
  RealtimeConnectionState,
  RealtimeEvent,
  StreamSession,
  GuidedSessionIdentity,
  TTSVoiceProfile,
} from "../../types";
import type { ConnectPhase, ConnectResult } from "../../features/studio-actions/connectAvatar";
import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import type { StudioCanvasFormat } from "../../studio/studioComposition";
import type { StudioLayoutPatch } from "../../studio/stageEditor";

export type StudioExperienceProps = {
  streams: StreamSession[];
  /** Page names by connection / account id for session labels; optional (older callers). */
  pageNames?: PageNames;
  selectedStream: StreamSession;
  hosts: AIHost[];
  configs: AIHostConfig[];
  activeHost: AIHost;
  runtimeHealth: AIRuntimeHealth | null;
  runtimeSession: AIRuntimeSession | null;
  avatarNotice?: string;
  p0Execution: boolean;
  executionControls?: ReactNode;
  avatars: AIRuntimeAvatar[];
  runtimeCatalog: AIRuntimeCatalogPreparation | null;
  selectedAvatarID: string;
  mediaSources: AIRuntimeMediaSource[];
  liveAvatarHealth: LiveAvatarHealth | null;
  liveAvatarSession: LiveAvatarSession | null;
  liveAvatarMediaToken: LiveAvatarMediaToken | null;
  voiceProfiles: TTSVoiceProfile[];
  voiceProfilesState: "idle" | "loading" | "ready" | "error";
  selectedVoiceProfileID: string;
  realtimeEvents: RealtimeEvent[];
  realtimeState: RealtimeConnectionState;
  realtimeDetail: string;
  viewers: AnalyticsViewerReport | null;
  moderationItems: ModerationQueueItem[];
  integrations: PlatformIntegrationStatus[];
  egress: LiveKitEgress[];
  destinations: BroadcastDestination[];
  commentRelayGrants: CommentRelayGrant[];
  commentReadiness: SessionCommentReadiness | null;
  commentRelayIngestURL: string;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  snapshotSessionID: string;
  canOperate: boolean;
  canEraseClosers?: boolean;
  busyAction: string | null;
  onSelectStream: (id: string) => void;
  onSelectAvatar: (id: string) => void;
  onRefresh: () => void;
  avatarCatalog: AvatarCatalogItem[];
  avatarCatalogStatus: "loading" | "ready" | "error";
  /** false = the workspace has no paid plan, so its own (BYOK) avatars cannot start; undefined = unknown. */
  byokAllowed?: boolean;
  onRetryAvatarCatalog: () => void;
  ttsVoices: TTSVoiceList;
  onPreviewVoice: (voiceID: string, text: string) => Promise<Blob>;
  onCreateGuidedSession: (
    hostIDs: string[],
    identity: GuidedSessionIdentity,
    choices: AvatarChoices,
  ) => Promise<string | null>;
  onDuplicateProject: (sourceID: string) => Promise<string | null>;
  onViewResult?: (sessionID: string) => void;
  onSaveProject: (input: {
    title?: string;
    script?: string;
    canvasFormat?: StudioCanvasFormat;
    studioLayout?: StudioLayoutPatch;
  }) => Promise<boolean>;
  onUploadMedia: (file: File) => Promise<Artifact | null>;
  onAttachMedia: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdateMedia: (
    attachment: SessionAssetAttachment,
    playbackConfig: PlaybackConfig,
  ) => Promise<boolean>;
  onDetachMedia: (attachmentID: string) => Promise<boolean>;
  onSaveCast: (hostIDs: string[], choices: AvatarChoices) => Promise<boolean>;
  onLaunchGuided: (destinationIDs: string[]) => Promise<boolean>;
  onLaunchFacebook: () => Promise<boolean>;
  onStartOpening: () => void;
  onStartRuntime: () => Promise<void>;
  /** Script-first "Kết nối avatar"; `onPhase` reports each phase as it starts. */
  onConnectAvatar: (
    onPhase: (phase: ConnectPhase) => void,
    options?: { bindByHand?: boolean },
  ) => Promise<ConnectResult>;
  onStopRuntime: () => void;
  onInterruptRuntime: () => void;
  onSay: (text: string) => void;
  onPrepareCatalog: () => Promise<void>;
  merchantPreparation: MerchantPreparation | null;
  merchantPreparationBinding: AIRuntimeScriptSetBindingResponse | null;
  onCreateMerchantPreparation: (keepDrafts?: boolean) => Promise<void>;
  onReloadMerchantPreparation?: (mode?: "review") => Promise<boolean>;
  onRegenerateMerchantPart: (
    productID: string,
    segmentIndex: number,
    versionID: string,
    intent?: "recap" | "intro",
    partID?: string,
  ) => Promise<MerchantPreparation | PartNeedsIntent | PartFailed | null>;
  onGenerateMerchantScript: (
    hasPreparation: boolean,
    onProgress: (generation: ScriptGeneration) => void,
  ) => Promise<boolean>;
  onCancelMerchantScript: () => Promise<void>;
  onResumeMerchantScript: (onProgress: (generation: ScriptGeneration) => void) => Promise<void>;
  onSaveMerchantPreparationDrafts: (drafts: MerchantDraftInput[]) => Promise<boolean>;
  onSubmitMerchantPreparation: (productIDs: string[]) => Promise<MerchantPreparation | null | void>;
  onApproveMerchantPreparation: (
    productIDs: string[],
    versionIDs: Record<string, string>,
  ) => Promise<void>;
  onBindMerchantPreparation: () => Promise<void>;
  onOpenPreview: () => void;
  onStartLiveAvatar: () => void;
  onStopLiveAvatar: () => void;
  onOpenLiveAvatarPreview: () => void;
  onSelectVoiceProfile: (id: string) => void;
  onRefreshVoiceProfiles: () => void;
  onCreateVoiceProfile: (input: {
    displayName: string;
    style: string;
    preset: boolean;
    referenceWAV?: Blob;
    idempotencyKey: string;
  }) => Promise<boolean>;
  onDeleteVoiceProfile: (id: string) => Promise<boolean>;
  onLiveAvatarSpeak: (text: string) => void;
  onLiveAvatarChat: (message: string) => void;
  onLiveAvatarCommand: (command: "interrupt" | "listening/start" | "listening/stop") => void;
  onTransition: (action: string, reason: string) => void;
  onOpenModeration: () => void;
  onOpenPlatforms: () => void;
  onOpenHosts: () => void;
  // "add": open the products tab with the add-product form already open.
  onOpenProducts: (intent?: "add") => void;
  onConnectPlatform: (platform: Platform) => void;
  onCreateDestination: (input: CreateBroadcastDestinationInput) => void;
  onDeleteDestination: (id: string) => void;
  onStopEgress: (id: string) => void;
  onStartRecording: () => void;
  onCopyOBSBrowserSource: () => void;
  onCreateCommentRelay: (
    label: string,
    expiresInMinutes: number,
  ) => Promise<CreatedCommentRelayGrant | null>;
  onRevokeCommentRelay: (grantID: string) => Promise<boolean>;
};

export type StudioStepIndex = 0 | 1 | 2 | 3 | 4;
