import { streamStatusLabel } from "../../labels";
import { MerchantScriptReview, SCRIPT_SECTION_ID } from "./MerchantScriptReview";
import { PreparationWindowNotice } from "./PreparationWindowNotice";
import { SessionBackdropSlots } from "./SessionBackdropSlots";
import { SessionObjectEditor } from "./SessionObjectEditor";
import { SessionProductsSummary } from "./SessionProductsSummary";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  FileAudio,
  Image,
  Layers3,
  LoaderCircle,
  Monitor,
  Music2,
  Pause,
  Play,
  Save,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
} from "lucide-react";
import grahamPortrait from "../../../assets/liveavatar-graham-black-suit.webp";
import {
  readStudioCanvasFormat,
  studioCanvasClass,
  studioCanvasFormats,
  studioCastClass,
  type StudioCanvasFormat,
} from "../../studio/studioComposition";
import type {
  AIHost,
  AIRuntimeCatalogPreparation,
  AvatarCatalogItem,
  AIRuntimeHealth,
  Artifact,
  MerchantDraftInput,
  MerchantPreparation,
  PartNeedsIntent,
  PartFailed,
  ScriptGeneration,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StreamSession,
  TTSVoiceProfile,
} from "../../types";
import { api } from "../../api";
import { hostPreviewImage } from "../../features/avatar-picker/logic";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import { NO_SELLABLE_PRODUCTS_MESSAGE } from "../../features/products/productFields";
import { channelStepHidden } from "../../features/studio-actions/guidedStep";
import {
  SHOW_SCRIPT_HINT,
  SHOW_SESSION_BACKGROUND_FOREGROUND,
  SHOW_SESSION_MEDIA_COMPOSER,
  SHOW_SESSION_OBJECT_EDITOR,
  SHOW_STEP2_STREAM_FRAME,
  SHOW_STEP2_VOICE_PANEL,
} from "../../constants/uiFeatures";
import type { AIRuntimeScriptSetBindingResponse } from "../../api/transport";
import { isLayoutEditable } from "../../features/studio-actions/sessionObjects";
import { isMerchantPreparationReady } from "../../features/studio-actions/merchantPreparationReadiness";
import { StudioVoicePanel } from "./StudioVoicePanel";
import type { StudioLayoutPatch } from "../../studio/stageEditor";
import {
  changedProjectFields,
  persistProjectDraft,
  PROJECT_CONFLICT_NOTICE,
  PROJECT_UNVERIFIED_NOTICE,
  PROJECT_DRAFT_LEAVE_NOTICE,
  restoreProjectDraft,
  readLatestStream,
  serverChangedEditedField,
} from "../../features/studio-actions/projectDraft";

type LibraryFilter = "all" | "image" | "video" | "audio";
type PreviewHost = { id: string; name: string; portrait?: string };

