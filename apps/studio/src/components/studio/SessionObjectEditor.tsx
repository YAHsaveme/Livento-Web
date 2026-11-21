import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type {
  Artifact,
  PlaybackConfig,
  SessionAssetAttachment,
  SessionAssetRole,
  StreamSession,
} from "../../types";
import { currentAttachment } from "../../features/studio-actions/sessionBackdrop";
import { placementPlayback } from "../../features/studio-actions/sessionObjects";
import {
  applyQuickAction,
  buildEditorObjects,
  defaultPlacedObject,
  flatOverlayAssets,
  lowerZ,
  nudgeObject,
  normalizeObject,
  otherZs,
  raiseZ,
  readStudioLayout,
  resetPlacedObject,
  sameObject,
  zOf,
  type QuickAction,
  type StudioLayoutPatch,
} from "../../studio/stageEditor";
import { parseOverlayKind, type StageObject } from "../../studio/stageLayout";
import type { StudioCanvasFormat } from "../../studio/studioComposition";
import { BackgroundMusicSlot } from "./BackgroundMusicSlot";
import { StageEditor, type StageHost } from "./StageEditor";
import { StageToolbar } from "./StageToolbar";
import { StickerPanel, type PictureKind } from "./StickerPanel";
import { useDebouncedFlush } from "./useDebouncedFlush";

const NUDGE_SAVE_DELAY_MS = 500;

