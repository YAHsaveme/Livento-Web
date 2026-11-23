import type { FacebookCommentAccess as FacebookCommentAccessContract } from "@livento/web-contract/platforms";
import type { FrameFit, StageObject, StageOverlayKind } from "./studio/stageLayout";

export type ConnectionMode = "checking" | "connected" | "mock" | "error";

export type BackendModuleKey =
  | "command"
  | "live-studio"
  | "workspace"
  | "ai-host"
  | "products"
  | "media-orders"
  | "stream"
  | "platform"
  | "moderation"
  | "assets"
  | "realtime"
  | "usage"
  | "analytics"
  | "audit";

export type StreamStatus =
  | "draft"
  | "scheduled"
  | "preparing"
  | "ready"
  | "live"
  | "paused"
  | "ending"
  | "ended"
  | "canceled"
  | "failed";

export type Platform =
  | "tiktok"
  | "tiktok_shop"
  | "facebook"
  | "youtube"
  | "instagram"
  | "twitch"
  | "shopee"
  | "lazada"
  | "zalo"
  | "x"
  | "linkedin"
  | "kick"
  | "api"
  | "simulator"
  | "custom";
export type ModerationSeverity = "low" | "medium" | "high" | "critical";
export type ModerationStatus =
  | "pending"
  | "in_review"
  | "approved"
  | "rejected"
  | "blocked"
  | "escalated"
  | "resolved"
  | "cancelled";

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    retryable?: boolean;
  };
  request_id?: string;
}