export function StudioProjectEditor({
  stream,
  hosts,
  avatarCatalog,
  hostID,
  hostName,
  mediaLibrary,
  sessionAssets,
  runtimeHealth,
  runtimeActive,
  canAuthor,
  scriptApproved,
  runtimeStartedAt,
  catalog,
  voiceProfiles,
  voiceProfilesState,
  selectedVoiceProfileID,
  canOperate,
  busyAction,
  onSave,
  onUpload,
  onAttach,
  onUpdate,
  onDetach,
  onStartRuntime,
  onPrepareCatalog,
  merchantPreparation,
  merchantPreparationBinding,
  onCreateMerchantPreparation,
  onGenerateMerchantScript,
  onRegenerateMerchantPart,
  onCancelMerchantScript,
  onResumeMerchantScript,
  onReloadMerchantPreparation,
  onSaveMerchantPreparationDrafts,
  onSubmitMerchantPreparation,
  onApproveMerchantPreparation,
  onBindMerchantPreparation,
  onSelectVoiceProfile,
  onRefreshVoiceProfiles,
  onCreateVoiceProfile,
  onDeleteVoiceProfile,
  onContinue,
  onManageProducts,
}: {
  onManageProducts: (intent?: "add") => void;
  stream: StreamSession;
  hosts: AIHost[];
  // The look catalog: the stage draws each host with the look it was given.
  avatarCatalog?: AvatarCatalogItem[];
  hostID: string;
  hostName: string;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  runtimeHealth: AIRuntimeHealth | null;
  runtimeActive: boolean;
  // Script-first: the script can be written now (no avatar needed) / every product is approved.
  canAuthor: boolean;
  scriptApproved: boolean;
  runtimeStartedAt?: string;
  catalog: AIRuntimeCatalogPreparation | null;
  voiceProfiles: TTSVoiceProfile[];
  voiceProfilesState: "idle" | "loading" | "ready" | "error";
  selectedVoiceProfileID: string;
  canOperate: boolean;
  busyAction: string | null;
  onSave: (input: {
    title?: string;
    script?: string;
    canvasFormat?: StudioCanvasFormat;
    studioLayout?: StudioLayoutPatch;
  }) => Promise<boolean>;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
  onStartRuntime: () => Promise<void>;
  onPrepareCatalog: () => Promise<void>;
  merchantPreparation: MerchantPreparation | null;
  merchantPreparationBinding: AIRuntimeScriptSetBindingResponse | null;
  onCreateMerchantPreparation: (keepDrafts?: boolean) => Promise<void>;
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
  onReloadMerchantPreparation?: (mode?: "review") => Promise<boolean>;
  onSaveMerchantPreparationDrafts: (drafts: MerchantDraftInput[]) => Promise<boolean>;
  onSubmitMerchantPreparation: (productIDs: string[]) => Promise<MerchantPreparation | null | void>;
  onApproveMerchantPreparation: (
    productIDs: string[],
    versionIDs: Record<string, string>,
  ) => Promise<void>;
  onBindMerchantPreparation: () => Promise<void>;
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
  onContinue: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const projectEditable = ["draft", "scheduled"].includes(stream.status);
  // Frame layout (background, overlay, avatar, pictures, music) stays editable while preparing too.
  const layoutEditable = isLayoutEditable(stream.status);
  const attachmentCountRef = useRef(sessionAssets.length);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const editorRef = useRef<HTMLElement>(null);
  const serverScript =
    typeof stream.metadata?.studio_script === "string" ? stream.metadata.studio_script : "";
  const serverCanvasFormat = readStudioCanvasFormat(stream.metadata);
  const [saved, setSaved] = useState({
    title: stream.title,
    script: serverScript,
    canvasFormat: serverCanvasFormat,
  });
  const [draft, setDraft] = useState(() =>
    restoreProjectDraft(api.userID, stream.tenant_id, stream.id, saved),
  );
  const { title, script } = draft;
  const canvasFormat = draft.canvasFormat as StudioCanvasFormat;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const updateDraft = (patch: Partial<typeof draft>) => {
    const next = { ...latestDraft.current, ...patch };
    latestDraft.current = next;
    persistProjectDraft(api.userID, stream.tenant_id, stream.id, saved, next);
    setDraft(next);
  };
  const [selectedAttachmentID, setSelectedAttachmentID] = useState(sessionAssets.at(-1)?.id || "");
  const [playbackDraft, setPlaybackDraft] = useState<PlaybackConfig>({});
  const selectedAttachment = sessionAssets.find((item) => item.id === selectedAttachmentID) || null;
  const merchantReady = isMerchantPreparationReady(
    merchantPreparation,
    merchantPreparationBinding,
    stream.id,
  );
  const ready = SCRIPT_FIRST_FLOW ? scriptApproved : runtimeActive && merchantReady;
  const busy = Boolean(busyAction);

  useEffect(() => {
    // Polling unrelated metadata must not replace what the merchant is typing.
    if (dirty) return;
    const next = { title: stream.title, script: serverScript, canvasFormat: serverCanvasFormat };
    setSaved(next);
    setDraft(next);
  }, [stream.title, serverScript, serverCanvasFormat]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const beforeNavigation = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || editorRef.current?.contains(target)) return;
      if (!target.closest("button, a, [role='tab']")) return;
      if (!window.confirm(PROJECT_DRAFT_LEAVE_NOTICE)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", beforeNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeNavigation, true);
    };
  }, [dirty]);

  useEffect(() => {
    setPlaybackDraft(selectedAttachment?.playback_config || {});
  }, [selectedAttachment]);

  useEffect(() => {
    if (sessionAssets.length > attachmentCountRef.current) {
      setSelectedAttachmentID(sessionAssets.at(-1)?.id || "");
    }
    attachmentCountRef.current = sessionAssets.length;
    if (selectedAttachmentID && sessionAssets.some((item) => item.id === selectedAttachmentID))
      return;
    setSelectedAttachmentID(sessionAssets.at(-1)?.id || "");
  }, [selectedAttachmentID, sessionAssets]);

  const background = findLastAttachment(sessionAssets, ["background"]);
  const primaryVideo = findLastAttachment(sessionAssets, ["primary_video", "product_showcase"]);
  const audioTrack = findLastAttachment(sessionAssets, ["audio_track"]);
  const filteredMedia = useMemo(
    () => mediaLibrary.filter((item) => filter === "all" || item.type === filter),
    [filter, mediaLibrary],
  );
  const previewHosts = useMemo<PreviewHost[]>(() => {
    const memberIDs = [...(stream.cast || [])]
      .sort((left, right) => left.position - right.position)
      .map((member) => member.ai_host_id);
    const ids = (memberIDs.length ? memberIDs : [hostID]).slice(0, 4);
    return ids.map((id, index) => {
      const host = hosts.find((candidate) => candidate.id === id);
      return {
        id,
        name: host?.name || (index === 0 ? hostName : `Người dẫn AI ${index + 1}`),
        portrait:
          id === "host-mai-001"
            ? grahamPortrait
            : hostPreviewImage(stream.cast, id, avatarCatalog ?? []),
      };
    });
  }, [avatarCatalog, hostID, hostName, hosts, stream.cast]);

  async function importFile(file?: File) {
    if (!file) return;
    const artifact = await onUpload(file);
    if (!artifact) return;
    const role: SessionAssetRole =
      artifact.type === "image"
        ? "background"
        : artifact.type === "audio"
          ? "audio_track"
          : "primary_video";
    await onAttach(artifact, role);
  }

  const [productsState, setProductsState] = useState({
    unsaved: false,
    savedCount: 0,
    loaded: false,
    failed: false,
    sellableCount: 0,
    noInfoCount: 0,
  });
  // Old order: holds "Bắt đầu chuẩn bị". Script-first: holds writing the script, which is made from the
  // saved product list (a list saved later would make the approved script stale).
  const productsBlock = (SCRIPT_FIRST_FLOW ? projectEditable : !runtimeActive)
    ? productsState.unsaved
      ? SCRIPT_FIRST_FLOW
        ? "Bấm “Lưu danh sách sản phẩm” trước khi soạn kịch bản"
        : "Bấm “Lưu danh sách sản phẩm” trước khi bắt đầu chuẩn bị"
      : productsState.failed
        ? "Chưa tải được danh sách sản phẩm; bấm “Thử lại” ở mục Sản phẩm giới thiệu"
        : !productsState.loaded
          ? "Đang tải danh sách sản phẩm…"
          : productsState.savedCount === 0
            ? SCRIPT_FIRST_FLOW
              ? "Chọn ít nhất một sản phẩm rồi bấm “Lưu danh sách sản phẩm” để soạn kịch bản"
              : "Chọn ít nhất một sản phẩm để bắt đầu chuẩn bị"
            : productsState.sellableCount === 0
              ? NO_SELLABLE_PRODUCTS_MESSAGE
              : ""
    : "";
  // The server refuses to prepare a list without a product on sale (NO_SELLABLE_PRODUCTS).
  const noSellable = productsState.loaded && productsState.sellableCount === 0;
  // The script button is the main action of this step but sits below the optional pictures and
  // music: once the products are saved and on sale, a shortcut near them takes the seller there.
  const scriptShortcut =
    canAuthor &&
    !merchantPreparation &&
    productsState.loaded &&
    !productsState.unsaved &&
    productsState.savedCount > 0 &&
    productsState.sellableCount > 0;
  function goToScript() {
    const section = document.getElementById(SCRIPT_SECTION_ID);
    if (!section) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    section.focus({ preventScroll: true });
  }

  async function saveProject() {
    const submitted = { title: title.trim(), script, canvasFormat };
    const changed = changedProjectFields(saved, submitted);
    // Re-read the session right before saving (bounded). If that fails we do not save silently:
    // the draft stays and the merchant retries or explicitly overwrites.
    const latest = await readLatestStream(stream.tenant_id, stream.id, (t, id, signal) =>
      api.getStream(t, id, signal),
    );
    if (!latest && !window.confirm(PROJECT_UNVERIFIED_NOTICE)) return false;
    const source = latest ?? stream;
    const server = {
      title: source.title,
      script:
        typeof source.metadata?.studio_script === "string" ? source.metadata.studio_script : "",
      canvasFormat: readStudioCanvasFormat(source.metadata),
    };
    if (
      latest &&
      serverChangedEditedField(saved, changed, server) &&
      !window.confirm(PROJECT_CONFLICT_NOTICE)
    )
      return false;
    // Untouched fields are not sent: the API replaces what it receives, so sending stale ones
    // would silently undo another person's edit.
    if (!(await onSave(changed as Parameters<typeof onSave>[0]))) return false;
    const merged = { ...server, ...changed } as typeof saved;
    setSaved(merged);
    const current = latestDraft.current;
    const next = (
      JSON.stringify(current) === JSON.stringify(draft) ? merged : current
    ) as typeof draft;
    latestDraft.current = next;
    setDraft(next);
    persistProjectDraft(api.userID, stream.tenant_id, stream.id, merged, next);
    return true;
  }

  async function saveAndContinue() {
    if (projectEditable && !(await saveProject())) return;
    if (!ready && !SCRIPT_FIRST_FLOW) {
      if (!runtimeActive) await onStartRuntime();
      else await onCreateMerchantPreparation();
      return;
    }
    onContinue();
  }

  return (
    <section ref={editorRef} className="studio-editor" aria-labelledby="studio-editor-title">
      <header className="studio-editor-header">
        <div>
          <h1 id="studio-editor-title">Nội dung phiên</h1>
          <small>Trạng thái: {streamStatusLabel(stream.status)}</small>
        </div>
        <label className="studio-project-title">
          <span>Tên phiên</span>
          <input
            value={title}
            onChange={(event) => updateDraft({ title: event.target.value })}
            disabled={!canOperate || busy || !projectEditable}
            maxLength={180}
          />
        </label>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => void saveProject()}
          disabled={!canOperate || busy || !title.trim() || !projectEditable}
        >
          <Save size={16} /> Lưu
        </button>
      </header>

      {dirty && (
        <p role="status" className="studio-editor-dirty">
          Có thay đổi chưa lưu. Bản nháp được giữ trong trình duyệt này.
        </p>
      )}
      <div className={`studio-editor-workspace${SHOW_SESSION_MEDIA_COMPOSER ? "" : " is-simple"}`}>
        {SHOW_SESSION_MEDIA_COMPOSER && (
          <aside className="studio-media-browser" aria-label="Thư viện media">
            <div className="studio-editor-panel-heading">
              <div>
                <strong>Thư viện</strong>
                <small>Ảnh, video và âm thanh có thể tái sử dụng</small>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={!canOperate || busy}
              >
                <Upload size={16} /> Nhập
              </button>
            </div>
            <input
              ref={inputRef}
              className="studio-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm"
              onChange={(event) => {
                void importFile(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
            <div className="studio-media-filters" role="group" aria-label="Lọc thư viện">
              {(["all", "image", "video", "audio"] as const).map((item) => (
                <button
                  type="button"
                  aria-pressed={filter === item}
                  className={filter === item ? "is-active" : ""}
                  onClick={() => setFilter(item)}
                  key={item}
                >
                  {mediaFilterLabel(item)}
                </button>
              ))}
            </div>
            <div className="studio-media-grid">
              {filteredMedia.map((artifact) => (
                <MediaLibraryCard
                  key={artifact.id}
                  artifact={artifact}
                  disabled={!canOperate || busy}
                  onAttach={onAttach}
                />
              ))}
              {filteredMedia.length === 0 && (
                <button
                  type="button"
                  className="studio-media-empty"
                  onClick={() => inputRef.current?.click()}
                >
                  <Upload size={20} />
                  <strong>Nhập media đầu tiên</strong>
                  <small>LIVENTO lưu một lần để bạn dùng lại trong nhiều phiên.</small>
                </button>
              )}
            </div>
          </aside>
        )}

        <aside className="studio-editor-inspector">
          <SessionProductsSummary
            stream={stream}
            canEdit={canOperate && projectEditable}
            preparing={runtimeActive}
            busy={busy}
            onManage={(intent) => {
              if (!dirty || window.confirm(PROJECT_DRAFT_LEAVE_NOTICE)) onManageProducts(intent);
            }}
            onState={setProductsState}
          />
          {scriptShortcut && (
            <div className="studio-script-shortcut">
              <p>
                Sản phẩm đã sẵn sàng. Bước tiếp theo là soạn kịch bản. Hình nền, lớp phủ và nhạc nền
                ở dưới đều không bắt buộc.
              </p>
              <button type="button" className="studio-primary-button" onClick={goToScript}>
                Đi tới soạn kịch bản
              </button>
            </div>
          )}
          {SHOW_SESSION_BACKGROUND_FOREGROUND && (
            <SessionBackdropSlots
              mediaLibrary={mediaLibrary}
              sessionAssets={sessionAssets}
              editable={canOperate && layoutEditable}
              busy={busy}
              onUpload={onUpload}
              onAttach={onAttach}
              onDetach={onDetach}
              canvasFormat={canvasFormat}
              onChangeFormat={
                canOperate && projectEditable
                  ? (format) => updateDraft({ canvasFormat: format })
                  : undefined
              }
            />
          )}
          {SHOW_SESSION_OBJECT_EDITOR && (
            <SessionObjectEditor
              stream={stream}
              host={previewHosts[0]}
              hostCount={previewHosts.length}
              title={title}
              canvasFormat={canvasFormat}
              mediaLibrary={mediaLibrary}
              sessionAssets={sessionAssets}
              canOperate={canOperate}
              projectEditable={layoutEditable}
              busy={busy}
              onSave={onSave}
              onUpload={onUpload}
              onAttach={onAttach}
              onUpdate={onUpdate}
              onDetach={onDetach}
            />
          )}
          {SHOW_SESSION_MEDIA_COMPOSER && (
            <>
              <div className="studio-editor-panel-heading">
                <div>
                  <strong>Điều chỉnh</strong>
                  <small>Chỉ hiện công cụ phù hợp với phần đang chọn</small>
                </div>
              </div>
              {selectedAttachment ? (
                <div className="studio-inspector-controls">
                  <span className="studio-inspector-kind">
                    {assetRoleLabel(selectedAttachment.role)}
                  </span>
                  <strong>{artifactName(selectedAttachment.artifact)}</strong>
                  {selectedAttachment.artifact?.type !== "image" && (
                    <label className="studio-toggle-row">
                      <span>
                        <strong>Lặp trong phiên</strong>
                        <small>Tự phát lại khi media kết thúc</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(playbackDraft.loop)}
                        onChange={(event) =>
                          setPlaybackDraft((current) => ({
                            ...current,
                            loop: event.target.checked,
                          }))
                        }
                        disabled={!canOperate || busy}
                      />
                    </label>
                  )}
                  {selectedAttachment.artifact?.type !== "image" && (
                    <label>
                      <span>
                        {selectedAttachment.role === "audio_track"
                          ? "Âm lượng nhạc nền"
                          : "Âm lượng"}{" "}
                        <strong>{Math.round((playbackDraft.volume ?? 1) * 100)}%</strong>
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={playbackDraft.volume ?? 1}
                        onChange={(event) =>
                          setPlaybackDraft((current) => ({
                            ...current,
                            volume: Number(event.target.value),
                          }))
                        }
                        disabled={!canOperate || busy}
                      />
                    </label>
                  )}
                  {selectedAttachment.role === "audio_track" && (
                    <>
                      <label className="studio-toggle-row">
                        <span>
                          <strong>Tự hạ nhạc khi người dẫn nói</strong>
                          <small>Giữ lời nói rõ mà nhạc vẫn liền mạch</small>
                        </span>
                        <input
                          type="checkbox"
                          checked={playbackDraft.ducking_enabled ?? true}
                          onChange={(event) =>
                            setPlaybackDraft((current) => ({
                              ...current,
                              ducking_enabled: event.target.checked,
                              fade_ms: current.fade_ms ?? 320,
                            }))
                          }
                          disabled={!canOperate || busy}
                        />
                      </label>
                      {(playbackDraft.ducking_enabled ?? true) && (
                        <label>
                          <span>
                            Nhạc khi người dẫn đang nói{" "}
                            <strong>
                              {Math.round((playbackDraft.ducking_level ?? 0.28) * 100)}%
                            </strong>
                          </span>
                          <input
                            type="range"
                            min="0.08"
                            max="0.6"
                            step="0.02"
                            value={playbackDraft.ducking_level ?? 0.28}
                            onChange={(event) =>
                              setPlaybackDraft((current) => ({
                                ...current,
                                ducking_level: Number(event.target.value),
                                fade_ms: current.fade_ms ?? 320,
                              }))
                            }
                            disabled={!canOperate || busy}
                          />
                        </label>
                      )}
                      <div className="studio-audio-automation-note">
                        <Volume2 size={16} />
                        <span>
                          <strong>Âm thanh thông minh</strong>
                          <small>Nhạc tự giảm và trở lại êm khi người dẫn ngừng nói.</small>
                        </span>
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    className="studio-primary-button"
                    onClick={() => void onUpdate(selectedAttachment, playbackDraft)}
                    disabled={!canOperate || busy}
                  >
                    <Check size={16} /> Áp dụng
                  </button>
                  <button
                    type="button"
                    className="studio-danger-text"
                    onClick={() => void onDetach(selectedAttachment.id)}
                    disabled={!canOperate || busy}
                  >
                    <Trash2 size={15} /> Gỡ khỏi phiên
                  </button>
                </div>
              ) : (
                <div className="studio-inspector-empty">
                  <Layers3 size={22} />
                  <strong>Chọn một đoạn trên timeline</strong>
                  <small>Bạn sẽ thấy đúng các điều chỉnh dành cho đoạn đó.</small>
                </div>
              )}
            </>
          )}
          {SHOW_STEP2_VOICE_PANEL && (
            <StudioVoicePanel
              profiles={voiceProfiles}
              state={voiceProfilesState}
              selectedID={selectedVoiceProfileID}
              canOperate={canOperate}
              busyAction={busyAction}
              onSelect={onSelectVoiceProfile}
              onRefresh={onRefreshVoiceProfiles}
              onCreate={onCreateVoiceProfile}
              onDelete={onDeleteVoiceProfile}
            />
          )}
          {SHOW_SCRIPT_HINT && (
            <label className="studio-script-field">
              <span>
                <strong>Kịch bản gợi ý</strong>
                <small>AI tuân theo nội dung đã duyệt trong suốt phiên phát.</small>
                {!projectEditable && (
                  <small>
                    Tên, tỷ lệ màn hình và gợi ý đã khóa khi bắt đầu chuẩn bị. Bạn vẫn có thể rà
                    soát và duyệt nội dung bên dưới.
                  </small>
                )}
              </span>
              <textarea
                value={script}
                onChange={(event) => updateDraft({ script: event.target.value })}
                placeholder="Ví dụ: Chào khách, giới thiệu ưu đãi, trả lời câu hỏi..."
                rows={6}
                disabled={!canOperate || busy || !projectEditable}
              />
            </label>
          )}
        </aside>

        {(SHOW_STEP2_STREAM_FRAME || SHOW_SESSION_MEDIA_COMPOSER) && (
          <main className="studio-editor-preview-column">
            {SHOW_STEP2_STREAM_FRAME && (
              <div className="studio-canvas-toolbar" aria-label="Chọn tỷ lệ khung phát">
                <div>
                  <strong>Khung phát</strong>
                  <small>Chọn tỷ lệ hình khi phát</small>
                </div>
                <div role="radiogroup" aria-label="Tỷ lệ màn hình">
                  {studioCanvasFormats.map((format) => {
                    const Icon =
                      format.id === "portrait"
                        ? Smartphone
                        : format.id === "landscape"
                          ? Monitor
                          : Square;
                    return (
                      <button
                        key={format.id}
                        type="button"
                        role="radio"
                        aria-checked={canvasFormat === format.id}
                        className={canvasFormat === format.id ? "is-active" : ""}
                        onClick={() => updateDraft({ canvasFormat: format.id })}
                        disabled={!canOperate || busy || !projectEditable}
                        title={format.detail}
                      >
                        <Icon size={15} />
                        <span>{format.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {SHOW_SESSION_MEDIA_COMPOSER && (
              <>
                <StudioPreview
                  canvasFormat={canvasFormat}
                  background={background}
                  projectVideo={primaryVideo}
                  audioTrack={audioTrack}
                  hosts={previewHosts}
                  title={title}
                />
                <div className="studio-simple-timeline" aria-label="Timeline phiên">
                  <div className="studio-timeline-ruler">
                    <span>00:00</span>
                    <span>TỰ ĐỘNG LẶP</span>
                  </div>
                  <TimelineLane
                    icon={Image}
                    label="Nền"
                    assets={sessionAssets.filter((item) => item.role === "background")}
                    selectedID={selectedAttachmentID}
                    onSelect={setSelectedAttachmentID}
                  />
                  <TimelineLane
                    icon={Video}
                    label="Video"
                    assets={sessionAssets.filter((item) =>
                      ["primary_video", "intro", "outro", "product_showcase"].includes(item.role),
                    )}
                    selectedID={selectedAttachmentID}
                    onSelect={setSelectedAttachmentID}
                  />
                  <TimelineLane
                    icon={Sparkles}
                    label="Người dẫn AI"
                    fixedLabel={previewHosts.map((host) => host.name).join(" · ")}
                  />
                  <TimelineLane
                    icon={FileAudio}
                    label="Âm thanh"
                    assets={sessionAssets.filter((item) => item.role === "audio_track")}
                    selectedID={selectedAttachmentID}
                    onSelect={setSelectedAttachmentID}
                  />
                </div>
              </>
            )}
          </main>
        )}
      </div>

      <MerchantScriptReview
        tenantID={stream.tenant_id}
        preparation={merchantPreparation}
        canAuthor={canAuthor}
        hasRuntime={runtimeActive}
        blockReason={productsBlock}
        canOperate={canOperate}
        busy={busy}
        sessionID={stream.id}
        onCreate={onCreateMerchantPreparation}
        onGenerate={onGenerateMerchantScript}
        onRegeneratePart={onRegenerateMerchantPart}
        onCancelGenerate={onCancelMerchantScript}
        onResume={onResumeMerchantScript}
        onReload={onReloadMerchantPreparation && (() => onReloadMerchantPreparation("review"))}
        onSaveDrafts={onSaveMerchantPreparationDrafts}
        onSubmit={onSubmitMerchantPreparation}
        onApprove={onApproveMerchantPreparation}
        onBind={onBindMerchantPreparation}
        noInfoCount={productsState.loaded ? productsState.noInfoCount : 0}
        noSellable={noSellable}
        onManageProducts={() => {
          if (!dirty || window.confirm(PROJECT_DRAFT_LEAVE_NOTICE)) onManageProducts();
        }}
      />

      <footer className="studio-editor-footer">
        <div className="studio-editor-readiness">
          {SCRIPT_FIRST_FLOW ? (
            <Readiness label="Kịch bản đã duyệt" ready={scriptApproved} />
          ) : (
            <>
              <Readiness
                label="Hình ảnh người dẫn"
                ready={Boolean(runtimeHealth?.render_backend || runtimeActive)}
              />
              <Readiness label="Người dẫn AI" ready={runtimeActive} />
              <Readiness label="Nội dung đã phê duyệt" ready={merchantReady} />
            </>
          )}
        </div>
        {!SCRIPT_FIRST_FLOW && runtimeActive && runtimeStartedAt && (
          <PreparationWindowNotice startedAt={runtimeStartedAt} />
        )}
        {!SCRIPT_FIRST_FLOW && busyAction === "ai-runtime-start" && (
          <p className="merchant-script-next" role="status">
            Đang chuẩn bị, thường mất 1–2 phút. Đừng đóng trang.
          </p>
        )}
        <button
          type="button"
          className="studio-primary-button"
          onClick={() => void saveAndContinue()}
          disabled={
            !canOperate ||
            busy ||
            (SCRIPT_FIRST_FLOW ? !ready : !runtimeHealth?.ok) ||
            !title.trim() ||
            // Starting preparation locks the product list, so it must be chosen and saved first.
            (!SCRIPT_FIRST_FLOW && Boolean(productsBlock)) ||
            // Once preparation is running, the next action lives in the "Soạn lời cho KOL AI" box above.
            Boolean(runtimeActive && !ready)
          }
        >
          {busy ? <LoaderCircle className="studio-spin" size={17} /> : <Sparkles size={17} />}
          {ready
            ? channelStepHidden(stream, SCRIPT_FIRST_FLOW)
              ? "Tiếp tục kết nối avatar"
              : "Tiếp tục chọn kênh"
            : SCRIPT_FIRST_FLOW
              ? "Duyệt kịch bản ở trên để tiếp tục"
              : !runtimeActive
                ? productsBlock || "Bắt đầu chuẩn bị"
                : "Hoàn tất kịch bản ở trên"}
        </button>
      </footer>
    </section>
  );
}

function StudioPreview({
  canvasFormat,
  background,
  projectVideo,
  audioTrack,
  hosts,
  title,
}: {
  canvasFormat: StudioCanvasFormat;
  background?: SessionAssetAttachment;
  projectVideo?: SessionAssetAttachment;
  audioTrack?: SessionAssetAttachment;
  hosts: PreviewHost[];
  title: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setPlaying(false);
    videoRef.current?.pause();
    audioRef.current?.pause();
  }, [audioTrack?.id, projectVideo?.id]);

  async function togglePlayback() {
    const media = [videoRef.current, audioRef.current].filter(
      (element): element is HTMLMediaElement => Boolean(element),
    );
    if (playing) {
      media.forEach((element) => element.pause());
      setPlaying(false);
      return;
    }
    media.forEach((element) => {
      const attachment = element === videoRef.current ? projectVideo : audioTrack;
      element.volume = clampVolume(attachment?.playback_config.volume);
    });
    await Promise.all(media.map((element) => element.play().catch(() => undefined)));
    setPlaying(true);
  }

  const hasProjectVideo = Boolean(projectVideo?.artifact?.url);
  const castClass = studioCastClass(hosts.length, hasProjectVideo);

  return (
    <div
      className={`studio-editor-preview ${studioCanvasClass(canvasFormat)} ${castClass}`}
      aria-label="Bản xem trước khung livestream"
    >
      <PreviewBackground attachment={background} />
      {!background && <div className="studio-preview-background studio-preview-brand-background" />}
      {hasProjectVideo && (
        <video
          ref={videoRef}
          className="studio-preview-project-video"
          src={projectVideo?.artifact?.url}
          loop={projectVideo?.playback_config.loop ?? true}
          playsInline
        />
      )}
      <div className="studio-preview-vignette" />
      <div className="studio-preview-cast">
        {hosts.map((host) =>
          host.portrait ? (
            <img
              key={host.id}
              className="studio-preview-host"
              src={host.portrait}
              alt={`Người dẫn AI ${host.name}`}
            />
          ) : (
            <div
              key={host.id}
              className="studio-preview-host studio-preview-host-placeholder"
              aria-label={`Vị trí người dẫn AI ${host.name}`}
            >
              <span>{initials(host.name)}</span>
            </div>
          ),
        )}
      </div>
      <div className="studio-preview-live-chip">
        <span /> Xem trước
      </div>
      {audioTrack && (
        <div className="studio-preview-audio-chip">
          <Music2 size={13} />
          <span>Nhạc nền</span>
          <small>
            {(audioTrack.playback_config.ducking_enabled ?? true)
              ? "Tự hạ khi người dẫn nói"
              : `${Math.round((audioTrack.playback_config.volume ?? 1) * 100)}%`}
          </small>
        </div>
      )}
      <div className="studio-preview-lower-third">
        <small>Người dẫn AI LIVENTO</small>
        <strong>{title || hosts[0]?.name || "AI Livestream"}</strong>
      </div>
      <button
        type="button"
        className="studio-preview-play"
        aria-label={playing ? "Tạm dừng bản xem trước" : "Phát bản xem trước"}
        onClick={() => void togglePlayback()}
      >
        {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
      </button>
      {audioTrack?.artifact?.url && (
        <audio
          ref={audioRef}
          src={audioTrack.artifact.url}
          loop={audioTrack.playback_config.loop ?? true}
        />
      )}
    </div>
  );
}

function PreviewBackground({ attachment }: { attachment?: SessionAssetAttachment }) {
  const artifact = attachment?.artifact;
  if (!artifact?.url) return null;
  if (artifact.type === "video")
    return (
      <video
        className="studio-preview-background"
        src={artifact.url}
        muted
        autoPlay
        loop
        playsInline
      />
    );
  return <img className="studio-preview-background" src={artifact.url} alt="" />;
}

function MediaLibraryCard({
  artifact,
  disabled,
  onAttach,
}: {
  artifact: Artifact;
  disabled: boolean;
  onAttach: (artifact: Artifact, role: SessionAssetRole) => Promise<boolean>;
}) {
  const role: SessionAssetRole =
    artifact.type === "image"
      ? "background"
      : artifact.type === "audio"
        ? "audio_track"
        : "primary_video";
  return (
    <button
      type="button"
      className="studio-media-card"
      onClick={() => void onAttach(artifact, role)}
      disabled={disabled}
      title={artifact.type === "image" ? "Dùng làm background" : "Thêm vào timeline"}
    >
      <span>
        {artifact.type === "image" ? (
          <img src={artifact.url} alt="" loading="lazy" />
        ) : artifact.type === "video" ? (
          <video src={artifact.url} muted preload="metadata" />
        ) : (
          <FileAudio size={26} />
        )}
      </span>
      <small>{artifactName(artifact)}</small>
      <strong>
        {artifact.type === "image"
          ? "Dùng làm nền"
          : artifact.type === "video"
            ? "Thêm video"
            : "Thêm âm thanh"}
      </strong>
    </button>
  );
}

function TimelineLane({
  icon: Icon,
  label,
  assets = [],
  fixedLabel,
  selectedID,
  onSelect,
}: {
  icon: typeof Image;
  label: string;
  assets?: SessionAssetAttachment[];
  fixedLabel?: string;
  selectedID?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <div className="studio-timeline-lane">
      <span>
        <Icon size={15} />
        {label}
      </span>
      <div>
        {fixedLabel ? (
          <span className="studio-timeline-clip is-kol">{fixedLabel}</span>
        ) : assets.length ? (
          assets.map((asset) => (
            <button
              type="button"
              key={asset.id}
              className={`studio-timeline-clip${selectedID === asset.id ? " is-selected" : ""}`}
              onClick={() => onSelect?.(asset.id)}
            >
              {artifactName(asset.artifact)}
            </button>
          ))
        ) : (
          <span className="studio-timeline-placeholder">Thêm {label.toLowerCase()}</span>
        )}
      </div>
    </div>
  );
}

function Readiness({ label, ready }: { label: string; ready: boolean }) {
  return (
    <span className={ready ? "is-ready" : ""}>
      {ready ? <Check size={14} /> : <span />}
      {label}
    </span>
  );
}

function findLastAttachment(assets: SessionAssetAttachment[], roles: SessionAssetRole[]) {
  return [...assets].reverse().find((item) => roles.includes(item.role));
}

function artifactName(artifact?: Artifact) {
  const name = artifact?.metadata?.file_name;
  return typeof name === "string" && name.trim()
    ? name
    : artifact?.type === "image"
      ? "Hình ảnh"
      : artifact?.type === "audio"
        ? "Âm thanh"
        : "Video của phiên";
}

function mediaFilterLabel(filter: LibraryFilter) {
  return filter === "all"
    ? "Tất cả"
    : filter === "image"
      ? "Ảnh"
      : filter === "video"
        ? "Video"
        : "Âm thanh";
}

function assetRoleLabel(role: SessionAssetRole) {
  if (role === "background") return "Background";
  if (role === "audio_track") return "Âm thanh";
  if (role === "intro") return "Mở đầu";
  if (role === "outro") return "Kết thúc";
  return "Video của phiên";
}

function clampVolume(value?: number) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value as number));
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "AI"
  );
}