// "Bố cục khung hình": drag the host, the order card and pictures on a preview that is drawn by
// the same code as the live frame. Nothing is sent while dragging; the final placement is saved
// once on release, and put back (with the error toast the action already shows) if the save fails.
export function SessionObjectEditor({
  stream,
  host,
  liveAvatar,
  hostCount,
  title,
  canvasFormat,
  mediaLibrary,
  sessionAssets,
  canOperate,
  projectEditable,
  busy,
  onSave,
  onUpload,
  onAttach,
  onUpdate,
  onDetach,
}: {
  stream: StreamSession;
  host?: StageHost;
  // Set on the on-air page: the avatar is drawn from the LiveKit video instead of a portrait.
  liveAvatar?: RefObject<HTMLVideoElement | null>;
  hostCount: number;
  title: string;
  canvasFormat: StudioCanvasFormat;
  mediaLibrary: Artifact[];
  sessionAssets: SessionAssetAttachment[];
  canOperate: boolean;
  // The API still accepts layout changes (draft, scheduled, live or paused): the host and the order
  // card can be placed.
  projectEditable: boolean;
  busy: boolean;
  onSave: (input: { studioLayout: StudioLayoutPatch }) => Promise<boolean>;
  onUpload: (file: File) => Promise<Artifact | null>;
  onAttach: (
    artifact: Artifact,
    role: SessionAssetRole,
    playback?: PlaybackConfig,
  ) => Promise<boolean>;
  onUpdate: (attachment: SessionAssetAttachment, playback: PlaybackConfig) => Promise<boolean>;
  onDetach: (attachmentID: string) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, StageObject>>({});
  const [saving, setSaving] = useState(false);
  // Arrow-key presses wait briefly for more presses before they are saved as one change.
  const [nudging, setNudging] = useState(false);
  const [orderTagDefault, setOrderTagDefault] = useState<StageObject | null>(null);
  const draftsRef = useRef(drafts);
  const pendingNudge = useRef<string | null>(null);
  const singleHost = hostCount <= 1;
  const studioEditable = canOperate && projectEditable && singleHost;

  const studioLayout = useMemo(() => readStudioLayout(stream.metadata), [stream.metadata]);
  const base = useMemo(
    () =>
      buildEditorObjects({
        assets: sessionAssets,
        studioLayout,
        canvasFormat,
        orderTagDefault,
        studioEditable,
        assetsEditable: canOperate,
        assetsRemovable: canOperate && projectEditable,
      }),
    [
      sessionAssets,
      studioLayout,
      canvasFormat,
      orderTagDefault,
      studioEditable,
      canOperate,
      projectEditable,
    ],
  );
  const objects = useMemo(
    () =>
      base.map((entry) =>
        drafts[entry.id] ? { ...entry, object: drafts[entry.id], placed: true } : entry,
      ),
    [base, drafts],
  );
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const selected = objects.find((entry) => entry.id === selectedId);
  const flatOverlays = useMemo(() => flatOverlayAssets(sessionAssets), [sessionAssets]);
  const background = currentAttachment(sessionAssets, "background");

  // A picture that was just added becomes the selected one.
  const knownPictures = useRef(
    new Set(base.filter((entry) => entry.source.type === "asset").map((entry) => entry.id)),
  );
  useEffect(() => {
    const ids = base.filter((entry) => entry.source.type === "asset").map((entry) => entry.id);
    const added = ids.find((id) => !knownPictures.current.has(id));
    knownPictures.current = new Set(ids);
    if (added) setSelectedId(added);
  }, [base]);

  const setDraft = useCallback((id: string, object: StageObject | null) => {
    const next = { ...draftsRef.current };
    if (object) next[id] = object;
    else delete next[id];
    draftsRef.current = next;
    setDrafts(next);
  }, []);

  async function withSaving<T>(action: () => Promise<T>) {
    setSaving(true);
    try {
      return await action();
    } finally {
      setSaving(false);
    }
  }

  // Saves one object's placement. Whatever the outcome the draft is dropped: on success the
  // refreshed session/assets carry the new placement, on failure the old one comes back.
  async function commit(id: string, next: StageObject) {
    const entry = objectsRef.current.find((item) => item.id === id);
    if (!entry) return false;
    const saved = normalizeObject(next, entry.kind);
    try {
      return await withSaving(() =>
        entry.source.type === "studio"
          ? onSave({ studioLayout: { [entry.source.key]: saved } })
          : onUpdate(
              entry.source.attachment,
              placementPlayback(
                entry.source.attachment.playback_config,
                parseOverlayKind(entry.kind),
                saved,
              ),
            ),
      );
    } finally {
      setDraft(id, null);
    }
  }

  const nudgeSave = useDebouncedFlush(() => {
    const id = pendingNudge.current;
    pendingNudge.current = null;
    setNudging(false);
    const draft = id ? draftsRef.current[id] : undefined;
    if (id && draft) void commit(id, draft);
  }, NUDGE_SAVE_DELAY_MS);

  function nudge(id: string, key: string) {
    const entry = objectsRef.current.find((item) => item.id === id);
    if (saving || !entry?.editable || !entry.object) return;
    // Another object's keys are still waiting to be saved: ignore until they are.
    if (pendingNudge.current && pendingNudge.current !== id) return;
    pendingNudge.current = id;
    setNudging(true);
    setDraft(id, nudgeObject(entry.object, key, entry.kind));
    nudgeSave.schedule();
  }

  async function quick(action: QuickAction) {
    if (!selected?.object || !selected.editable || saving || nudging) return;
    const current = normalizeObject(selected.object, selected.kind);
    const next = applyQuickAction(action, current, selected.kind, otherZs(objects, selected.id));
    if (sameObject(current, next)) return;
    setDraft(selected.id, next);
    await commit(selected.id, next);
  }

  async function reset() {
    if (!selected || !selected.editable || saving || nudging) return;
    if (selected.source.type === "studio") {
      const key = selected.source.key;
      await withSaving(() => onSave({ studioLayout: { [key]: null } }));
      return;
    }
    const next = resetPlacedObject(selected);
    setDraft(selected.id, next);
    await commit(selected.id, next);
  }

  async function remove() {
    if (selected?.source.type !== "asset" || !selected.removable || saving) return;
    const id = selected.id;
    const removed = await withSaving(() => onDetach(id));
    if (removed) setSelectedId(null);
  }

  async function addPicture(artifact: Artifact, kind: PictureKind) {
    const object = defaultPlacedObject(kind, objects);
    return onAttach(artifact, "overlay", placementPlayback(undefined, kind, object));
  }

  const rememberOrderTagDefault = useCallback(
    (object: StageObject) =>
      setOrderTagDefault((current) => (current && sameObject(current, object) ? current : object)),
    [],
  );

  const zs = selected ? otherZs(objects, selected.id) : [];
  const z = selected ? zOf(selected) : 0;
  const lockedNote = !canOperate
    ? ""
    : !projectEditable
      ? "Phiên đang chuẩn bị nên khung hình tạm khóa. Bạn chỉnh lại được khi phiên lên sóng."
      : !singleHost
        ? "Phiên có nhiều người dẫn nên hệ thống tự xếp vị trí người dẫn."
        : "";

  return (
    <section className="session-object-editor" aria-label="Bố cục khung hình">
      <div className="session-backdrop-head">
        <strong>Bố cục khung hình</strong>
        <small>
          Kéo thả người dẫn, thẻ mã đơn và ảnh ngay trên khung. Khung này giống hệt khung phát khi
          lên sóng.
        </small>
      </div>
      <StageEditor
        canvasFormat={canvasFormat}
        title={title}
        host={host}
        liveAvatar={liveAvatar}
        background={background}
        flatOverlays={flatOverlays}
        objects={objects}
        selectedId={selected?.id ?? null}
        locked={saving || nudging}
        onSelect={setSelectedId}
        onDraft={setDraft}
        onCommit={(id, object) => void commit(id, object)}
        onAbort={(id) => setDraft(id, null)}
        onNudge={nudge}
        onOrderTagDefault={rememberOrderTagDefault}
      />
      {lockedNote && <small className="stage-editor-note">{lockedNote}</small>}
      <StageToolbar
        objects={objects.map(({ id, label, editable }) => ({ id, label, editable }))}
        selectedId={selected?.id ?? null}
        disabled={saving || nudging || busy}
        canReset={Boolean(selected?.placed)}
        canRemove={Boolean(selected?.removable)}
        canForward={raiseZ(z, zs) !== z}
        canBackward={lowerZ(z, zs) !== z}
        onSelect={setSelectedId}
        onAction={(action) => void quick(action)}
        onReset={() => void reset()}
        onRemove={() => void remove()}
      />
      <StickerPanel
        mediaLibrary={mediaLibrary}
        sessionAssets={sessionAssets}
        editable={canOperate && projectEditable}
        busy={busy || saving}
        onUpload={onUpload}
        onAdd={addPicture}
      />
      <BackgroundMusicSlot
        mediaLibrary={mediaLibrary}
        sessionAssets={sessionAssets}
        editable={canOperate && projectEditable}
        busy={busy || saving}
        onUpload={onUpload}
        onAttach={onAttach}
        onUpdate={onUpdate}
        onDetach={onDetach}
      />
    </section>
  );
}