export interface User {
  id: string;
  email: string;
  full_name?: string;
  is_active: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

export type WorkspaceRole =
  "owner" | "admin" | "content" | "operator" | "moderator" | "viewer" | "member";
export type AssignableWorkspaceRole = Exclude<WorkspaceRole, "owner">;

export interface WorkspaceMember {
  id: string;
  tenant_id: string;
  user_id: string;
  role: WorkspaceRole;
  email: string;
  full_name?: string;
  is_active: boolean;
  joined_at?: string;
}

export interface WorkspaceInvitation {
  id: string;
  tenant_id: string;
  email: string;
  role: AssignableWorkspaceRole;
  status: "pending" | "accepted" | "revoked" | "expired";
  invited_by: string;
  expires_at: string;
  accepted_at?: string;
  created_at: string;
}

export interface AIHost {
  id: string;
  tenant_id: string;
  name: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AIHostConfig {
  id: string;
  ai_host_id: string;
  tenant_id: string;
  version: number;
  status: "draft" | "approved" | "active" | "archived";
  media_profile: {
    style_preset: string;
    resolution: "720p" | "1080p" | "4k";
    frame_count: number;
    voice_provider: string;
    voice_id: string;
    audio_settings: {
      background_music: boolean;
      volume_level: number;
    };
  };
  prompt_config: {
    system_prompt: string;
    max_duration_sec: number;
    banned_keywords?: string[];
  };
  created_by?: string;
  created_at?: string;
}

/** One selectable TTS voice (GET /ai-runtime/tts-voices). */
export interface TTSVoice {
  id: string;
  name: string;
  language?: string;
  gender?: string;
}

export interface TTSVoiceList {
  voices: TTSVoice[];
  available: boolean;
}

/** Public picker row: the API never exposes provider references, only what a merchant needs to choose. */
export interface AvatarCatalogItem {
  id: string;
  slug: string;
  display_name: string;
  gender: string;
  language: string;
  thumbnail_url?: string;
  sample_line: string;
  tier: "standard" | "premium";
  suggested_voice_id?: string;
  eligible: boolean;
  locked_reason?: string;
  // Only a workspace's own BYOK avatar carries these (platform avatars keep the old shape).
  provider?: import("./features/avatar-connections/types").AvatarProviderID;
  custom?: true;
}

export type StreamCastRole = "primary" | "cohost";

export interface StreamCastMember {
  id?: string;
  tenant_id?: string;
  stream_session_id?: string;
  ai_host_id: string;
  ai_host_config_id: string;
  /** The merchant's avatar and voice for this session; absent falls back to the host config. */
  avatar_catalog_id?: string;
  voice_id?: string;
  role: StreamCastRole;
  position: number;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

export interface StreamSession {
  id: string;
  tenant_id: string;
  ai_host_id: string;
  ai_host_config_id: string;
  title: string;
  description?: string;
  platform: Platform | "tiktok";
  platform_account_id: string;
  platform_connection_id?: string;
  external_session_id?: string;
  status: StreamStatus;
  failure_reason?: string;
  auto_start: boolean;
  priority: number;
  scheduled_start_at: string;
  scheduled_end_at?: string;
  actual_start_at?: string;
  actual_end_at?: string;
  /** Meaning-aware time from the API (when present): the moment to show and what it means. */
  display_at?: string;
  time_kind?: "created" | "scheduled" | "started" | "ended" | "failed" | "canceled";
  metadata?: Record<string, unknown>;
  cast?: StreamCastMember[];
  created_at?: string;
  updated_at?: string;
}

export type AIRuntimeSessionStatus = "starting" | "active" | "stopping" | "stopped" | "failed";

export type GuidedSessionIdentity =
  | { platform: "facebook"; platform_connection_id: string; platform_account_id: string }
  | { platform: "tiktok"; platform_account_id: string };

export interface StreamReadiness {
  session_id: string;
  status: StreamStatus;
  preparation_mode: string;
  dependency_ready: boolean;
  runtime: { status: string; merchant_binding_verified: boolean };
  platform: { platform: string; live_binding_state?: string; live_bound: boolean };
  media_ready: boolean;
  viewer_ready: boolean;
  blockers: string[];
  evidence_source: "server_verified";
}

export interface FacebookLiveBinding {
  id: string;
  tenant_id: string;
  session_id: string;
  platform_connection_id: string;
  page_id: string;
  external_session_id: string;
  state: "creating" | "bound" | "published" | "ended" | "failed" | "reconciliation_required";
}

export interface AIRuntimeSession {
  id: string;
  tenant_id: string;
  stream_session_id: string;
  ai_host_id: string;
  ai_host_config_id: string;
  avatar_id?: string;
  ai_session_id?: string;
  status: AIRuntimeSessionStatus;
  mode?: string;
  livekit_url?: string;
  last_error?: string;
  metadata?: Record<string, unknown>;
  started_at?: string;
  stopped_at?: string;
  created_at: string;
  updated_at: string;
}

export type ExecutionPhase =
  "preparing" | "ready" | "warming" | "selling" | "closing" | "ending" | "ended" | "failed";
export type ExecutionCommand = "hold" | "resume" | "interrupt" | "end" | "emergency_end";

export interface ExecutionIdentity {
  tenant_id: string;
  business_session_id: string;
  runtime_session_id: string;
  generation: string;
}

export interface ExecutionState extends ExecutionIdentity {
  sequence: number;
  phase: ExecutionPhase;
  runtime_ready: boolean;
  first_ai_broadcast: boolean;
  healthy?: boolean;
  terminal_reason?: "normal_end" | "merchant_emergency_end" | "execution_failed";
  hold?: ExecutionHold;
}

// AI Hold is an execution flag, never business "paused" (C-RESCUE-CMD-001).
export interface ExecutionHold {
  held: boolean;
  hold_command_id?: string;
  held_at?: string;
  resumed_command_id?: string;
  resumed_at?: string;
}

export type ExecutionCommandEffect =
  "held_at_safe_boundary" | "resumed" | "speech_cancelled" | "closing_started" | "ending_started";

export interface ExecutionCapabilities {
  version: "p0.execution.v1";
  available: string[];
}

export interface ExecutionCommandOutcome extends ExecutionIdentity {
  command_id: string;
  command: ExecutionCommand;
  actor_id: string;
  requested_at: string;
  status: "accepted" | "applied" | "rejected";
  reason_code?: string;
  result_at: string;
  sequence?: number;
  effect?: ExecutionCommandEffect;
  held?: boolean;
}

export interface ExecutionCommandResponse {
  outcome: ExecutionCommandOutcome;
  replayed: boolean;
}

export interface AIRuntimeSessionStart {
  session: AIRuntimeSession;
  livekit_client_token?: string;
  media_sources?: AIRuntimeMediaSource[];
  replayed: boolean;
}

export interface AIRuntimeHealth {
  ok: boolean;
  status?: string;
  render_backend?: string;
  store_backend?: string;
  director_enabled?: boolean;
  llm_engine?: string;
  tts_engine?: string;
  llm_load_error?: string;
  tts_load_error?: string;
}

export interface AIRuntimeAvatar {
  id: string;
  tenant_id: string;
  ai_host_id: string;
  ai_host_config_id?: string;
  scope: "half" | "full";
  ref_photo_url?: string;
  voice?: string;
  status: "creating" | "ready" | "updating" | "deleting" | "deleted" | "failed";
  created_at: string;
  updated_at: string;
}

export interface AIRuntimeProduct {
  id: string;
  name: string;
  description?: string;
  price?: number;
  original_price?: number;
  promotion?: string;
  colors?: string[];
  sizes?: string[];
  material?: string;
  shipping?: string;
  warranty?: string;
  in_stock: boolean;
  stock_total?: number;
  ref_image?: string;
  features?: string[];
}

export interface AIRuntimeMediaToken {
  livekit_url: string;
  token: string;
  room: string;
}

export interface AIRuntimeMediaSource {
  livekit_url: string;
  token: string;
  ai_host_id: string;
  role: "primary" | "cohost";
  position: number;
  primary: boolean;
}

export interface AIRuntimeMediaSourcesResponse {
  sources: AIRuntimeMediaSource[];
}

export type StudioLiveKitMedia =
  AIRuntimeMediaSource[] | AIRuntimeMediaToken | LiveAvatarMediaToken | null;

export type LiveAvatarSessionStatus = "starting" | "active" | "stopping" | "stopped" | "failed";
export type LiveAvatarConnectionState =
  "connecting" | "connected" | "closing" | "closed" | "failed";

export interface LiveAvatarSession {
  id: string;
  tenant_id: string;
  stream_session_id: string;
  ai_host_id: string;
  ai_host_config_id: string;
  provider_session_id?: string;
  avatar_id: string;
  mode: "LITE";
  transport: "managed_livekit" | "livento_livekit";
  is_sandbox: boolean;
  status: LiveAvatarSessionStatus;
  connection_state: LiveAvatarConnectionState;
  last_event_type?: string;
  last_event_at?: string;
  last_error?: string;
  metadata?: Record<string, unknown>;
  started_at?: string;
  stopped_at?: string;
  created_at: string;
  updated_at: string;
}

export interface LiveAvatarMediaToken {
  livekit_url: string;
  token: string;
  room?: string;
  expires_in_seconds?: number;
}

export interface LiveAvatarSessionStart {
  session: LiveAvatarSession;
  media?: LiveAvatarMediaToken;
  replayed: boolean;
}

export interface LiveAvatarHealth {
  ok: boolean;
  enabled: boolean;
  configured: boolean;
  mode: "LITE";
  sandbox_default: boolean;
  production_avatar_configured: boolean;
  llm_configured: boolean;
  tts_configured: boolean;
}

export interface LiveAvatarSpeechResult {
  accepted: boolean;
  event_id: string;
  reply?: string;
}

export type TTSVoiceProfileKind = "preset" | "cloned";
export type TTSVoiceProfileStatus =
  "provisioning" | "active" | "operator_review" | "failed" | "deleted";

export interface TTSVoiceProfile {
  id: string;
  profile_kind: TTSVoiceProfileKind;
  display_name: string;
  style: string;
  status: TTSVoiceProfileStatus;
  created_at: string;
  updated_at: string;
}

export interface TTSVoiceProfileResult {
  profile: TTSVoiceProfile;
  replayed: boolean;
}

export interface AIRuntimeRunPlan {
  phases: Array<"opening" | "selling" | "closing">;
  opening: Record<string, unknown>;
  selling: Array<Record<string, unknown>>;
  closing: Record<string, unknown>;
  persona?: string;
}

export interface AIRuntimeCatalogPreparation {
  product_count: number;
  plan?: AIRuntimeRunPlan;
}

// Where a part's words came from. Missing or unrecognised means an older script: unknown, never "AI".
export type ScriptPartSource = "llm" | "fallback" | "manual";
export type FallbackReasonCode =
  | "coverage_missing"
  | "facts_mismatch"
  | "unfinished_text"
  | "wording_unsuitable"
  | "provider_unavailable"
  | "time_budget_exhausted"
  | "unknown";

// Every field except index and text is additive: an older server sends only those two.
export interface MerchantScriptPart {
  segment_index: number;
  display_text: string;
  part_id?: string;
  segment_id?: string;
  source?: ScriptPartSource | null;
  fallback_reason_code?: FallbackReasonCode | string | null;
  brief?: { schema_version?: number; role?: string; speech_act?: string; purpose?: string } | null;
  repeated_opening?: boolean;
  needs_regeneration?: boolean;
}

// The server could not tell what an older part is for: the owner chooses before it is rewritten.
export interface PartNeedsIntent {
  needs_intent: true;
}

// The rewrite was refused or failed; `failed` is the reason for the owner (Vietnamese).
export interface PartFailed {
  failed: string;
  // 429 SCRIPT_PART_FAILURE_LIMIT: no more rewrites this session, edit by hand.
  limitReached?: boolean;
}

export interface MerchantDraftInput {
  product_id: string;
  // Only for messages on this screen; never sent.
  product_name?: string;
  display_text: string;
  spoken_text?: string;
  expected_version_id?: string;
  parts?: Array<{ part_id?: string; segment_id?: string; display_text: string }>;
}

export interface MerchantPreparationItem {
  state:
    | "EMPTY"
    | "DRAFT"
    | "REVIEWABLE"
    | "APPROVED"
    | "GATE_FAILED"
    | "PLANNING"
    | "GENERATING"
    | "FAILED";
  current_version_id?: string;
  approved_version_id?: string;
  current_version?: {
    id: string;
    display_text: string;
    spoken_text: string;
    parts?: MerchantScriptPart[];
  } | null;
  needs_attention_count?: number;
  needs_attention_part_ids?: string[];
  gate?: {
    state: "passed" | "gate_failed";
    violations?: Array<{
      message: string;
      rule_id?: string;
      segment_index?: number | null;
      severity?: "error" | "warning";
    }>;
  } | null;
}

export interface ScriptGenerationProduct {
  product_id: string;
  state: "pending" | "running" | "done" | "failed";
  message?: string;
  recovered_parts?: number;
}

export interface ScriptGeneration {
  status: "idle" | "running" | "succeeded" | "partial" | "failed";
  total: number;
  done: number;
  products: ScriptGenerationProduct[];
  remaining_generations?: number;
  generation_limit?: number;
  remaining_part_generations?: number;
  part_generation_limit?: number;
  target_duration_s?: number;
}

// One verdict of GET .../ai-runtime/sessions/{id}/prepare-check. A passing check may carry a code and
// message as a warning; messages are Vietnamese and safe to show the owner.
export interface PrepareCheck {
  id: string;
  ok: boolean;
  code?: string;
  message?: string;
}

export interface PrepareCheckReport {
  ok: boolean;
  checks: PrepareCheck[];
}

export interface MerchantPreparation {
  id: string;
  // Set by the API when a price, discount, claim or the product list changed after the script was made.
  facts_changed?: boolean;
  product_ids: string[];
  items: Record<string, MerchantPreparationItem>;
  merchant_scope: {
    tenant_id: string;
    business_session_id: string;
    fact_source: string;
    product_facts_version: string;
    promotion_version: string;
    facts_valid_until?: string;
  };
}

export type RealtimeConnectionState =
  "idle" | "connecting" | "connected" | "reconnecting" | "closed" | "error";

export interface RealtimeEvent {
  event_id: string;
  event_type: string;
  event_version?: string;
  tenant_id: string;
  session_id?: string;
  correlation_id?: string;
  occurred_at: string;
  source_topic?: string;
  sequence?: number;
  payload?: Record<string, unknown>;
}

export interface LiveChatEntry {
  id: string;
  kind: "viewer" | "ai" | "system" | "moderation";
  platform?: Platform;
  author: string;
  text: string;
  occurred_at: string;
  // Join key to the Runtime's per-comment facts (see live-follow); absent when a part is missing.
  comment_key?: string;
  priority?: number;
  sentiment?: string;
  amount?: string;
}

export interface LiveKitEgressStream {
  url?: string;
  started_at?: string;
  ended_at?: string;
  status?: string;
  error?: string;
}

export interface LiveKitEgress {
  egress_id: string;
  room_id?: string;
  room_name?: string;
  status: string;
  started_at?: string;
  ended_at?: string;
  updated_at?: string;
  stream_results?: LiveKitEgressStream[];
  file_results?: Array<{ filename?: string; location?: string; size?: number }>;
  recording_artifact_id?: string;
  error?: string;
  error_code?: number;
  details?: string;
}

export interface BroadcastDestination {
  id: string;
  tenant_id: string;
  platform: Platform;
  name: string;
  status: "active" | "disabled";
  redacted_url: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CreateBroadcastDestinationInput {
  platform: Platform;
  name: string;
  rtmp_url?: string;
  stream_url?: string;
  stream_key?: string;
}

export interface StatusEvent {
  id: string;
  session_id: string;
  tenant_id: string;
  from_status?: StreamStatus;
  to_status: StreamStatus;
  reason?: string;
  actor_id?: string;
  occurred_at: string;
}

export interface ModerationQueueItem {
  id: string;
  tenant_id: string;
  session_id?: string;
  platform: Platform | "tiktok";
  source_type:
    "chat_message" | "ai_output" | "platform_webhook" | "operator_report" | "system_policy";
  subject_type: "comment" | "reply" | "script" | "product_claim" | "user" | "stream" | "other";
  author_username?: string;
  content_text: string;
  content_language?: string;
  categories?: string[];
  severity: ModerationSeverity;
  priority: number;
  status: ModerationStatus;
  risk_score?: number;
  policy_reason?: string;
  reviewer_id?: string;
  due_at?: string;
  created_at?: string;
}

// Audit event of a queue item. approved_not_delivered (P0-FB-015) records that an
// approval never reached the AI, with metadata.reason.
export interface ModerationQueueEvent {
  id: string;
  item_id: string;
  event_type:
    "created" | "updated" | "assigned" | "decision" | "deleted" | "approved_not_delivered";
  reason?: string;
  metadata?: Record<string, unknown>;
  occurred_at?: string;
}

export interface RuleEvaluationResult {
  version: string;
  action: "allow" | "review" | "block" | "escalate";
  status?: ModerationStatus;
  severity: ModerationSeverity;
  priority: number;
  risk_score: number;
  categories?: string[];
  policy_reason?: string;
  passed: boolean;
}

export interface PlatformRouteRequest {
  tenant_id: string;
  session_id: string;
  stream_id?: string;
  platform: Platform;
  event_id?: string;
  request_id?: string;
  correlation_id?: string;
  idempotency_key?: string;
  received_at?: string;
  payload: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface PlatformRouteResponse {
  status: "accepted" | "duplicate" | "skipped";
  platform: Platform;
  count: number;
  routed: number;
  duplicates: number;
  skipped?: Array<{ event_id?: string; reason: string }>;
  events?: Array<Record<string, unknown>>;
  results?: Array<Record<string, unknown>>;
}

export type PlatformAccessLevel =
  | "public_api"
  | "public_api_limited"
  | "app_review"
  | "partner_approval"
  | "manual_rtmp"
  | "custom";

export type PlatformIntegrationState =
  | "connected"
  | "ready_to_connect"
  | "missing_credentials"
  | "requires_partner_approval"
  | "manual_setup"
  | "implementation_pending";

export interface PlatformCapabilities {
  oauth: boolean;
  create_live: boolean;
  rtmp_publish: boolean;
  live_chat_read: boolean;
  live_chat_write: boolean;
  webhooks: boolean;
  viewer_metrics: boolean;
  commerce: boolean;
  content_publishing: boolean;
}

export interface PlatformDefinition {
  id: Platform;
  name: string;
  category: string;
  access_level: PlatformAccessLevel;
  connection_modes: string[];
  capabilities: PlatformCapabilities;
  documentation_url?: string;
  notes?: string[];
}

export interface PlatformIntegrationStatus {
  platform: PlatformDefinition;
  state: PlatformIntegrationState;
  configured: boolean;
  partner_approved: boolean;
  rtmp_enabled: boolean;
  webhook_configured: boolean;
  connection_count: number;
  active_connection_count: number;
  missing_configuration?: string[];
  required_actions?: string[];
  oauth_adapter_available?: boolean;
  live_control_available?: boolean;
}

export interface PlatformIntegrationCatalog {
  tenant_id: string;
  generated_at: string;
  items: PlatformIntegrationStatus[];
}

export type CommentReadinessState =
  "ready" | "provisioning" | "degraded" | "action_required" | "unavailable";
export type CommentSourceMode = "provider_api" | "companion" | "unavailable";

export interface SessionCommentReadiness {
  tenant_id: string;
  session_id: string;
  platform: Platform;
  account_connected: boolean;
  session_linked: boolean;
  source_mode: CommentSourceMode;
  state: CommentReadinessState;
  provider_binding_state?: string;
  realtime_comments_entitled: boolean;
  active_companion_count: number;
  pending_delivery_count: number;
  last_source_success_at?: string;
  last_comment_at?: string;
  updated_at: string;
}

export interface TikTokAuthorizationURL {
  authorization_url: string;
  state: string;
  redirect_uri: string;
  scopes: string[];
  expires_at: string;
}

export interface PlatformAuthorizationURL extends TikTokAuthorizationURL {
  platform: Platform;
}

export interface PlatformOAuthConnection {
  id: string;
  tenant_id: string;
  platform: Platform;
  external_account_id: string;
  account_name: string;
  status: string;
  token_expires_at?: string;
  refresh_expires_at?: string;
  metadata?: Record<string, unknown>;
  facebook_comment_access?: FacebookCommentAccess;
  created_at: string;
  updated_at: string;
}

export type FacebookCommentAccess = FacebookCommentAccessContract;

export interface PlatformOAuthExchangeResponse {
  platform: Platform;
  connections: PlatformOAuthConnection[];
}

export interface TikTokConnection {
  id: string;
  tenant_id: string;
  platform: "tiktok";
  external_account_id: string;
  account_name: string;
  status: string;
  token_expires_at?: string;
  refresh_expires_at?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface TikTokConnectionProfile {
  connection_id: string;
  open_id: string;
  union_id?: string;
  display_name: string;
  avatar_url?: string;
}

export interface TikTokExchangeCodeResponse {
  connection: TikTokConnection;
  profile: TikTokConnectionProfile;
}

export interface MediaJobRequest {
  tenant_id: string;
  user_id: string;
  session_id: string;
  stream_id?: string;
  script_id?: string;
  script: string;
  language?: string;
  style?: string;
  duration_ms?: number;
  output_types?: string[];
  metadata?: Record<string, unknown>;
}

export interface Artifact {
  id: string;
  tenant_id: string;
  job_id?: string;
  type: "text" | "audio" | "frame" | "image" | "video" | "thumbnail";
  url: string;
  storage_key?: string;
  status: "pending" | "ready" | "failed" | "archived";
  format?: string;
  duration_ms?: number;
  checksum_sha256?: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
}

export interface OBSBrowserSource {
  url: string;
  expires_at: string;
  width: number;
  height: number;
  fps: number;
  refresh_after_seconds: number;
}

export interface CommentRelayGrant {
  id: string;
  tenant_id: string;
  session_id: string;
  label: string;
  created_by: string;
  expires_at: string;
  last_seen_at?: string;
  last_message_at?: string;
  message_count: number;
  revoked_at?: string;
  revoked_by?: string;
  created_at: string;
  updated_at: string;
}

export interface CreatedCommentRelayGrant {
  grant: CommentRelayGrant;
  token: string;
  ingest_path: string;
}

export interface AIRuntimeRuntimeConfig {
  comment_rate?: number;
  max_qa_clusters_per_window?: number;
  qa_window_hard_timeout_sec?: number;
  qa_topic_cooldown_sec?: number;
  answer_cache_variants?: number;
  prepared_turn_depth?: number;
  transient_retry_count?: number;
  demand_pivot_enter_share?: number;
  demand_pivot_exit_share?: number;
  demand_pivot_min_comments?: number;
  demand_pivot_score_margin?: number;
}

export type SessionAssetRole =
  | "primary_video"
  | "intro"
  | "outro"
  | "background"
  | "overlay"
  | "product_showcase"
  | "audio_track"
  | "thumbnail";

export interface PlaybackConfig {
  loop?: boolean;
  autoplay?: boolean;
  volume?: number;
  start_offset_ms?: number;
  ducking_enabled?: boolean;
  ducking_level?: number;
  fade_ms?: number;
  // Overlay assets only: where the picture sits on the live frame (% of the frame). Absent = the
  // whole frame, as before.
  layout?: StageObject & { kind?: StageOverlayKind };
  // Background, or an overlay without layout: how the picture fills the frame (zoom, pan). Absent =
  // cover for a background, contain for an overlay, centred. Never sent together with layout.
  fit?: FrameFit;
}

export interface SessionAssetAttachment {
  id: string;
  tenant_id: string;
  session_id: string;
  artifact_id: string;
  role: SessionAssetRole;
  sort_order: number;
  playback_config: PlaybackConfig;
  attached_by?: string;
  attached_at: string;
  artifact?: Artifact;
}

export interface StudioMediaUploadTicket {
  artifact_id: string;
  upload_url: string;
  headers: Record<string, string>;
  expires_at: string;
}

export interface LiveMetric {
  label: string;
  value: string;
  change: string;
  tone: "good" | "warn" | "danger" | "info";
}

export type BudgetAction = "allow" | "downgrade" | "lock";

export interface BudgetDowngradeProfile {
  disable_video: boolean;
  disable_images: boolean;
  disable_frames: boolean;
  max_resolution?: string;
  max_frame_rate?: number;
  preserve_text: boolean;
  preserve_audio: boolean;
}

export interface BudgetPolicy {
  tenant_id: string;
  enabled: boolean;
  currency: "USD";
  monthly_limit_usd: string;
  downgrade_threshold_bps: number;
  lock_threshold_bps: number;
  reservation_ttl_seconds: number;
  downgrade_profile: BudgetDowngradeProfile;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetSnapshot {
  period_start: string;
  period_end: string;
  actual_cost_usd: string;
  reserved_cost_usd: string;
  evaluated_at: string;
}

export interface BudgetSummary {
  policy: BudgetPolicy;
  snapshot: BudgetSnapshot;
  current_action: BudgetAction;
  current_reason: string;
  used_cost_usd: string;
  remaining_cost_usd: string;
  utilization_bps: number;
}

// P0-FB-018: exact milliseconds from the summary route. A null field was missing or invalid.
export interface LiveCreditSession {
  business_session_id: string;
  generation: string;
  billed_ms: number | null;
  settled_through: string | null;
  stop_reason: string | null;
  finalized: boolean;
}

export interface LiveCreditAdjustment {
  reason_code: string;
  direction: string;
  amount_ms: number | null;
  created_at: string | null;
}

export interface LiveCreditLot {
  id: string;
  granted_ms: number | null;
  remaining_ms: number | null;
  available_at: string | null;
  expires_at: string | null;
}

export interface LiveCreditSummary {
  lots?: LiveCreditLot[];
  nearest_expires_at?: string | null;
  balance_ms: number | null;
  granted_ms: number | null;
  used_ms: number | null;
  outstanding_lease_ms: number | null;
  sessions: LiveCreditSession[];
  last_adjustment: LiveCreditAdjustment | null;
}

// off: route absent or billing disabled (quiet). unavailable: answered with a failure.
export type LiveCreditState =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "forbidden" }
  | { kind: "unavailable" }
  | { kind: "ready"; summary: LiveCreditSummary };

export interface BudgetPolicyUpdate {
  enabled: boolean;
  monthly_limit_usd: string;
  downgrade_threshold_bps: number;
  lock_threshold_bps: number;
  reservation_ttl_seconds: number;
  downgrade_profile: BudgetDowngradeProfile;
  expected_version: number;
}

export interface AnalyticsOverview {
  from: string;
  to: string;
  streams_started: number;
  streams_completed: number;
  streams_failed: number;
  engagements: number;
  unique_viewers: number;
  ai_requests: number;
  ai_failures: number;
  input_tokens: number;
  output_tokens: number;
  gpu_seconds: number;
  moderation_flags: number;
}

export type AnalyticsMetric =
  | "streams_started"
  | "engagements"
  | "ai_requests"
  | "ai_failures"
  | "gpu_seconds"
  | "tokens"
  | "moderation_flags"
  | "usage";

export interface AnalyticsTimeSeriesPoint {
  timestamp: string;
  value: number;
}

export interface AnalyticsTimeSeries {
  metric: AnalyticsMetric;
  interval: "hour" | "day" | "week";
  points: AnalyticsTimeSeriesPoint[];
}

export interface AnalyticsBreakdownItem {
  key: string;
  quantity: number;
  events: number;
}

export type AnalyticsInterval = "minute" | "5m" | "15m" | "hour" | "day" | "week";

export interface AnalyticsViewerSummary {
  latest_viewers: number;
  peak_viewers: number;
  average_viewers: number;
  sample_count: number;
  latest_at?: string;
}

export interface AnalyticsViewerPoint extends AnalyticsViewerSummary {
  timestamp: string;
}

export interface AnalyticsViewerReport {
  from: string;
  to: string;
  interval: AnalyticsInterval;
  session_id?: string;
  platform?: string;
  source: "platform_snapshot";
  summary: AnalyticsViewerSummary;
  points: AnalyticsViewerPoint[];
}

export interface AnalyticsLatencySummary {
  sample_count: number;
  average_ms: number;
  p50_ms: number;
  p90_ms: number;
  p95_ms: number;
  p99_ms: number;
  max_ms: number;
}

export interface AnalyticsLatencyPoint {
  timestamp: string;
  sample_count: number;
  average_ms: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
}

export interface AnalyticsLatencyReport {
  from: string;
  to: string;
  interval: AnalyticsInterval;
  session_id?: string;
  model_id?: string;
  scope: "ai";
  unit: "milliseconds";
  summary: AnalyticsLatencySummary;
  points: AnalyticsLatencyPoint[];
}

export interface AnalyticsCostSummary {
  total_cost_usd: string;
  average_cost_per_event_usd: string;
  event_count: number;
  currency: "USD";
  pricing_basis: "provider_reported";
}

export interface AnalyticsCostPoint {
  timestamp: string;
  cost_usd: string;
  cumulative_cost_usd: string;
  event_count: number;
}

export interface AnalyticsCostBreakdownItem {
  key: string;
  cost_usd: string;
  event_count: number;
  percentage: number;
}

export interface AnalyticsCostReport {
  from: string;
  to: string;
  interval: AnalyticsInterval;
  session_id?: string;
  group_by: "provider" | "model";
  summary: AnalyticsCostSummary;
  points: AnalyticsCostPoint[];
  breakdown: AnalyticsCostBreakdownItem[];
}

export interface WebTrafficSummary {
  page_views: number;
  sessions: number;
  unique_visitors: number;
  clicks: number;
  engaged_sessions: number;
  returning_visitors: number;
  average_views_per_session: number;
  average_clicks_per_session: number;
  average_sessions_per_visitor: number;
  engagement_rate: number;
}

export interface WebTrafficPoint {
  timestamp: string;
  page_views: number;
  sessions: number;
  unique_visitors: number;
  clicks: number;
}

export interface WebTrafficBreakdownItem {
  key: string;
  page_views: number;
  clicks: number;
  sessions: number;
  unique_visitors: number;
}

export interface WebTrafficFrequencyBucket {
  bucket: "1 phiên" | "2-3 phiên" | "4+ phiên";
  visitors: number;
}

export interface WebTrafficReport {
  from: string;
  to: string;
  site_id: string;
  source: "first_party_consent";
  summary: WebTrafficSummary;
  points: WebTrafficPoint[];
  top_pages: WebTrafficBreakdownItem[];
  top_targets: WebTrafficBreakdownItem[];
  frequency: WebTrafficFrequencyBucket[];
}

export interface ActivityEvent {
  id: string;
  at: string;
  title: string;
  detail: string;
  source: string;
  tone: "good" | "warn" | "danger" | "info";
}

export interface BackendModule {
  key: BackendModuleKey;
  label: string;
  description: string;
  endpoints: string[];
  readiness: number;
  risk: "low" | "medium" | "high";
}

export type ProductStatus = "draft" | "active" | "out_of_stock" | "archived";
export type ProductClaimStatus = "draft" | "approved" | "rejected" | "archived";

export interface ProductClaim {
  id: string;
  product_id: string;
  claim_type: string;
  claim_text: string;
  flags?: string[];
  status: ProductClaimStatus;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  tenant_id: string;
  sku?: string;
  name: string;
  short_description: string;
  description: string;
  brand?: string;
  // How the AI host says the brand, e.g. "Lai-ven-to" for "Livento".
  brand_pronunciation?: string;
  category?: string;
  status: ProductStatus;
  price_vnd: number;
  stock: number;
  approved_claims: number;
  pending_claims: number;
  claims?: ProductClaim[];
  created_at: string;
  updated_at: string;
}

export interface ProductInput {
  name?: string;
  sku?: string;
  short_description?: string;
  description?: string;
  brand?: string;
  // "" clears it; omitted keeps the stored value.
  brand_pronunciation?: string;
  category?: string;
  status?: ProductStatus;
  price_vnd?: number;
  stock?: number;
}

export interface SessionProducts {
  session_id: string;
  product_ids: string[];
  locked: boolean;
}
